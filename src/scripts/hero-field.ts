/**
 * Campo de caracteres del hero (canvas 2D, sin librerías).
 *
 * Una grilla tenue de puntos (Sometype Mono) cubre el hero. Cerca del puntero las celdas
 * se encienden (pasan por la rampa de caracteres), se aclaran a hueso y se corren hacia
 * afuera. El mismo puntero suavizado se informa con onPointer para mover el "agujero" de
 * luz de la capa oscura del video.
 *
 * Rendimiento: la grilla se dibuja una sola vez en una capa aparte; por cuadro solo se
 * dibujan las celdas dentro del radio del puntero (copiadas de un "atlas" con drawImage).
 * Cuando el puntero está quieto no se redibuja. El bucle se pausa cuando el hero sale de
 * pantalla o la pestaña se oculta.
 */

/* ================================================================== */
/* PARÁMETROS — cambiá estos valores para afinar el efecto             */
/* ================================================================== */
export const FIELD = {
  /** Tamaño de celda en px (escritorio / móvil < 768 px). */
  cellDesktop: 15,
  cellMobile: 12,
  /** Máximo de celdas: si se supera, la celda crece hasta entrar. */
  maxCells: 9000,
  /** Rampa de caracteres, de menos a más intensidad. */
  ramp: ' .:-+*#',

  /** Opacidad de la grilla de puntos en reposo. */
  gridAlpha: 0.06,

  /** Puntero. */
  radius: 160,
  pointerLerp: 0.14,
  /** Intensidad máxima en el centro del puntero (0–1, elige el carácter de la rampa). */
  pointerStrength: 0.85,
  /** Desplazamiento máximo (px) de las celdas alejándose del puntero. */
  pointerShift: 7,
  /** Opacidad máxima de los caracteres encendidos. */
  glowAlpha: 0.5,

  /** Detrás del texto el campo se atenúa (multiplicador) para mantener contraste AA. */
  textDim: 0.35,

  /** Entrada: la grilla aparece de abajo hacia arriba tras la intro (s). */
  buildDuration: 1.4,

  colors: { humo: '#8C8F8A', hueso: '#F2EDE3' },
  maxDpr: 2,
} as const;

/* ================================================================== */

const COLOR_KEYS = ['humo', 'hueso'] as const;

interface FieldOptions {
  hero: HTMLElement;
  canvas: HTMLCanvasElement;
  /** Elementos detrás de los cuales se atenúa el campo. */
  textEls: () => HTMLElement[];
  reducedMotion: boolean;
  /** Se resuelve cuando termina la intro: ahí aparece la grilla. */
  start: Promise<void>;
  /** Puntero suavizado, en px del hero (presence 0–1: 0 = fuera del hero). */
  onPointer?: ((x: number, y: number, presence: number) => void) | undefined;
}

export interface HeroField {
  destroy: () => void;
  stats: { cells: number; avgMs: number };
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function createHeroField({ hero, canvas, textEls, reducedMotion, start, onPointer }: FieldOptions): HeroField | null {
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return null;

  const stats = { cells: 0, avgMs: 0 };

  // Estado de la grilla
  let W = 0;
  let H = 0;
  let dpr = 1;
  let cell: number = FIELD.cellDesktop;
  let cols = 0;
  let rows = 0;
  let count = 0;
  let dim = new Float32Array(0); // atenuación por texto (1 = sin atenuar)

  // Capas pre-dibujadas
  const atlas = document.createElement('canvas');
  const gridLayer = document.createElement('canvas');
  let sprite = 0; // lado del sprite en px reales

  // Puntero (suavizado)
  const pointer = { x: -9999, y: -9999, tx: -9999, ty: -9999, presence: 0, target: 0 };

  // Animación
  let build = reducedMotion ? 1 : 0;
  let buildStart = -1;
  let raf = 0;
  let visible = true;
  let destroyed = false;
  let ready = false;
  let dirty = true;

  /* ---------------------------------------------------------------- */
  /* Construcción                                                      */
  /* ---------------------------------------------------------------- */

  function buildAtlas(): void {
    sprite = Math.ceil(cell * dpr);
    const chars = FIELD.ramp.length;
    atlas.width = sprite * chars;
    atlas.height = sprite * COLOR_KEYS.length;
    const a = atlas.getContext('2d');
    if (!a) return;
    a.clearRect(0, 0, atlas.width, atlas.height);
    a.font = `400 ${Math.round(cell * 0.92 * dpr)}px "Sometype Mono", ui-monospace, monospace`;
    a.textAlign = 'center';
    a.textBaseline = 'middle';
    COLOR_KEYS.forEach((key, row) => {
      a.fillStyle = FIELD.colors[key];
      for (let i = 1; i < chars; i++) {
        a.fillText(FIELD.ramp[i] ?? '', i * sprite + sprite / 2, row * sprite + sprite / 2);
      }
    });
  }

  function buildGrid(): void {
    const rect = hero.getBoundingClientRect();
    W = Math.max(1, Math.round(rect.width));
    H = Math.max(1, Math.round(rect.height));
    dpr = Math.min(FIELD.maxDpr, window.devicePixelRatio || 1);

    cell = W < 768 ? FIELD.cellMobile : FIELD.cellDesktop;
    while (Math.ceil(W / cell) * Math.ceil(H / cell) > FIELD.maxCells) cell += 1;
    cols = Math.ceil(W / cell);
    rows = Math.ceil(H / cell);
    count = cols * rows;
    stats.cells = count;

    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);

    // Atenuación detrás del texto
    dim = new Float32Array(count).fill(1);
    textEls().forEach((el) => {
      const b = el.getBoundingClientRect();
      if (!b.width || !b.height) return;
      const c0 = Math.max(0, Math.floor((b.left - rect.left) / cell));
      const c1 = Math.min(cols - 1, Math.floor((b.right - rect.left) / cell));
      const r0 = Math.max(0, Math.floor((b.top - rect.top) / cell));
      const r1 = Math.min(rows - 1, Math.floor((b.bottom - rect.top) / cell));
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) dim[r * cols + c] = FIELD.textDim;
    });

    buildAtlas();

    // Capa de grilla: puntos casi invisibles, dibujada una sola vez
    gridLayer.width = canvas.width;
    gridLayer.height = canvas.height;
    const g = gridLayer.getContext('2d');
    if (g) {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          g.globalAlpha = FIELD.gridAlpha * (dim[r * cols + c] ?? 1);
          g.drawImage(atlas, sprite, 0, sprite, sprite, c * cell, r * cell, cell, cell);
        }
      }
    }

    ready = true;
    dirty = true;
  }

  /* ---------------------------------------------------------------- */
  /* Dibujo                                                            */
  /* ---------------------------------------------------------------- */

  const maxIdx = FIELD.ramp.length - 1;

  function draw(): void {
    if (!ready) return;
    const t0 = performance.now();

    const px = pointer.x;
    const py = pointer.y;
    const pres = pointer.presence;
    const R = FIELD.radius;
    const R2 = R * R;

    ctx!.setTransform(1, 0, 0, 1, 0, 0);
    ctx!.clearRect(0, 0, canvas.width, canvas.height);

    // Grilla de fondo: aparece de abajo hacia arriba (recorte que sube)
    if (build > 0) {
      const visibleH = build >= 1 ? canvas.height : canvas.height * build;
      ctx!.globalAlpha = clamp01(build * 1.5);
      ctx!.drawImage(gridLayer, 0, canvas.height - visibleH, canvas.width, visibleH, 0, canvas.height - visibleH, canvas.width, visibleH);
    }

    // Celdas encendidas cerca del puntero (solo las que están dentro del radio)
    if (pres > 0.01 && build > 0) {
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      const half = cell / 2;
      const c0 = Math.max(0, Math.floor((px - R) / cell));
      const c1 = Math.min(cols - 1, Math.floor((px + R) / cell));
      const r0 = Math.max(0, Math.floor((py - R) / cell));
      const r1 = Math.min(rows - 1, Math.floor((py + R) / cell));
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const x = c * cell + half;
          const y = r * cell + half;
          const ex = x - px;
          const ey = y - py;
          const dist2 = ex * ex + ey * ey;
          if (dist2 >= R2) continue;
          const dist = Math.sqrt(dist2) || 1;
          const k = 1 - dist / R;
          const f = k * k * pres;
          const idx = Math.min(maxIdx, Math.round(clamp01(f * FIELD.pointerStrength * 1.6) * maxIdx));
          if (idx <= 1 && f < 0.05) continue; // la grilla de fondo ya dibuja el punto
          const alpha = (FIELD.gridAlpha + FIELD.glowAlpha * f) * (dim[r * cols + c] ?? 1);
          if (alpha < 0.01) continue;
          const shift = f * FIELD.pointerShift;
          ctx!.globalAlpha = alpha > 1 ? 1 : alpha;
          ctx!.drawImage(
            atlas,
            Math.max(1, idx) * sprite,
            (f > 0.3 ? 1 : 0) * sprite,
            sprite,
            sprite,
            x - half + (ex / dist) * shift,
            y - half + (ey / dist) * shift,
            cell,
            cell,
          );
        }
      }
    }
    ctx!.globalAlpha = 1;

    const ms = performance.now() - t0;
    stats.avgMs = stats.avgMs * 0.95 + ms * 0.05;
  }

  /* ---------------------------------------------------------------- */
  /* Bucle                                                             */
  /* ---------------------------------------------------------------- */

  function frame(time: number): void {
    raf = 0;
    if (destroyed) return;

    if (buildStart >= 0 && build < 1) {
      build = clamp01((time - buildStart) / 1000 / FIELD.buildDuration);
      dirty = true;
    }

    // Puntero suavizado
    const dx = pointer.tx - pointer.x;
    const dy = pointer.ty - pointer.y;
    const dp = pointer.target - pointer.presence;
    if (Math.abs(dx) > 0.1 || Math.abs(dy) > 0.1 || Math.abs(dp) > 0.002) {
      pointer.x += dx * FIELD.pointerLerp;
      pointer.y += dy * FIELD.pointerLerp;
      pointer.presence += dp * FIELD.pointerLerp;
      if (Math.abs(pointer.target - pointer.presence) <= 0.002) pointer.presence = pointer.target;
      onPointer?.(pointer.x, pointer.y, pointer.presence);
      dirty = true;
    }

    if (dirty) {
      draw();
      dirty = false;
    }
    loop();
  }

  function loop(): void {
    if (reducedMotion || destroyed || !visible || document.hidden || raf) return;
    raf = requestAnimationFrame(frame);
  }

  function stop(): void {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  /* ---------------------------------------------------------------- */
  /* Eventos                                                           */
  /* ---------------------------------------------------------------- */

  const toLocal = (clientX: number, clientY: number) => {
    const r = hero.getBoundingClientRect();
    pointer.tx = clientX - r.left;
    pointer.ty = clientY - r.top;
    if (pointer.presence < 0.01) {
      // primera entrada: sin "viaje" desde la posición anterior
      pointer.x = pointer.tx;
      pointer.y = pointer.ty;
    }
    pointer.target = 1;
  };

  const onPointerMove = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' || e.pointerType === 'pen') toLocal(e.clientX, e.clientY);
  };
  const onPointerLeave = () => {
    pointer.target = 0;
  };
  /*
   * Táctil: escuchas pasivas (el scroll nunca se bloquea). Un toque sin mover el dedo ya se ve
   * (la presencia arranca alta y se suelta un instante después); con el dedo quieto mientras la
   * página scrollea, la posición se recalcula con cada scroll.
   */
  let finger: { x: number; y: number } | null = null;
  let releaseTimer = 0;
  const onTouchMove = (e: TouchEvent) => {
    const touch = e.touches[0];
    if (!touch) return;
    clearTimeout(releaseTimer);
    finger = { x: touch.clientX, y: touch.clientY };
    toLocal(touch.clientX, touch.clientY);
  };
  const onTouchStart = (e: TouchEvent) => {
    onTouchMove(e);
    if (finger) pointer.presence = Math.max(pointer.presence, 0.8);
    loop();
  };
  const onTouchEnd = () => {
    finger = null;
    clearTimeout(releaseTimer);
    releaseTimer = window.setTimeout(() => (pointer.target = 0), 260);
  };
  const onScroll = () => {
    if (finger) toLocal(finger.x, finger.y);
  };

  let resizeRaf = 0;
  const onResize = () => {
    if (resizeRaf) return;
    resizeRaf = requestAnimationFrame(() => {
      resizeRaf = 0;
      buildGrid();
      if (reducedMotion) draw();
    });
  };

  const io = new IntersectionObserver((entries) => {
    visible = entries.some((entry) => entry.isIntersecting);
    if (visible) loop();
    else stop();
  });

  const onVisibility = () => {
    if (document.hidden) stop();
    else loop();
  };

  const ro = new ResizeObserver(onResize);

  /* ---------------------------------------------------------------- */
  /* Inicio                                                            */
  /* ---------------------------------------------------------------- */

  const fontsReady = document.fonts
    ? document.fonts.load('400 16px "Sometype Mono"').then(() => document.fonts.ready)
    : Promise.resolve();

  fontsReady.then(() => {
    if (destroyed) return;
    buildGrid();
    ro.observe(hero);

    if (reducedMotion) {
      draw(); // un solo cuadro estático
      return;
    }

    io.observe(hero);
    document.addEventListener('visibilitychange', onVisibility);
    if (window.matchMedia('(hover: hover)').matches) {
      hero.addEventListener('pointermove', onPointerMove, { passive: true });
      hero.addEventListener('pointerleave', onPointerLeave);
    }
    hero.addEventListener('touchmove', onTouchMove, { passive: true });
    hero.addEventListener('touchstart', onTouchStart, { passive: true });
    hero.addEventListener('touchend', onTouchEnd, { passive: true });
    hero.addEventListener('touchcancel', onTouchEnd, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });

    start.then(() => {
      buildStart = performance.now();
      loop();
    });
    loop();
  });

  return {
    stats,
    destroy() {
      destroyed = true;
      stop();
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      hero.removeEventListener('pointermove', onPointerMove);
      hero.removeEventListener('pointerleave', onPointerLeave);
      hero.removeEventListener('touchmove', onTouchMove);
      hero.removeEventListener('touchstart', onTouchStart);
      hero.removeEventListener('touchend', onTouchEnd);
      hero.removeEventListener('touchcancel', onTouchEnd);
      window.removeEventListener('scroll', onScroll);
      clearTimeout(releaseTimer);
    },
  };
}
