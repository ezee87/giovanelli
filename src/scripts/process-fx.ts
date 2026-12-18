/**
 * Proceso: efecto de fondo en los pasos (sin reduced-motion, con WebGL).
 * - Con mouse: se enciende en el paso que tiene el puntero (como se describe abajo).
 * - Táctil: se enciende en el paso que está en el centro de la pantalla, uno solo a la vez; el
 *   remolino se mueve solo y, al tocar el paso, va hacia el dedo y el efecto vuelve a abrirse
 *   desde ahí. Al soltar, después de un momento, sigue moviéndose solo.
 *
 * Un único canvas WebGL se mueve al paso que tiene el puntero y dibuja un "líquido" con
 * células/moléculas: ruido fractal deformado sobre sí mismo (domain warping) + un patrón de
 * células (Voronoi) cuyas membranas brillan. Alrededor del cursor la imagen se arremolina como
 * una lente. Aparece desde el punto donde está el cursor (al moverlo o cuando el paso llega bajo un
 * cursor quieto al scrollear con la rueda) y se apaga al salir.
 *
 * Cada paso tiene su paleta (PALETTES), con los colores de los tintes del hero: tomate, salvia
 * y hueso, en distinto orden y peso.
 * Legibilidad: el color se mantiene oscuro (la luminancia se limita a FX.maxLuma y todo se
 * atenúa con FX.dim), así el texto hueso del paso conserva un contraste alto y el efecto
 * acompaña sin robar protagonismo. Los parámetros viven en FX.
 */
import { gsap, QUERY_MOTION } from './motion';

const FX = {
  /** Luminancia máxima del efecto (0–1, en sRGB). Más alto = más vistoso, menos contraste. */
  maxLuma: 0.2,
  /** Atenuación general del color (1 = sin atenuar). */
  dim: 0.78,
  /** Escala del líquido (más = granos más chicos). */
  scale: 1.7,
  /** Escala de las células. */
  cells: 5.5,
  /** Velocidad general. */
  speed: 0.16,
  /** Fuerza del remolino alrededor del cursor. */
  swirl: 2.6,
  /** Radio del remolino (en alturas del paso). */
  lens: 0.32,
  /** Qué tan rápido sigue al mouse (0–1 por cuadro). */
  follow: 0.12,
  maxDpr: 1.5,
} as const;

type RGB = [number, number, number];
// Los tintes del hero, algo más saturados: oscurecidos, el salvia y el hueso reales se ven grises
const TOMATE: RGB = [1.0, 0.353, 0.212];
const SALVIA: RGB = [0.56, 0.8, 0.46];
const HUESO: RGB = [1.0, 0.8, 0.56]; // hueso cálido (arena)
const BRASA: RGB = [0.78, 0.22, 0.12]; // tomate quemado

/** Paleta de cada paso: [color del líquido, color secundario, color de las membranas]. */
const PALETTES: [RGB, RGB, RGB][] = [
  [TOMATE, SALVIA, HUESO],
  [SALVIA, TOMATE, HUESO],
  [HUESO, SALVIA, TOMATE],
  [BRASA, HUESO, SALVIA],
  [SALVIA, HUESO, TOMATE],
  [HUESO, TOMATE, SALVIA],
];

const VERT = `
attribute vec2 a_pos;
void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }
`;

const FRAG = `
precision highp float;
uniform vec2 u_res;
uniform float u_time;
uniform vec2 u_mouse;   // px, origen abajo a la izquierda
uniform vec2 u_enter;   // donde entró el mouse
uniform float u_amt;    // 0 → 1 al encender
uniform float u_seed;
uniform float u_maxLuma;
uniform float u_scale;
uniform float u_cells;
uniform float u_swirl;
uniform float u_lens;
uniform float u_dim;
uniform vec3 u_colA;   // líquido
uniform vec3 u_colB;   // secundario
uniform vec3 u_colM;   // membranas

const vec3 TINTA = vec3(0.078, 0.086, 0.102);

vec2 hash2(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(p) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = dot(hash2(i) * 2.0 - 1.0, f);
  float b = dot(hash2(i + vec2(1.0, 0.0)) * 2.0 - 1.0, f - vec2(1.0, 0.0));
  float c = dot(hash2(i + vec2(0.0, 1.0)) * 2.0 - 1.0, f - vec2(0.0, 1.0));
  float d = dot(hash2(i + vec2(1.0, 1.0)) * 2.0 - 1.0, f - vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y) * 0.5 + 0.5;
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = rot * p * 2.02 + 3.1;
    a *= 0.5;
  }
  return v;
}

// Distancia al borde de la célula más cercana (membranas) y valor de la célula
vec2 cells(vec2 p, float t) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float d1 = 8.0;
  float d2 = 8.0;
  float id = 0.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 o = hash2(i + g);
      o = 0.5 + 0.42 * sin(t * 1.3 + 6.2831 * o);
      float d = length(g + o - f);
      if (d < d1) { d2 = d1; d1 = d; id = hash2(i + g).x; }
      else if (d < d2) { d2 = d; }
    }
  }
  return vec2(d2 - d1, id);
}

void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * u_res) / u_res.y;
  vec2 m = (u_mouse - 0.5 * u_res) / u_res.y;
  vec2 e = (u_enter - 0.5 * u_res) / u_res.y;
  float t = u_time;

  // Lente: remolino alrededor del cursor
  vec2 d = p - m;
  float r = length(d);
  float lens = exp(-(r * r) / (u_lens * u_lens));
  float ang = lens * u_swirl * (0.6 + 0.4 * sin(t * 1.7));
  float ca = cos(ang);
  float sa = sin(ang);
  vec2 pw = m + mat2(ca, -sa, sa, ca) * d * (1.0 - 0.35 * lens);

  // Líquido: fbm deformado dos veces
  vec2 q = vec2(fbm(pw * u_scale + vec2(t * 0.9, u_seed)), fbm(pw * u_scale + vec2(5.2 - t * 0.7, 1.3 + u_seed)));
  vec2 w = vec2(fbm(pw * u_scale + 3.6 * q + vec2(1.7, 9.2) + t * 0.5), fbm(pw * u_scale + 3.6 * q + vec2(8.3, 2.8) - t * 0.4));
  float f = fbm(pw * u_scale + 3.2 * w);

  // Moléculas: células arrastradas por el líquido
  vec2 c = cells(pw * u_cells + 2.2 * w, t * 2.0);
  float membrane = 1.0 - smoothstep(0.0, 0.09 + 0.05 * lens, c.x);
  float nucleus = smoothstep(0.55, 0.95, c.x) * step(0.62, c.y);

  vec3 col = TINTA;
  col = mix(col, u_colA * 0.62, smoothstep(0.42, 0.85, f) * 0.85);
  col = mix(col, u_colB * 0.42, smoothstep(0.55, 0.95, w.x) * 0.55);
  col += u_colM * membrane * (0.10 + 0.22 * lens) * (0.4 + 0.6 * f);
  col += u_colB * nucleus * 0.18;
  col += (u_colA * 0.5 + u_colM * 0.15) * lens * 0.22;
  col = mix(TINTA, col, u_dim);

  // Aparece desde donde entró el mouse
  float reach = u_amt * 2.6;
  float fromEnter = length(p - e);
  float reveal = smoothstep(reach, reach - 0.9, fromEnter + 0.25 * (f - 0.5));
  col = mix(TINTA, col, reveal * u_amt);

  // Siempre oscuro: el texto se tiene que leer
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col *= min(1.0, u_maxLuma / max(luma, 0.0001));

  // Grano
  col += (hash2(gl_FragCoord.xy + t).x - 0.5) * 0.025;

  // Alpha: así se mezcla con el fondo de la sección mientras cambia de color
  float a = reveal * u_amt;
  gl_FragColor = vec4(col * a, a);
}
`;

function compile(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.warn('[process-fx]', gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function initProcessFx(): void {
  const section = document.getElementById('proceso');
  if (!section) return;
  const steps = [...section.querySelectorAll<HTMLElement>('[data-step]')];
  if (!steps.length) return;

  const mm = gsap.matchMedia();
  const setup = (touchMode: boolean) => {
    const canvas = document.createElement('canvas');
    canvas.className = 'step__fx';
    canvas.setAttribute('aria-hidden', 'true');
    const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
    if (!gl) return;

    const vs = compile(gl, gl.VERTEX_SHADER, VERT);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
    const program = gl.createProgram();
    if (!vs || !fs || !program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(program, 'a_pos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const u = (name: string) => gl.getUniformLocation(program, name);
    const U = {
      res: u('u_res'),
      time: u('u_time'),
      mouse: u('u_mouse'),
      enter: u('u_enter'),
      amt: u('u_amt'),
      seed: u('u_seed'),
      colA: u('u_colA'),
      colB: u('u_colB'),
      colM: u('u_colM'),
    };
    gl.uniform1f(u('u_dim'), FX.dim);
    gl.uniform1f(u('u_maxLuma'), FX.maxLuma);
    gl.uniform1f(u('u_scale'), FX.scale);
    gl.uniform1f(u('u_cells'), FX.cells);
    gl.uniform1f(u('u_swirl'), FX.swirl);
    gl.uniform1f(u('u_lens'), FX.lens);

    const state = { amt: 0 };
    /** Táctil: el dedo está apoyado (mientras tanto el remolino lo sigue a él). */
    let touching = false;
    let releaseTimer = 0;
    let phase = 0;
    let host: HTMLElement | null = null;
    let raf = 0;
    let dpr = 1;
    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    const enter = { x: 0, y: 0 };
    let start = performance.now();

    const size = () => {
      if (!host) return;
      dpr = Math.min(window.devicePixelRatio || 1, touchMode ? 1 : FX.maxDpr);
      const w = Math.max(1, Math.round(host.clientWidth * dpr));
      const h = Math.max(1, Math.round(host.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    };

    const frame = (now: number) => {
      raf = 0;
      if (!host) return;
      // Táctil y sin dedo: el remolino recorre el paso solo (una curva lenta, distinta en cada paso)
      if (touchMode && !touching) {
        const t = now / 1000;
        mouse.tx = host.clientWidth * (0.5 + 0.36 * Math.sin(t * 0.5 + phase));
        mouse.ty = host.clientHeight * (0.5 + 0.3 * Math.sin(t * 0.77 + phase * 1.7));
      }
      mouse.x += (mouse.tx - mouse.x) * FX.follow;
      mouse.y += (mouse.ty - mouse.y) * FX.follow;
      gl.uniform2f(U.res, canvas.width, canvas.height);
      gl.uniform1f(U.time, ((now - start) / 1000) * FX.speed * 6);
      gl.uniform2f(U.mouse, mouse.x * dpr, canvas.height - mouse.y * dpr);
      gl.uniform2f(U.enter, enter.x * dpr, canvas.height - enter.y * dpr);
      gl.uniform1f(U.amt, state.amt);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (state.amt > 0.001 || host.classList.contains('has-fx')) raf = requestAnimationFrame(frame);
      else detach();
    };

    const run = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };

    const detach = () => {
      host?.classList.remove('has-fx');
      canvas.remove();
      host = null;
    };

    /* Qué paso está bajo el cursor. No usamos pointerenter/pointerleave de cada paso: con el
       mouse quieto y la rueda, el navegador no los dispara hasta que el mouse se mueve. Guardamos
       la última posición del puntero y la volvemos a evaluar al moverlo y en cada scroll. */
    const pointer = { x: 0, y: 0, on: false };
    let current: HTMLElement | null = null;

    const local = (step: HTMLElement) => {
      const rect = step.getBoundingClientRect();
      return { x: pointer.x - rect.left, y: pointer.y - rect.top };
    };

    const stepAt = (): HTMLElement | null => {
      if (!pointer.on) return null;
      for (const step of steps) {
        const r = step.getBoundingClientRect();
        if (pointer.x >= r.left && pointer.x < r.right && pointer.y >= r.top && pointer.y < r.bottom) return step;
      }
      return null;
    };

    const onEnter = (step: HTMLElement) => {
      if (host !== step) {
        host?.classList.remove('has-fx');
        host = step;
        step.prepend(canvas);
        state.amt = 0;
        start = performance.now() - Math.random() * 20000; // cada paso arranca en otro punto del líquido
        const index = steps.indexOf(step);
        phase = index * 1.9;
        gl.uniform1f(U.seed, index * 7.31);
        const [a, b, m] = PALETTES[index % PALETTES.length]!;
        gl.uniform3f(U.colA, ...a);
        gl.uniform3f(U.colB, ...b);
        gl.uniform3f(U.colM, ...m);
      }
      step.classList.add('has-fx');
      size();
      const p = local(step);
      mouse.x = mouse.tx = p.x;
      mouse.y = mouse.ty = p.y;
      enter.x = p.x;
      enter.y = p.y;
      gsap.to(canvas, { opacity: 1, duration: 0.3, ease: 'power2.out', overwrite: true });
      gsap.to(state, { amt: 1, duration: 1.1, ease: 'power3.out', overwrite: true });
      run();
    };

    const onMove = (step: HTMLElement) => {
      if (host !== step) return;
      const p = local(step);
      mouse.tx = p.x;
      mouse.ty = p.y;
    };

    const onLeave = (step: HTMLElement) => {
      if (host !== step) return;
      step.classList.remove('has-fx');
      gsap.to(state, { amt: 0, duration: 0.7, ease: 'power2.inOut', overwrite: true });
      gsap.to(canvas, { opacity: 0, duration: 0.7, ease: 'power2.inOut', overwrite: true });
    };

    const sync = () => {
      const step = stepAt();
      if (step === current) {
        if (step) onMove(step);
        return;
      }
      if (current) onLeave(current);
      current = step;
      if (step) onEnter(step);
    };

    let pending = 0;
    const syncSoon = () => {
      if (!pending) pending = requestAnimationFrame(() => {
        pending = 0;
        sync();
      });
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.on = true;
      sync();
    };
    // El mouse salió de la ventana
    const onPointerOut = (event: PointerEvent) => {
      if (event.relatedTarget) return;
      pointer.on = false;
      sync();
    };

    const listeners: (() => void)[] = [];
    if (!touchMode) {
      window.addEventListener('pointermove', onPointerMove, { passive: true });
      document.addEventListener('pointerout', onPointerOut);
      window.addEventListener('scroll', syncSoon, { passive: true });
      listeners.push(() => {
        window.removeEventListener('pointermove', onPointerMove);
        document.removeEventListener('pointerout', onPointerOut);
        window.removeEventListener('scroll', syncSoon);
        cancelAnimationFrame(pending);
      });
    } else {
      /* Táctil: el paso activo es el que cruza el centro de la pantalla (uno solo a la vez) */
      const centerStep = (): HTMLElement | null => {
        const mid = window.innerHeight / 2;
        for (const step of steps) {
          const r = step.getBoundingClientRect();
          if (r.top <= mid && r.bottom >= mid) return step;
        }
        return null;
      };
      const syncCenter = () => {
        const step = centerStep();
        if (step === current) return;
        if (current) onLeave(current);
        current = step;
        if (!step) return;
        // se abre desde el centro del paso
        const r = step.getBoundingClientRect();
        pointer.x = r.left + r.width / 2;
        pointer.y = r.top + r.height / 2;
        touching = false;
        onEnter(step);
      };
      let pendingCenter = 0;
      const syncCenterSoon = () => {
        if (!pendingCenter) pendingCenter = requestAnimationFrame(() => {
          pendingCenter = 0;
          syncCenter();
        });
      };
      // Al tocar el paso encendido: el remolino va al dedo y el efecto se vuelve a abrir desde ahí
      const toFinger = (event: TouchEvent, burst: boolean) => {
        const step = event.currentTarget as HTMLElement;
        const t = event.touches[0];
        if (step !== host || !t) return;
        const r = step.getBoundingClientRect();
        mouse.tx = t.clientX - r.left;
        mouse.ty = t.clientY - r.top;
        touching = true;
        window.clearTimeout(releaseTimer);
        if (burst) {
          enter.x = mouse.tx;
          enter.y = mouse.ty;
          gsap.fromTo(state, { amt: Math.min(state.amt, 0.45) }, { amt: 1, duration: 1.1, ease: 'power3.out', overwrite: true });
          run();
        }
      };
      const onTouchStart = (event: TouchEvent) => toFinger(event, true);
      const onTouchMove = (event: TouchEvent) => toFinger(event, false);
      const onTouchEnd = () => {
        window.clearTimeout(releaseTimer);
        releaseTimer = window.setTimeout(() => (touching = false), 900);
      };
      steps.forEach((step) => {
        step.addEventListener('touchstart', onTouchStart, { passive: true });
        step.addEventListener('touchmove', onTouchMove, { passive: true });
        step.addEventListener('touchend', onTouchEnd, { passive: true });
        step.addEventListener('touchcancel', onTouchEnd, { passive: true });
      });
      window.addEventListener('scroll', syncCenterSoon, { passive: true });
      window.addEventListener('resize', syncCenterSoon);
      syncCenter();
      listeners.push(() => {
        steps.forEach((step) => {
          step.removeEventListener('touchstart', onTouchStart);
          step.removeEventListener('touchmove', onTouchMove);
          step.removeEventListener('touchend', onTouchEnd);
          step.removeEventListener('touchcancel', onTouchEnd);
        });
        window.removeEventListener('scroll', syncCenterSoon);
        window.removeEventListener('resize', syncCenterSoon);
        cancelAnimationFrame(pendingCenter);
        window.clearTimeout(releaseTimer);
      });
    }

    const ro = new ResizeObserver(size);
    steps.forEach((step) => ro.observe(step));

    return () => {
      listeners.forEach((off) => off());
      ro.disconnect();
      cancelAnimationFrame(raf);
      detach();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  };
  mm.add(`(hover: hover) and (pointer: fine) and ${QUERY_MOTION}`, () => setup(false));
  mm.add(`(hover: none) and ${QUERY_MOTION}`, () => setup(true));
}

initProcessFx();
