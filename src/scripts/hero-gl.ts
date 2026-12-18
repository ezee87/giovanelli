/**
 * Renderizador WebGL del hero (WebGL 1, shader propio, sin librerías).
 *
 * Dibuja los dos <video> del hero como texturas (el actual y el siguiente, mezclados con
 * u_mix para el fundido cruzado) y les aplica:
 *  - Distorsión líquida: el puntero deja una estela (los últimos N puntos, con velocidad y
 *    decaimiento). Cada punto empuja la imagen en la dirección del movimiento con caída suave
 *    y emite una onda circular tenue que se expande.
 *  - Aberración cromática: R y B se separan unos px según la distorsión local.
 *  - Brillo: cerca del puntero sube la luminosidad, baja el oscurecimiento y vira al tinte.
 *  - Tinte por clip (multiply) y oscurecimiento con tinta: la misma fórmula que las capas
 *    CSS del respaldo sin WebGL, así se ven iguales.
 * La distorsión solo afecta al video: el texto y el campo de caracteres están en otras capas.
 *
 * Los parámetros viven en DISTORT (src/scripts/hero-video.ts).
 */

export interface DistortParams {
  radius: number;
  force: number;
  maxPush: number;
  trail: number;
  decay: number;
  pointerLerp: number;
  speedForFull: number;
  ripple: number;
  rippleSpeed: number;
  rippleFreq: number;
  aberration: number;
  brightness: number;
  reveal: number;
  tintShift: number;
  touchForce: number;
  tapForce: number;
  ambient: number;
  /** Cuánto se apaga el brillo del cursor detrás del H1 (0 = nada, 1 = todo), para no perder contraste. */
  textGuard: number;
  /** Borde suave de esa zona protegida (px a 1440 de ancho). */
  guardFeather: number;
  maxDpr: number;
}

/** Color y oscurecimiento de un clip (RGB 0–1). */
export interface ClipLook {
  tint: [number, number, number];
  shade: number;
}

export interface HeroGL {
  /** Asocia el aspecto (tinte/oscurecimiento) del clip cargado en un slot. */
  setLook: (slot: number, look: ClipLook) => void;
  /** Fundido: mezcla de 0 (slot `from`) a 1 (slot `to`). */
  state: { from: number; to: number; mix: number };
  /** true cuando ya dibujó un cuadro real del video (el canvas puede reemplazar al <video>). */
  ready: () => boolean;
  /** Corre o detiene el bucle de dibujo (hero visible y pestaña activa). */
  setRunning: (running: boolean) => void;
  destroy: () => void;
  stats: { fps: number; frames: number; uploads: number; renderer: string };
}

interface GLOptions {
  hero: HTMLElement;
  canvas: HTMLCanvasElement;
  videos: [HTMLVideoElement, HTMLVideoElement];
  params: DistortParams;
  /** Tinta (RGB 0–1) para el oscurecimiento. */
  ink: [number, number, number];
  tintAmount: number;
  touch: boolean;
  /** Elemento cuyo rectángulo protege el brillo (el H1). */
  guard?: HTMLElement | null;
  onReady: () => void;
  onLost: () => void;
}

const MAX_POINTS = 32; // límite del shader (los bucles de GLSL ES 1.0 necesitan un tope fijo)

const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
#define N ${MAX_POINTS}
uniform sampler2D uTexA;
uniform sampler2D uTexB;
uniform vec2 uCoverA;
uniform vec2 uCoverB;
uniform float uMix;
uniform vec2 uRes;
uniform vec4 uPts[N];   // x, y, empuje x, empuje y (px de canvas)
uniform vec2 uPtsB[N];  // fuerza 0–1, edad (s)
uniform vec3 uPointer;  // x, y, presencia
uniform float uRadius;
uniform float uMaxPush;
uniform float uRipple;
uniform float uRippleSpeed;
uniform float uRippleFreq;
uniform float uAberr;
uniform float uBright;
uniform float uReveal;
uniform float uTintShift;
uniform float uAmbient;
uniform vec4 uGuard;    // zona del texto: x0, y0, x1, y1 (px de canvas)
uniform vec2 uGuardB;   // intensidad 0–1, borde suave (px)
uniform float uTime;
uniform vec3 uTint;
uniform float uTintAmt;
uniform float uShade;
uniform vec3 uInk;

vec2 cover(vec2 uv, vec2 s) { return (uv - 0.5) * s + 0.5; }

vec3 sampleVideo(vec2 uv) {
  vec3 a = texture2D(uTexA, cover(uv, uCoverA)).rgb;
  if (uMix < 0.001) return a;
  vec3 b = texture2D(uTexB, cover(uv, uCoverB)).rgb;
  return mix(a, b, uMix);
}

void main() {
  // px con origen arriba a la izquierda (como el CSS)
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 disp = vec2(0.0);
  float R2 = uRadius * uRadius;

  for (int i = 0; i < N; i++) {
    vec2 sb = uPtsB[i];
    if (sb.x < 0.003) continue;
    vec4 p = uPts[i];
    vec2 d = px - p.xy;
    float r2 = dot(d, d);
    if (r2 > R2 * 4.0) continue;
    // empuje en la dirección del movimiento, con caída suave
    float fall = exp(-r2 / (R2 * 0.3));
    disp -= p.zw * fall * sb.x;
    // onda circular que se expande desde el punto
    float dist = sqrt(r2) + 0.0001;
    float ring = dist - sb.y * uRippleSpeed;
    float band = exp(-(ring * ring) / (R2 * 0.06));
    disp += (d / dist) * sin(ring * uRippleFreq) * band * sb.x * uRipple * exp(-sb.y * 2.0);
  }

  // ondulación ambiental muy leve (solo táctiles; uAmbient = 0 con mouse)
  disp += uAmbient * vec2(sin(px.y * 0.011 + uTime * 0.7), cos(px.x * 0.009 + uTime * 0.55));

  float len = length(disp);
  if (len > uMaxPush) { disp *= uMaxPush / len; len = uMaxPush; }

  vec2 uv = (px + disp) / uRes;
  float amount = clamp(len / uMaxPush, 0.0, 1.0);
  vec2 ca = len > 0.01 ? (disp / len) * amount * uAberr / uRes : vec2(0.0);

  vec3 col = vec3(
    sampleVideo(uv + ca).r,
    sampleVideo(uv).g,
    sampleVideo(uv - ca).b
  );

  // brillo alrededor del puntero
  float pd = distance(px, uPointer.xy);
  float glow = uPointer.z * pow(1.0 - smoothstep(0.0, uRadius * 1.15, pd), 1.6);
  // detrás del H1 el brillo se atenúa (contraste del texto); la distorsión sigue igual
  float F = uGuardB.y;
  float inX = smoothstep(uGuard.x - F, uGuard.x, px.x) * (1.0 - smoothstep(uGuard.z, uGuard.z + F, px.x));
  float inY = smoothstep(uGuard.y - F, uGuard.y, px.y) * (1.0 - smoothstep(uGuard.w, uGuard.w + F, px.y));
  glow *= 1.0 - inX * inY * uGuardB.x;

  vec3 tinted = col * mix(vec3(1.0), uTint, uTintAmt);           // = capa multiply del CSS
  vec3 c = mix(tinted, uInk, uShade * (1.0 - glow * uReveal));   // = capa de tinta del CSS
  c *= 1.0 + glow * uBright;
  c = mix(c, c * (0.55 + 0.9 * uTint), glow * uTintShift);
  gl_FragColor = vec4(c, 1.0);
}
`;

/** Rectángulo que ocupan las letras de un elemento (no su caja, que puede ser más ancha). */
function textBounds(el: HTMLElement): { left: number; top: number; right: number; bottom: number } | null {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let b: { left: number; top: number; right: number; bottom: number } | null = null;
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.textContent?.trim()) continue;
    range.selectNodeContents(n);
    const r = range.getBoundingClientRect();
    if (!r.width) continue;
    b = b
      ? { left: Math.min(b.left, r.left), top: Math.min(b.top, r.top), right: Math.max(b.right, r.right), bottom: Math.max(b.bottom, r.bottom) }
      : { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  }
  return b;
}

export function createHeroGL(opts: GLOptions): HeroGL | null {
  const { hero, canvas, videos, params: P, ink, tintAmount, touch } = opts;

  const gl = canvas.getContext('webgl', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: false,
    preserveDrawingBuffer: false,
    powerPreference: 'default',
  });
  if (!gl) return null;

  /* ---------------------------------------------------------------- */
  /* Programa                                                          */
  /* ---------------------------------------------------------------- */

  const compile = (type: number, src: string) => {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  };
  const vs = compile(gl.VERTEX_SHADER, VERT);
  const fs = compile(gl.FRAGMENT_SHADER, FRAG);
  const program = gl.createProgram();
  if (!vs || !fs || !program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(program, 'aPos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const u = (name: string) => gl.getUniformLocation(program, name);
  const U = {
    texA: u('uTexA'),
    texB: u('uTexB'),
    coverA: u('uCoverA'),
    coverB: u('uCoverB'),
    mix: u('uMix'),
    res: u('uRes'),
    pts: u('uPts'),
    ptsB: u('uPtsB'),
    pointer: u('uPointer'),
    radius: u('uRadius'),
    maxPush: u('uMaxPush'),
    ripple: u('uRipple'),
    rippleSpeed: u('uRippleSpeed'),
    rippleFreq: u('uRippleFreq'),
    aberr: u('uAberr'),
    bright: u('uBright'),
    reveal: u('uReveal'),
    tintShift: u('uTintShift'),
    ambient: u('uAmbient'),
    guard: u('uGuard'),
    guardB: u('uGuardB'),
    time: u('uTime'),
    tint: u('uTint'),
    tintAmt: u('uTintAmt'),
    shade: u('uShade'),
    ink: u('uInk'),
  };
  gl.uniform1i(U.texA, 0);
  gl.uniform1i(U.texB, 1);
  gl.uniform3f(U.ink, ink[0], ink[1], ink[2]);
  gl.uniform1f(U.tintAmt, tintAmount);
  gl.uniform1f(U.ripple, P.ripple);
  gl.uniform1f(U.rippleSpeed, P.rippleSpeed);
  gl.uniform1f(U.rippleFreq, P.rippleFreq);
  gl.uniform1f(U.bright, P.brightness);
  gl.uniform1f(U.reveal, P.reveal);
  gl.uniform1f(U.tintShift, P.tintShift);
  gl.uniform1f(U.ambient, touch ? P.ambient : 0);

  /* ---------------------------------------------------------------- */
  /* Texturas (una por <video>)                                       */
  /* ---------------------------------------------------------------- */

  const textures = videos.map(() => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    // 1×1 de tinta hasta que llegue el primer cuadro
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array(ink.map((v) => Math.round(v * 255))));
    return t;
  });

  // Subir un cuadro solo cuando cambia: requestVideoFrameCallback si existe; si no, por currentTime
  type VFC = HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number };
  const dirty = [false, false];
  const lastTime = [-1, -1];
  const hasFrame = [false, false];
  const hasVFC = typeof (videos[0] as VFC).requestVideoFrameCallback === 'function';
  let destroyed = false;

  if (hasVFC) {
    videos.forEach((v, i) => {
      const onFrame = () => {
        if (destroyed) return;
        dirty[i] = true;
        (v as VFC).requestVideoFrameCallback?.(onFrame);
      };
      (v as VFC).requestVideoFrameCallback?.(onFrame);
    });
  }
  // si el <video> cambia de clip, hay que volver a subirlo aunque esté pausado
  const onLoaded = (i: number) => () => {
    dirty[i] = true;
  };
  const loadedHandlers = videos.map((v, i) => {
    const h = onLoaded(i);
    v.addEventListener('loadeddata', h);
    v.addEventListener('seeked', h);
    return h;
  });

  const stats = { fps: 0, frames: 0, uploads: 0, renderer: '' };
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  stats.renderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : 'desconocido';

  function upload(i: number): void {
    const v = videos[i]!;
    if (v.readyState < 2 || !v.videoWidth) return;
    const changed = hasVFC ? dirty[i] : v.currentTime !== lastTime[i];
    if (!changed && hasFrame[i]) return;
    dirty[i] = false;
    lastTime[i] = v.currentTime;
    gl!.activeTexture(i === state.from ? gl!.TEXTURE0 : gl!.TEXTURE1);
    gl!.bindTexture(gl!.TEXTURE_2D, textures[i]!);
    gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGB, gl!.RGB, gl!.UNSIGNED_BYTE, v);
    hasFrame[i] = true;
    stats.uploads++;
  }

  /* ---------------------------------------------------------------- */
  /* Tamaño                                                            */
  /* ---------------------------------------------------------------- */

  // zona protegida = letras del H1, relativas al hero (se vuelve a medir ~1 vez por segundo:
  // el título entra con una animación y cambia de lugar)
  let guardAt = 0;
  const updateGuard = () => {
    guardAt = performance.now();
    const r = hero.getBoundingClientRect();
    const g = opts.guard ? textBounds(opts.guard) : null;
    if (g) {
      gl.uniform4f(U.guard, (g.left - r.left) * scale, (g.top - r.top) * scale, (g.right - r.left) * scale, (g.bottom - r.top) * scale);
    } else {
      gl.uniform4f(U.guard, -1e5, -1e5, -1e5, -1e5);
    }
    gl.uniform2f(U.guardB, P.textGuard, Math.max(8, P.guardFeather * (r.width / 1440)) * scale);
  };

  let W = 1;
  let H = 1;
  let scale = 1;
  const resize = () => {
    const r = hero.getBoundingClientRect();
    scale = Math.min(P.maxDpr, window.devicePixelRatio || 1);
    W = Math.max(1, Math.round(r.width * scale));
    H = Math.max(1, Math.round(r.height * scale));
    canvas.width = W;
    canvas.height = H;
    gl.viewport(0, 0, W, H);
    gl.uniform2f(U.res, W, H);
    updateGuard();
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(hero);
  if (opts.guard) ro.observe(opts.guard);

  const coverScale = (v: HTMLVideoElement): [number, number] => {
    const va = v.videoWidth && v.videoHeight ? v.videoWidth / v.videoHeight : 16 / 9;
    const ca = W / H;
    return ca > va ? [1, va / ca] : [ca / va, 1];
  };

  /* ---------------------------------------------------------------- */
  /* Puntero y estela                                                  */
  /* ---------------------------------------------------------------- */

  const count = Math.min(MAX_POINTS, Math.max(1, Math.round(P.trail)));
  const pts = new Float32Array(MAX_POINTS * 4);
  const ptsB = new Float32Array(MAX_POINTS * 2);
  let head = 0;
  const pointer = { x: 0, y: 0, tx: 0, ty: 0, lastX: 0, lastY: 0, presence: 0, target: 0, fresh: true };
  const forceMul = touch ? P.touchForce : 1;

  const toLocal = (clientX: number, clientY: number) => {
    const r = hero.getBoundingClientRect();
    pointer.tx = (clientX - r.left) * scale;
    pointer.ty = (clientY - r.top) * scale;
    if (pointer.fresh) {
      pointer.x = pointer.lastX = pointer.tx;
      pointer.y = pointer.lastY = pointer.ty;
      pointer.fresh = false;
    }
    pointer.target = 1;
  };
  const onPointerMove = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' || e.pointerType === 'pen') toLocal(e.clientX, e.clientY);
  };
  const onLeave = () => {
    pointer.target = 0;
    pointer.fresh = true;
  };
  /*
   * Táctil: el efecto sigue al dedo sin bloquear el scroll (escuchas pasivas). Al scrollear con el
   * dedo quieto, el hero se mueve debajo: con cada scroll se recalcula la posición del dedo.
   */
  let finger: { x: number; y: number } | null = null;
  const onTouch = (e: TouchEvent) => {
    const t = e.touches[0];
    if (!t) return;
    finger = { x: t.clientX, y: t.clientY };
    toLocal(t.clientX, t.clientY);
  };
  // Un toque sin mover el dedo también deja una onda: un punto de la estela sin empuje, cuya onda
  // circular se expande desde ahí, y un destello del brillo.
  const onTouchStart = (e: TouchEvent) => {
    onTouch(e);
    if (!finger) return;
    pointer.x = pointer.lastX = pointer.tx;
    pointer.y = pointer.lastY = pointer.ty;
    pointer.presence = Math.max(pointer.presence, 0.75);
    head = (head + 1) % count;
    pts[head * 4] = pointer.tx;
    pts[head * 4 + 1] = pointer.ty;
    pts[head * 4 + 2] = 0;
    pts[head * 4 + 3] = 0;
    ptsB[head * 2] = P.tapForce;
    ptsB[head * 2 + 1] = 0;
  };
  const onTouchEnd = () => {
    finger = null;
    onLeave();
  };
  const onScroll = () => {
    if (finger) toLocal(finger.x, finger.y);
  };
  if (touch) {
    hero.addEventListener('touchstart', onTouchStart, { passive: true });
    hero.addEventListener('touchmove', onTouch, { passive: true });
    hero.addEventListener('touchend', onTouchEnd, { passive: true });
    hero.addEventListener('touchcancel', onTouchEnd, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
  } else {
    hero.addEventListener('pointermove', onPointerMove, { passive: true });
    hero.addEventListener('pointerleave', onLeave);
  }

  function stepTrail(dt: number): void {
    const f = dt * 60; // cuadros de 60 fps transcurridos
    const k = 1 - Math.pow(1 - P.pointerLerp, f);
    pointer.x += (pointer.tx - pointer.x) * k;
    pointer.y += (pointer.ty - pointer.y) * k;
    pointer.presence += (pointer.target - pointer.presence) * k;

    const vx = (pointer.x - pointer.lastX) / Math.max(f, 0.001);
    const vy = (pointer.y - pointer.lastY) / Math.max(f, 0.001);
    pointer.lastX = pointer.x;
    pointer.lastY = pointer.y;
    const speed = Math.hypot(vx, vy);

    // decaimiento y edad de la estela
    const decay = Math.pow(P.decay, f);
    for (let i = 0; i < count; i++) {
      ptsB[i * 2] = (ptsB[i * 2] ?? 0) * decay;
      ptsB[i * 2 + 1] = (ptsB[i * 2 + 1] ?? 0) + dt;
    }

    // punto nuevo: la fuerza depende de la velocidad del puntero
    let px = vx * P.force * forceMul;
    let py = vy * P.force * forceMul;
    const push = Math.hypot(px, py);
    if (push > P.maxPush) {
      px *= P.maxPush / push;
      py *= P.maxPush / push;
    }
    const strength = Math.min(1, speed / P.speedForFull) * pointer.presence;
    if (strength > 0.01) {
      head = (head + 1) % count;
      pts[head * 4] = pointer.x;
      pts[head * 4 + 1] = pointer.y;
      pts[head * 4 + 2] = px;
      pts[head * 4 + 3] = py;
      ptsB[head * 2] = strength;
      ptsB[head * 2 + 1] = 0;
    }
  }

  /* ---------------------------------------------------------------- */
  /* Dibujo                                                            */
  /* ---------------------------------------------------------------- */

  const looks: ClipLook[] = [
    { tint: [1, 1, 1], shade: 0.55 },
    { tint: [1, 1, 1], shade: 0.55 },
  ];
  const state = { from: 0, to: 1, mix: 0 };
  let isReady = false;
  let raf = 0;
  let running = false;
  let last = 0;
  let fpsFrames = 0;
  let fpsTime = 0;
  const t0 = performance.now();

  function render(now: number): void {
    raf = 0;
    if (destroyed || !running) return;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
    last = now;

    stepTrail(dt);

    upload(state.from);
    if (state.mix > 0.001) upload(state.to);

    if (!isReady && hasFrame[state.from]) {
      isReady = true;
      opts.onReady();
    }

    // texturas en sus unidades: 0 = clip actual, 1 = clip entrante
    gl!.activeTexture(gl!.TEXTURE0);
    gl!.bindTexture(gl!.TEXTURE_2D, textures[state.from]!);
    gl!.activeTexture(gl!.TEXTURE1);
    gl!.bindTexture(gl!.TEXTURE_2D, textures[state.to]!);

    const a = coverScale(videos[state.from]!);
    const b = coverScale(videos[state.to]!);
    gl!.uniform2f(U.coverA, a[0], a[1]);
    gl!.uniform2f(U.coverB, b[0], b[1]);
    gl!.uniform1f(U.mix, state.mix);

    const la = looks[state.from]!;
    const lb = looks[state.to]!;
    const m = state.mix;
    gl!.uniform3f(
      U.tint,
      la.tint[0] + (lb.tint[0] - la.tint[0]) * m,
      la.tint[1] + (lb.tint[1] - la.tint[1]) * m,
      la.tint[2] + (lb.tint[2] - la.tint[2]) * m,
    );
    gl!.uniform1f(U.shade, la.shade + (lb.shade - la.shade) * m);

    const radius = Math.max(120, P.radius * (W / scale / 1440)) * scale;
    gl!.uniform1f(U.radius, radius);
    gl!.uniform1f(U.maxPush, P.maxPush * scale);
    gl!.uniform1f(U.aberr, P.aberration * scale);
    gl!.uniform3f(U.pointer, pointer.x, pointer.y, pointer.presence);
    gl!.uniform4fv(U.pts, pts);
    gl!.uniform2fv(U.ptsB, ptsB);
    gl!.uniform1f(U.time, (now - t0) / 1000);
    if (now - guardAt > 1000) updateGuard();

    gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4);

    stats.frames++;
    fpsFrames++;
    if (now - fpsTime >= 1000) {
      stats.fps = Math.round((fpsFrames * 1000) / (now - fpsTime || 1));
      fpsFrames = 0;
      fpsTime = now;
    }
    raf = requestAnimationFrame(render);
  }

  const onContextLost = (e: Event) => {
    e.preventDefault();
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    opts.onLost();
  };
  canvas.addEventListener('webglcontextlost', onContextLost);

  return {
    state,
    stats,
    setLook(slot, look) {
      looks[slot] = look;
    },
    ready: () => isReady,
    setRunning(value) {
      running = value && !destroyed;
      if (running && !raf) {
        last = 0;
        fpsTime = performance.now();
        fpsFrames = 0;
        raf = requestAnimationFrame(render);
      } else if (!running && raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    },
    destroy() {
      destroyed = true;
      running = false;
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener('webglcontextlost', onContextLost);
      hero.removeEventListener('pointermove', onPointerMove);
      hero.removeEventListener('pointerleave', onLeave);
      hero.removeEventListener('touchstart', onTouchStart);
      hero.removeEventListener('touchmove', onTouch);
      hero.removeEventListener('touchend', onTouchEnd);
      hero.removeEventListener('touchcancel', onTouchEnd);
      window.removeEventListener('scroll', onScroll);
      videos.forEach((v, i) => {
        v.removeEventListener('loadeddata', loadedHandlers[i]!);
        v.removeEventListener('seeked', loadedHandlers[i]!);
      });
      textures.forEach((t) => gl.deleteTexture(t));
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
