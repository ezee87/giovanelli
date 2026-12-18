/**
 * Videos de fondo del hero: alterna los clips con fundido cruzado y, si hay WebGL, los dibuja
 * en un <canvas> con distorsión líquida que sigue al puntero (src/scripts/hero-gl.ts).
 *
 * Dos <video> ("slots") se turnan: uno se ve y el otro carga el clip siguiente. El fundido
 * empieza recién cuando el clip entrante ya está reproduciendo un cuadro real, así nunca
 * hay un parpadeo negro (mientras tanto el clip actual sigue en bucle).
 * - Con WebGL: los <video> quedan debajo del canvas; el fundido es el uniform u_mix.
 * - Sin WebGL (o si se pierde el contexto): se ven los <video> y el fundido es su opacidad.
 * - Escritorio: el clip siguiente se empieza a cargar `preloadLead` s antes de su turno.
 * - Móvil: se carga recién cuando es su turno.
 * - Se pausa todo cuando el hero sale de pantalla o la pestaña se oculta.
 * - Con prefers-reduced-motion o ahorro de datos no se usa este módulo: queda el póster.
 */
import { gsap } from './motion';
import { createHeroGL, type ClipLook, type DistortParams, type HeroGL } from './hero-gl';

/* ================================================================== */
/* PARÁMETROS DE LA DISTORSIÓN — cambiá estos valores para afinarla    */
/* ================================================================== */
export const DISTORT: DistortParams = {
  /** Radio del efecto en px a 1440 de ancho (escala con el ancho, mínimo 120). */
  radius: 200,
  /** Empuje: px de desplazamiento por cada px/cuadro de velocidad del puntero. */
  force: 2.2,
  /** Desplazamiento máximo (px). */
  maxPush: 80,
  /** Puntos de la estela (máx. 32). */
  trail: 32,
  /** Decaimiento de la estela por cuadro a 60 fps (0–1: más alto = dura más). */
  decay: 0.93,
  /** Suavizado del puntero (0–1: más alto = sigue más rápido). */
  pointerLerp: 0.3,
  /** Velocidad (px/cuadro) a la que la estela llega a su fuerza máxima. */
  speedForFull: 14,
  /** Amplitud de las ondas circulares (px). */
  ripple: 7,
  /** Velocidad de expansión de las ondas (px/s). */
  rippleSpeed: 420,
  /** Frecuencia de las ondas (radianes por px). */
  rippleFreq: 0.06,
  /** Separación máxima de R/G/B (px) donde la distorsión es máxima. */
  aberration: 7,
  /** Brillo extra en el centro del puntero (0.45 = +45 %). */
  brightness: 0.45,
  /** Cuánto se aclara el oscurecimiento cerca del puntero (0–1). */
  reveal: 0.45,
  /** Viraje hacia el color del clip cerca del puntero (0–1). */
  tintShift: 0.3,
  /** Multiplicador de fuerza en táctiles. */
  touchForce: 1,
  /** Un toque sin mover el dedo: fuerza de la onda que sale desde ese punto (1 = como un arrastre rápido). */
  tapForce: 2.6,
  /** Ondulación ambiental en táctiles (px). */
  ambient: 2.2,
  /** Atenuación del brillo detrás del H1 (0–1), para que el título mantenga contraste AA. */
  textGuard: 0.8,
  /** Borde suave de esa zona (px a 1440 de ancho). */
  guardFeather: 70,
  /** DPR máximo del canvas (los clips son 720p). */
  maxDpr: 1,
};

/* ================================================================== */

export interface ClipData {
  id: string;
  mp4: string;
  /** Vacío si no hay .webm. */
  webm: string;
  poster: string;
  tint: string;
  shade: number;
}

interface CyclerOptions {
  hero: HTMLElement;
  slots: [HTMLVideoElement, HTMLVideoElement];
  clips: ClipData[];
  /** Se resuelve al terminar la intro: ahí empieza a reproducirse. */
  start: Promise<void>;
  /** true en móvil: no precargar el siguiente antes de su turno. */
  lazyNext: boolean;
  interval: number;
  fade: number;
  preloadLead: number;
  /** Se llama al empezar cada fundido (y al inicio con el primer clip). */
  onClip: (clip: ClipData, index: number) => void;
  /** Canvas WebGL (null = sin distorsión). */
  glCanvas: HTMLCanvasElement | null;
  /** Colores RGB 0–1 de cada tinte y de la tinta. */
  tintColors: Record<string, [number, number, number]>;
  ink: [number, number, number];
  tintAmount: number;
  touch: boolean;
  /** Texto cuyo fondo no se aclara de más con el cursor (el H1). */
  guard?: HTMLElement | null;
  /** Se llama con true cuando el canvas WebGL reemplaza a los <video>, y con false si se pierde. */
  onGL: (active: boolean) => void;
}

export interface HeroVideo {
  /** Pasa al clip siguiente ahora (botón del contador). */
  next: () => void;
  destroy: () => void;
  /** Para QA. */
  stats: { switches: number; index: number };
  gl: HeroGL | null;
}

const TICK_MS = 200;

/** Resuelve cuando el video ya pintó un cuadro (o enseguida si el navegador no sabe avisarlo). */
function firstFrame(video: HTMLVideoElement): Promise<void> {
  return new Promise((resolve) => {
    // Seguro: si el aviso no llega (video tapado u opacidad 0), alcanza con que esté reproduciendo
    window.setTimeout(resolve, 600);
    // (en algunos navegadores viejos no existe aunque los tipos digan que sí)
    const v = video as HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number };
    if (typeof v.requestVideoFrameCallback === 'function') {
      v.requestVideoFrameCallback(() => resolve());
      return;
    }
    const onTime = () => {
      if (video.currentTime > 0) {
        video.removeEventListener('timeupdate', onTime);
        resolve();
      }
    };
    video.addEventListener('timeupdate', onTime);
  });
}

export function createHeroVideo(opts: CyclerOptions): HeroVideo | null {
  const { hero, slots, clips, interval, fade, preloadLead, lazyNext, onClip } = opts;
  if (!clips.length) return null;

  const stats = { switches: 0, index: 0 };
  /** Índice del clip cargado en cada slot (-1 = ninguno). */
  const loaded = [-1, -1];
  const broken = new Set<number>();

  let active = 0; // slot visible
  let current = 0; // clip visible
  let elapsed = 0;
  let lastTick = 0;
  let timer = 0;
  let started = false;
  let visible = true;
  let switching = false;
  let wantNext = false;
  let preloaded = false;
  let destroyed = false;

  const other = (slot: number) => (slot === 0 ? 1 : 0);
  const video = (slot: number) => slots[slot]!;

  /** El siguiente clip que no esté roto. */
  const nextIndex = (from: number) => {
    for (let step = 1; step <= clips.length; step++) {
      const i = (from + step) % clips.length;
      if (!broken.has(i)) return i;
    }
    return from;
  };

  /* ---------------------------------------------------------------- */
  /* WebGL                                                             */
  /* ---------------------------------------------------------------- */

  let gl: HeroGL | null = null;
  let glActive = false;
  const lookOf = (clip: ClipData): ClipLook => ({
    tint: opts.tintColors[clip.tint] ?? [1, 1, 1],
    shade: clip.shade,
  });

  if (opts.glCanvas) {
    gl = createHeroGL({
      hero,
      canvas: opts.glCanvas,
      videos: slots,
      params: DISTORT,
      ink: opts.ink,
      tintAmount: opts.tintAmount,
      touch: opts.touch,
      guard: opts.guard ?? null,
      onReady: () => {
        glActive = true;
        opts.onGL(true);
      },
      onLost: () => {
        // sin contexto: vuelven a verse los <video> normales
        glActive = false;
        gl = null;
        gsap.set(video(active), { opacity: 1 });
        gsap.set(video(other(active)), { opacity: 0 });
        opts.onGL(false);
      },
    });
    gl?.setLook(0, lookOf(clips[0]!));
  }

  /* ---------------------------------------------------------------- */
  /* Carga                                                             */
  /* ---------------------------------------------------------------- */

  function setSources(v: HTMLVideoElement, clip: ClipData, skipWebm: boolean): void {
    v.replaceChildren();
    const add = (src: string, type: string) => {
      const s = document.createElement('source');
      s.src = src;
      s.type = type;
      v.append(s);
    };
    if (clip.webm && !skipWebm) add(clip.webm, 'video/webm');
    add(clip.mp4, 'video/mp4');
  }

  /** Carga un clip en un slot y resuelve cuando puede reproducirse. */
  function load(slot: number, index: number, preload: 'metadata' | 'auto'): Promise<void> {
    const v = video(slot);
    const clip = clips[index]!;
    gl?.setLook(slot, lookOf(clip));
    if (loaded[slot] === index && v.readyState >= 3) {
      v.currentTime = 0;
      return Promise.resolve();
    }
    loaded[slot] = index;
    v.poster = clip.poster;
    v.preload = preload;
    setSources(v, clip, false);
    v.load();

    return new Promise((resolve, reject) => {
      let triedMp4 = false;
      const cleanup = () => {
        v.removeEventListener('canplay', onReady);
        v.removeEventListener('error', onError, true);
      };
      const onReady = () => {
        cleanup();
        resolve();
      };
      // Algunas GPU fallan al decodificar el .webm aunque el navegador diga que lo soporta,
      // y en ese caso no pasa solo al siguiente <source>: se reintenta solo con el .mp4.
      const onError = () => {
        if (!triedMp4 && clip.webm) {
          triedMp4 = true;
          setSources(v, clip, true);
          v.load();
          return;
        }
        cleanup();
        reject(new Error(`No se pudo cargar ${clip.id}`));
      };
      v.addEventListener('canplay', onReady);
      v.addEventListener('error', onError, true); // los errores de <source> no burbujean
    });
  }

  /* ---------------------------------------------------------------- */
  /* Fundido                                                           */
  /* ---------------------------------------------------------------- */

  let pending: Promise<void> | null = null;

  function preloadNext(): void {
    if (preloaded) return;
    preloaded = true;
    const incoming = other(active);
    pending = load(incoming, nextIndex(current), 'auto');
    pending.catch(() => {
      /* se resuelve en switchClip */
    });
  }

  /** Fundido de `outSlot` a `inSlot`: en el shader (u_mix) o con la opacidad de los <video>. */
  function crossfade(outSlot: number, inSlot: number, done: () => void): void {
    const vIn = video(inSlot);
    const vOut = video(outSlot);
    vIn.classList.add('is-front');
    vOut.classList.remove('is-front');

    if (glActive && gl) {
      const state = gl.state;
      state.from = outSlot;
      state.to = inSlot;
      state.mix = 0;
      gsap.set(vIn, { opacity: 1 }); // por si se pierde el contexto a mitad de camino
      gsap.to(state, {
        mix: 1,
        duration: fade,
        ease: 'power1.inOut',
        overwrite: true,
        onComplete: () => {
          state.from = inSlot;
          state.to = outSlot;
          state.mix = 0;
          gsap.set(vOut, { opacity: 0 });
          done();
        },
      });
      return;
    }

    gsap.fromTo(
      vIn,
      { opacity: 0 },
      {
        opacity: 1,
        duration: fade,
        ease: 'power1.inOut',
        overwrite: true,
        onComplete: () => {
          gsap.set(vOut, { opacity: 0 });
          done();
        },
      },
    );
  }

  async function switchClip(): Promise<void> {
    if (switching || destroyed) return;
    const to = nextIndex(current);
    if (to === current) return; // un solo clip disponible
    switching = true;
    wantNext = false;
    const inSlot = other(active);
    const outSlot = active;
    const vIn = video(inSlot);
    const vOut = video(outSlot);

    try {
      if (!preloaded || loaded[inSlot] !== to) {
        preloaded = true;
        pending = load(inSlot, to, 'auto');
      }
      await pending;
      if (destroyed) return;
      vIn.currentTime = 0;
      await vIn.play();
      await firstFrame(vIn);
    } catch {
      // El clip no carga o no se puede reproducir: se saltea y se sigue con el actual
      broken.add(to);
      loaded[inSlot] = -1;
      switching = false;
      preloaded = false;
      elapsed = interval; // reintenta con el siguiente en el próximo tick
      return;
    }
    if (destroyed) return;

    current = to;
    stats.index = to;
    onClip(clips[to]!, to);
    crossfade(outSlot, inSlot, () => {
      vOut.pause();
      active = inSlot;
      elapsed = 0;
      preloaded = false;
      pending = null;
      switching = false;
      stats.switches += 1;
      if (wantNext) tick();
    });
  }

  /* ---------------------------------------------------------------- */
  /* Reloj (solo corre mientras el hero se ve)                        */
  /* ---------------------------------------------------------------- */

  function tick(): void {
    const now = performance.now();
    if (!switching) elapsed += (now - lastTick) / 1000;
    lastTick = now;
    if (switching) return;
    if (!lazyNext && elapsed >= interval - preloadLead) preloadNext();
    if (elapsed >= interval || wantNext) void switchClip();
  }

  const running = () => started && visible && !document.hidden && !destroyed;

  function resume(): void {
    gl?.setRunning(true);
    if (!running() || timer) return;
    lastTick = performance.now();
    video(active).play().catch(() => {});
    if (switching) video(other(active)).play().catch(() => {});
    timer = window.setInterval(tick, TICK_MS);
  }

  function pause(): void {
    gl?.setRunning(false);
    if (timer) window.clearInterval(timer);
    timer = 0;
    slots.forEach((v) => v.pause());
  }

  const sync = () => (running() ? resume() : pause());

  const io = new IntersectionObserver((entries) => {
    visible = entries.some((entry) => entry.isIntersecting);
    sync();
  });
  document.addEventListener('visibilitychange', sync);

  /* ---------------------------------------------------------------- */
  /* Inicio                                                            */
  /* ---------------------------------------------------------------- */

  gsap.set(video(0), { opacity: 1 });
  gsap.set(video(1), { opacity: 0 });
  video(0).classList.add('is-front');
  onClip(clips[0]!, 0);

  // Solo el primer clip se pide al cargar la página, y solo sus metadatos
  const first = load(0, 0, 'metadata');
  first.catch(() => broken.add(0));

  opts.start.then(async () => {
    if (destroyed) return;
    try {
      // play() dispara la descarga; si se interrumpe (p. ej. reintento con .mp4), se espera y se reintenta
      await video(0)
        .play()
        .catch(async () => {
          await first;
          await video(0).play();
        });
    } catch {
      // Sin reproducción automática (p. ej. modo ahorro de energía): queda el póster
      gl?.destroy();
      gl = null;
      return;
    }
    started = true;
    io.observe(hero);
    sync();
  });

  return {
    stats,
    get gl() {
      return gl;
    },
    next() {
      if (!started || clips.length < 2) return;
      wantNext = true;
      if (running() && !switching) tick();
    },
    destroy() {
      destroyed = true;
      pause();
      io.disconnect();
      document.removeEventListener('visibilitychange', sync);
      gl?.destroy();
      gl = null;
    },
  };
}
