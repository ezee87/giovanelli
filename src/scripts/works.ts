/**
 * Trabajos: filas + una hoja (diálogo modal) por proyecto.
 * - Entrada: las filas se revelan con una máscara desde abajo (stagger 0,08), una vez.
 * - Hoja: al tocar una fila sube desde abajo (1 s, expo.out) sobre la página oscurecida, y las
 *   piezas de la fila entran desde la derecha en cascada. Se cierra con ( Cerrar ), Esc o un clic
 *   en la parte oscurecida; baja en 0,55 s. Mientras está abierta: scroll de la página detenido,
 *   el resto de la página inerte y el foco atrapado adentro.
 * - Navegación: ( ← ) 03 / 10 ( → ) en la hoja pasa al trabajo anterior/siguiente (circular) sin
 *   cerrarla: el contenido sale hacia un lado y entra el del otro. Al cerrar, la página queda en la
 *   fila del último trabajo visto.
 * - Fila de la hoja: video completo + todas las capturas, al mismo alto. Se arrastra con el mouse
 *   (con inercia), con la rueda o el trackpad (vertical u horizontal, suavizado), con ← → (de a una
 *   pieza) o deslizando en táctiles. Un arrastre de más de 5 px no cuenta como clic.
 * - Video completo ({slug}-full.mp4): se pide recién al abrir la hoja y arranca desde 0 (muted, sin
 *   loop); al cerrarla se pausa, vuelve a 0 y se libera. Controles propios: play/pausa, barra de
 *   progreso arrastrable y tiempo; al terminar queda en el último cuadro con "repetir".
 *   Con reduced-motion no arranca solo (se ve el póster) y la hoja aparece sin desplazarse.
 * - Hover (escritorio): cada imagen de la tira de la fila se corre distinto según el mouse (±6 px,
 *   solo en horizontal para que todas sigan con el mismo borde superior).
 */
import { gsap, lenis, QUERY_MOTION, QUERY_REDUCE, prefersReducedMotion, startScroll, stopScroll } from './motion';

const root = document.documentElement;
const list = document.querySelector<HTMLElement>('[data-works-list]');

const dur = (s: number) => (prefersReducedMotion() ? 0 : s);

/** Celular: el visor es de pantalla completa con las piezas apiladas (ver Works.astro). */
const PHONE = window.matchMedia('(max-width: 767px)');

/* ------------------------------------------------------------------ */
/* Reproductor del video completo                                      */
/* ------------------------------------------------------------------ */

interface Player {
  video: HTMLVideoElement;
  start: () => void;
  stop: () => void;
  /** Sigue reproduciendo si estaba en marcha (al volver de una captura). */
  resume: () => void;
  pause: () => void;
}

const fmt = (t: number) => {
  const s = Math.max(0, Math.floor(Number.isFinite(t) ? t : 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

function createPlayer(root: HTMLElement): Player | null {
  const video = root.querySelector<HTMLVideoElement>('[data-video]');
  const playBtn = root.querySelector<HTMLButtonElement>('[data-play]');
  const seek = root.querySelector<HTMLInputElement>('[data-seek]');
  const time = root.querySelector<HTMLElement>('[data-time]');
  if (!video || !playBtn || !seek || !time) return null;

  /** El usuario quiere que se reproduzca (no lo pausó él). */
  let wanted = false;
  let scrubbing = false;
  let resumeAfterScrub = false;
  let raf = 0;

  const render = () => {
    const d = video.duration;
    const t = video.currentTime;
    const p = d > 0 ? Math.min(1, t / d) : 0;
    if (!scrubbing) seek.value = String(Math.round(p * 1000));
    seek.style.setProperty('--p', `${(Number(seek.value) / 10).toFixed(2)}%`);
    seek.setAttribute('aria-valuetext', `${fmt(t)} de ${fmt(d)}`);
    time.textContent = `${fmt(t)} / ${fmt(d)}`;
  };

  const setButton = () => {
    const [text, label] = video.ended
      ? ['( repetir )', 'Repetir el video']
      : video.paused
        ? ['( play )', 'Reproducir el video']
        : ['( pausa )', 'Pausar el video'];
    playBtn.textContent = text;
    playBtn.setAttribute('aria-label', label);
  };

  const loop = () => {
    render();
    raf = video.paused ? 0 : requestAnimationFrame(loop);
  };

  video.addEventListener('play', () => {
    setButton();
    if (!raf) raf = requestAnimationFrame(loop);
  });
  video.addEventListener('pause', setButton);
  video.addEventListener('ended', () => {
    wanted = false;
    setButton(); // queda en el último cuadro, con "( repetir )"
    render();
  });
  video.addEventListener('loadedmetadata', render);
  video.addEventListener('seeked', render);
  video.addEventListener('timeupdate', () => {
    if (!raf) render();
  });

  playBtn.addEventListener('click', () => {
    if (video.ended) video.currentTime = 0;
    if (video.paused) {
      wanted = true;
      video.play().catch(() => {});
    } else {
      wanted = false;
      video.pause();
    }
  });

  // Barra: arrastrar (o flechas del teclado) salta a ese punto
  const seekTo = () => {
    const d = video.duration;
    if (!(d > 0)) return;
    video.currentTime = (Number(seek.value) / 1000) * d;
    render();
  };
  seek.addEventListener('pointerdown', () => {
    scrubbing = true;
    resumeAfterScrub = !video.paused;
    video.pause();
  });
  seek.addEventListener('input', seekTo);
  const endScrub = () => {
    if (!scrubbing) return;
    scrubbing = false;
    seekTo();
    if (resumeAfterScrub && Number(seek.value) < 1000) {
      wanted = true;
      video.play().catch(() => {});
    }
  };
  seek.addEventListener('change', endScrub);
  seek.addEventListener('pointerup', endScrub);
  seek.addEventListener('pointercancel', endScrub);

  return {
    video,
    start() {
      const poster = video.dataset['poster'];
      if (poster && !video.poster) video.poster = poster;
      const src = video.dataset['src'];
      if (src && !video.getAttribute('src')) {
        video.preload = prefersReducedMotion() ? 'metadata' : 'auto';
        video.src = src;
      }
      video.currentTime = 0;
      render();
      setButton();
      if (prefersReducedMotion()) return; // sin reproducción automática: se ve el póster
      wanted = true;
      video.play().catch(() => {
        wanted = false; // el navegador la bloqueó: queda el póster con "( play )"
        setButton();
      });
    },
    stop() {
      wanted = false;
      video.pause();
      if (video.getAttribute('src')) {
        video.removeAttribute('src');
        video.preload = 'none';
        video.load(); // vuelve a 0 y libera lo descargado
      }
      cancelAnimationFrame(raf);
      raf = 0;
      seek.value = '0';
      seek.style.setProperty('--p', '0%');
      time.textContent = '0:00 / 0:00';
      setButton();
    },
    resume() {
      if (wanted && video.paused && !video.ended) video.play().catch(() => {});
    },
    pause() {
      video.pause(); // `wanted` queda igual: al volver al video sigue
    },
  };
}

/* ------------------------------------------------------------------ */
/* Fila de la hoja: arrastre con inercia, rueda y teclado               */
/* ------------------------------------------------------------------ */

const maxScroll = (track: HTMLElement) => Math.max(0, track.scrollWidth - track.clientWidth);

/** Desplaza la fila hasta `left`, suavizado (se puede interrumpir con otro pedido o un arrastre). */
function glideTo(track: HTMLElement, left: number, duration = 0.8): void {
  gsap.to(track, {
    scrollLeft: gsap.utils.clamp(0, maxScroll(track), left),
    duration: dur(duration),
    ease: 'power3.out',
    overwrite: true,
  });
}

function initTrack(track: HTMLElement, panel: HTMLElement): void {
  const DRAG_THRESHOLD = 5;
  let down = false;
  let moved = false;
  let suppressClick = false;
  let startX = 0;
  let startScroll = 0;
  let lastX = 0;
  let lastT = 0;
  let velocity = 0; // px/ms
  let raf = 0;
  /** Destino acumulado de la rueda (los pasos seguidos se suman en vez de pisarse). */
  let wheelTarget = 0;

  const stopMotion = () => {
    cancelAnimationFrame(raf);
    raf = 0;
    gsap.killTweensOf(track);
  };

  const glide = () => {
    let prev = performance.now();
    const step = (now: number) => {
      const dt = Math.min(48, now - prev);
      prev = now;
      track.scrollLeft -= velocity * dt;
      velocity *= Math.pow(0.94, dt / 16.67); // inercia suave, igual a cualquier tasa de refresco
      if (Math.abs(velocity) < 0.02 || track.scrollLeft <= 0 || track.scrollLeft >= maxScroll(track)) {
        raf = 0;
        return;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  };

  track.addEventListener('pointerdown', (event) => {
    // En táctiles, el scroll nativo. Los controles del video no arrastran la fila.
    if (event.pointerType === 'touch' || event.button !== 0) return;
    if ((event.target as Element).closest('[data-controls]')) return;
    stopMotion();
    down = true;
    moved = false;
    startX = lastX = event.clientX;
    lastT = event.timeStamp;
    startScroll = track.scrollLeft;
    velocity = 0;
  });

  track.addEventListener('pointermove', (event) => {
    if (!down) return;
    const dx = event.clientX - startX;
    if (!moved) {
      if (Math.abs(dx) <= DRAG_THRESHOLD) return;
      moved = true;
      track.setPointerCapture(event.pointerId);
      track.classList.add('is-dragging');
    }
    track.scrollLeft = startScroll - dx;
    const dt = Math.max(1, event.timeStamp - lastT);
    velocity = velocity * 0.6 + ((event.clientX - lastX) / dt) * 0.4;
    lastX = event.clientX;
    lastT = event.timeStamp;
  });

  const end = (event: PointerEvent) => {
    if (!down) return;
    down = false;
    if (!moved) return;
    suppressClick = true; // fue un arrastre: el clic que sigue no cuenta
    if (track.hasPointerCapture(event.pointerId)) track.releasePointerCapture(event.pointerId);
    if (event.timeStamp - lastT > 80) velocity = 0; // se detuvo antes de soltar
    if (!prefersReducedMotion() && Math.abs(velocity) > 0.05) glide();
    setTimeout(() => {
      track.classList.remove('is-dragging');
      suppressClick = false;
    }, 0);
  };
  track.addEventListener('pointerup', end);
  track.addEventListener('pointercancel', end);

  track.addEventListener(
    'click',
    (event) => {
      if (!suppressClick) return;
      event.preventDefault();
      event.stopPropagation();
      suppressClick = false;
    },
    true,
  );

  // Rueda o trackpad en cualquier parte de la hoja: mueve la fila (vertical u horizontal)
  panel.addEventListener(
    'wheel',
    (event) => {
      if (event.ctrlKey) return; // zoom del navegador
      const vertical = Math.abs(event.deltaY) >= Math.abs(event.deltaX);
      // Si la hoja misma tiene scroll vertical (pantallas muy bajas), el gesto vertical es para ella
      if (vertical && panel.scrollHeight > panel.clientHeight + 1) return;
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? track.clientWidth : 1;
      const delta = (vertical ? event.deltaY : event.deltaX) * unit;
      event.preventDefault();
      if (!delta) return;
      cancelAnimationFrame(raf);
      raf = 0;
      if (!gsap.isTweening(track)) wheelTarget = track.scrollLeft;
      wheelTarget = gsap.utils.clamp(0, maxScroll(track), wheelTarget + delta);
      glideTo(track, wheelTarget);
    },
    { passive: false },
  );

  // Con la fila enfocada, ← → van de a una pieza; Inicio/Fin a los extremos
  track.addEventListener('keydown', (event) => {
    const keys = ['ArrowRight', 'ArrowLeft', 'Home', 'End'];
    if (!keys.includes(event.key) || event.target !== track) return;
    event.preventDefault();
    stopMotion();
    if (event.key === 'Home') return glideTo(track, 0, 0.6);
    if (event.key === 'End') return glideTo(track, maxScroll(track), 0.6);
    const pad = parseFloat(getComputedStyle(track).paddingLeft) || 0;
    const stops = [...track.querySelectorAll<HTMLElement>('[data-sheet-item]')].map((item) => item.offsetLeft - pad);
    const now = track.scrollLeft;
    const next =
      event.key === 'ArrowRight'
        ? (stops.find((left) => left > now + 4) ?? maxScroll(track))
        : ([...stops].reverse().find((left) => left < now - 4) ?? 0);
    glideTo(track, next, 0.6);
  });
}

/* ------------------------------------------------------------------ */
/* Captura ampliada (celular): pantalla completa con zoom de dos dedos  */
/* ------------------------------------------------------------------ */

interface Zoom {
  open: (src: string, alt: string) => void;
  /** Cierra desde la interfaz (consume la entrada del historial). */
  requestClose: () => void;
  /** Cierra sin tocar el historial (lo llama el popstate). */
  close: () => void;
  isOpen: () => boolean;
}

const MAX_SCALE = 5;

function createZoom(layer: HTMLElement, returnFocus: () => HTMLElement | null): Zoom {
  const el = document.createElement('div');
  el.className = 'zoom';
  el.hidden = true;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', 'Captura ampliada');
  el.innerHTML =
    '<img class="zoom__img" alt="" draggable="false" />' +
    '<button class="zoom__close" type="button">Cerrar <span aria-hidden="true">×</span></button>' +
    '<p class="zoom__hint" aria-hidden="true">pellizcá para ampliar</p>';
  layer.append(el);
  const img = el.querySelector<HTMLImageElement>('.zoom__img')!;
  const closeBtn = el.querySelector<HTMLButtonElement>('.zoom__close')!;
  const hint = el.querySelector<HTMLElement>('.zoom__hint')!;

  let open = false;
  let pushed = false;
  // Transformación: escala s y desplazamiento (tx, ty), con origen arriba a la izquierda
  let s = 1;
  let tx = 0;
  let ty = 0;
  const pointers = new Map<number, { x: number; y: number }>();
  let pinch: { d: number; s: number; px: number; py: number } | null = null;
  let pan: { x: number; y: number; tx: number; ty: number } | null = null;
  let lastTap = 0;

  const clampT = () => {
    const w = el.clientWidth;
    const h = el.clientHeight;
    tx = gsap.utils.clamp(w - w * s, 0, tx);
    ty = gsap.utils.clamp(h - h * s, 0, ty);
  };
  const apply = (animate = false) => {
    clampT();
    gsap.to(img, { x: tx, y: ty, scale: s, duration: animate ? dur(0.35) : 0, ease: 'power3.out', overwrite: true });
  };
  const reset = (animate = false) => {
    s = 1;
    tx = 0;
    ty = 0;
    apply(animate);
  };
  const zoomAt = (scale: number, x: number, y: number) => {
    const px = (x - tx) / s;
    const py = (y - ty) / s;
    s = gsap.utils.clamp(1, MAX_SCALE, scale);
    tx = x - px * s;
    ty = y - py * s;
  };
  const mid = () => {
    const [a, b] = [...pointers.values()];
    return { x: (a!.x + b!.x) / 2, y: (a!.y + b!.y) / 2, d: Math.hypot(a!.x - b!.x, a!.y - b!.y) };
  };

  el.addEventListener('pointerdown', (event) => {
    if ((event.target as Element).closest('.zoom__close')) return;
    el.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    hint.style.opacity = '0';
    if (pointers.size === 2) {
      const m = mid();
      pinch = { d: m.d || 1, s, px: (m.x - tx) / s, py: (m.y - ty) / s };
      pan = null;
    } else if (pointers.size === 1) {
      pan = { x: event.clientX, y: event.clientY, tx, ty };
    }
  });
  el.addEventListener('pointermove', (event) => {
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pinch && pointers.size >= 2) {
      const m = mid();
      s = gsap.utils.clamp(0.8, MAX_SCALE, pinch.s * (m.d / pinch.d));
      tx = m.x - pinch.px * s;
      ty = m.y - pinch.py * s;
      gsap.set(img, { x: tx, y: ty, scale: s });
    } else if (pan && s > 1) {
      tx = pan.tx + event.clientX - pan.x;
      ty = pan.ty + event.clientY - pan.y;
      apply();
    }
  });
  const up = (event: PointerEvent) => {
    if (!pointers.delete(event.pointerId)) return;
    if (pointers.size < 2 && pinch) {
      pinch = null;
      if (s < 1.05) reset(true);
      else apply(true);
      const rest = [...pointers.values()][0];
      pan = rest ? { x: rest.x, y: rest.y, tx, ty } : null;
      return;
    }
    if (pointers.size) return;
    const moved = pan ? Math.hypot(event.clientX - pan.x, event.clientY - pan.y) : 99;
    pan = null;
    // Doble toque: amplía ×2,5 donde se tocó, o vuelve al tamaño original
    if (moved < 10 && event.type === 'pointerup') {
      if (event.timeStamp - lastTap < 320) {
        if (s > 1) reset(true);
        else {
          zoomAt(2.5, event.clientX, event.clientY);
          apply(true);
        }
        lastTap = 0;
      } else lastTap = event.timeStamp;
    }
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);

  const close = () => {
    if (!open) return;
    open = false;
    pushed = false;
    pointers.clear();
    pinch = null;
    pan = null;
    gsap.to(el, {
      autoAlpha: 0,
      duration: dur(0.25),
      ease: 'power2.in',
      onComplete: () => {
        el.hidden = true;
        img.removeAttribute('src');
      },
    });
    returnFocus()?.focus({ preventScroll: true });
  };
  const requestClose = () => {
    if (pushed) history.back();
    else close();
  };
  closeBtn.addEventListener('click', requestClose);

  return {
    open(src, alt) {
      if (open) return;
      open = true;
      img.src = src;
      img.alt = alt;
      el.hidden = false;
      hint.style.opacity = '';
      reset();
      gsap.fromTo(el, { autoAlpha: 0 }, { autoAlpha: 1, duration: dur(0.3), ease: 'power2.out' });
      history.pushState({ ...(history.state ?? {}), gvZoom: true }, '');
      pushed = true;
      closeBtn.focus({ preventScroll: true });
    },
    requestClose,
    close,
    isOpen: () => open,
  };
}

/* ------------------------------------------------------------------ */
/* Hojas                                                               */
/* ------------------------------------------------------------------ */

interface Sheet {
  el: HTMLElement;
  toggle: HTMLButtonElement;
  backdrop: HTMLElement;
  panel: HTMLElement;
  track: HTMLElement;
  items: HTMLElement[];
  reveals: HTMLElement[];
  closeBtn: HTMLElement | null;
  player: Player | null;
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex="0"]';

/** Con el ancho real de cada captura en pantalla, el navegador elige entre la de 800 y la de 1600 px. */
function setSizes(sheet: Sheet): void {
  sheet.track.querySelectorAll<HTMLImageElement>('img[srcset]').forEach((img) => {
    const width = img.parentElement?.getBoundingClientRect().width ?? 0;
    if (width > 0) img.sizes = `${Math.ceil(width)}px`;
  });
}

function initSheets(listEl: HTMLElement): void {
  const layer = document.createElement('div');
  layer.className = 'work-sheets';
  document.body.append(layer);

  const sheets: Sheet[] = gsap.utils.toArray<HTMLElement>('[data-work]', listEl).flatMap((item) => {
    const el = item.querySelector<HTMLElement>('[data-work-sheet]');
    const toggle = item.querySelector<HTMLButtonElement>('[data-work-toggle]');
    const backdrop = el?.querySelector<HTMLElement>('.sheet__backdrop');
    const panel = el?.querySelector<HTMLElement>('[data-sheet-panel]');
    const track = el?.querySelector<HTMLElement>('[data-sheet-track]');
    if (!el || !toggle || !backdrop || !panel || !track) return [];
    layer.append(el); // fuera de <main>: así el resto de la página puede quedar inerte
    return [
      {
        el,
        toggle,
        backdrop,
        panel,
        track,
        items: gsap.utils.toArray<HTMLElement>('[data-sheet-item]', track),
        reveals: gsap.utils.toArray<HTMLElement>('[data-sheet-reveal]', panel),
        closeBtn: el.querySelector<HTMLElement>('[data-sheet-first]'),
        player: createPlayer(el),
      },
    ];
  });

  let current: Sheet | null = null;
  /** La hoja que se abrió desde la página (al navegar, `current` cambia y esta no). */
  let openedFrom: Sheet | null = null;
  let timeline: gsap.core.Timeline | null = null;
  /** Hay un cambio de trabajo en curso (se ignoran más clics hasta que entra el nuevo). */
  let switching = false;
  let madeInert: Element[] = [];

  const setPageInert = (on: boolean) => {
    if (on) {
      madeInert = [...document.body.children].filter(
        (child) => child !== layer && !(child instanceof HTMLScriptElement) && !(child as HTMLElement).inert,
      );
      madeInert.forEach((child) => ((child as HTMLElement).inert = true));
    } else {
      madeInert.forEach((child) => ((child as HTMLElement).inert = false));
      madeInert = [];
    }
  };

  const hideNow = (sheet: Sheet) => {
    sheet.el.classList.remove('is-visible');
    sheet.player?.stop();
    gsap.killTweensOf(sheet.track);
    gsap.set([sheet.panel, sheet.backdrop, ...sheet.items, ...sheet.reveals], { clearProps: 'transform,opacity,visibility' });
  };

  const resize = new ResizeObserver(() => {
    if (current) setSizes(current);
  });

  /** Muestra la hoja, pide sus capturas y arranca el video. */
  const activate = (sheet: Sheet) => {
    current = sheet;
    sheet.toggle.setAttribute('aria-expanded', 'true');
    sheet.el.classList.add('is-visible');
    sheet.track.scrollLeft = 0;
    sheet.panel.scrollTop = 0;
    setSizes(sheet);
    // Escritorio: recién ahora se piden las capturas (en la hoja oculta no se descarga nada).
    // Celular: siguen diferidas y se piden a medida que se acercan al scroll del visor.
    if (!PHONE.matches) {
      sheet.track.querySelectorAll<HTMLImageElement>('img[loading="lazy"]').forEach((img) => (img.loading = 'eager'));
    }
    resize.observe(sheet.track);
    sheet.player?.start();
  };

  /** Entrada de la fila y de las franjas de texto (`dir`: 1 entra desde la derecha, -1 desde la izquierda). */
  const enterContent = (tl: gsap.core.Timeline, sheet: Sheet, at: number, dir = 1) =>
    tl
      .fromTo(
        sheet.items,
        // celular: las piezas están apiladas, suben en vez de entrar de costado
        PHONE.matches ? { y: 48, opacity: 0 } : { x: () => dir * Math.min(160, window.innerWidth * 0.12), opacity: 0 },
        { x: 0, y: 0, opacity: 1, duration: 1.2, stagger: 0.06, ease: 'expo.out', clearProps: 'transform,opacity' },
        at,
      )
      .fromTo(
        sheet.reveals,
        // solo opacidad (no visibility): "( Cerrar )" tiene el foco desde el primer cuadro
        { y: 18, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.8, stagger: 0.08, ease: 'expo.out', clearProps: 'transform,opacity' },
        at + 0.14,
      );

  /** `keyboard`: se abrió con Enter/Espacio → el foco va a "( Cerrar )"; con mouse o dedo, a la hoja. */
  const open = (sheet: Sheet, { keyboard = false } = {}) => {
    if (current === sheet) return;
    timeline?.kill();
    sheets.forEach((other) => other !== sheet && other.el.classList.contains('is-visible') && hideNow(other));
    openedFrom = sheet;

    root.classList.add('sheet-open');
    stopScroll();
    setPageInert(true);
    activate(sheet);
    (keyboard && sheet.closeBtn ? sheet.closeBtn : sheet.panel).focus({ preventScroll: true });

    const fast = prefersReducedMotion();
    timeline = gsap
      .timeline()
      .fromTo(sheet.backdrop, { autoAlpha: 0 }, { autoAlpha: 1, duration: fast ? 0.2 : 0.5, ease: 'power2.out' }, 0);
    if (fast) {
      timeline.fromTo(sheet.panel, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.2, ease: 'none' }, 0);
      return;
    }
    timeline.fromTo(sheet.panel, { yPercent: 100 }, { yPercent: 0, duration: 1, ease: 'expo.out' }, 0);
    enterContent(timeline, sheet, 0.16);
  };

  /**
   * Pasa al trabajo anterior (-1) o siguiente (1) sin cerrar: el contenido actual sale hacia el
   * lado contrario y entra el del otro trabajo. El panel tomate y el fondo oscuro no se mueven.
   */
  const go = (dir: 1 | -1, { keyboard = false } = {}) => {
    const from = current;
    if (!from || switching) return;
    const index = sheets.indexOf(from);
    const to = sheets[(index + dir + sheets.length) % sheets.length];
    if (!to || to === from) return;

    timeline?.kill();
    switching = true;
    from.player?.pause();

    const swap = () => {
      switching = false;
      resize.unobserve(from.track);
      from.toggle.setAttribute('aria-expanded', 'false');
      hideNow(from);
      activate(to);
      gsap.set(to.backdrop, { autoAlpha: 1 });
      if (PHONE.matches) gsap.fromTo(to.panel, { opacity: 0 }, { opacity: 1, duration: dur(0.3), ease: 'power2.out', clearProps: 'opacity' });
      const focusTarget = keyboard ? to.el.querySelector<HTMLElement>(`[data-sheet-go="${dir}"]`) : to.panel;
      (focusTarget ?? to.panel).focus({ preventScroll: true });
    };

    if (prefersReducedMotion()) {
      swap();
      return;
    }
    timeline = gsap
      .timeline()
      .to(PHONE.matches ? from.panel : [...from.items, ...from.reveals], PHONE.matches ? { opacity: 0, duration: 0.28, ease: 'power2.in' } : { x: -dir * 60, opacity: 0, duration: 0.28, ease: 'power2.in', stagger: 0.02 }, 0)
      .add(swap);
    enterContent(timeline, to, timeline.duration(), dir);
  };

  const close = ({ focus = true } = {}) => {
    const sheet = current;
    if (!sheet) return;
    current = null;
    switching = false;
    timeline?.kill();
    resize.unobserve(sheet.track);
    sheet.player?.pause();

    sheet.toggle.setAttribute('aria-expanded', 'false');
    root.classList.remove('sheet-open');
    setPageInert(false);
    startScroll();
    // Si se navegó a otro trabajo, la página salta (detrás de la hoja) a la fila de ese trabajo
    if (sheet !== openedFrom) {
      const row = sheet.toggle.closest<HTMLElement>('[data-work]');
      if (row) {
        const top = row.getBoundingClientRect().top + window.scrollY - (window.innerHeight - row.offsetHeight) / 2;
        if (lenis) lenis.scrollTo(Math.max(0, top), { immediate: true, force: true });
        else window.scrollTo({ top: Math.max(0, top), behavior: 'instant' });
      }
    }
    openedFrom = null;
    if (focus) sheet.toggle.focus({ preventScroll: true });

    const fast = prefersReducedMotion();
    timeline = gsap
      .timeline({ onComplete: () => hideNow(sheet) })
      .to(sheet.panel, fast ? { autoAlpha: 0, duration: 0.15, ease: 'none' } : { yPercent: 100, duration: 0.55, ease: 'power3.in' }, 0)
      .to(sheet.backdrop, { autoAlpha: 0, duration: fast ? 0.15 : 0.45, ease: 'power2.inOut' }, fast ? 0 : 0.1);
  };

  /*
   * Botón Atrás del teléfono (y del navegador): abrir el visor agrega una entrada al historial
   * con la misma URL; volver atrás lo cierra. Cerrar con el botón también consume esa entrada.
   */
  let historyEntry = false;
  const openFromPage = (sheet: Sheet, options?: { keyboard?: boolean }) => {
    if (!current && !historyEntry) {
      history.pushState({ ...(history.state ?? {}), gvSheet: true }, '');
      historyEntry = true;
    }
    open(sheet, options);
  };
  const requestClose = () => {
    if (historyEntry) history.back(); // el popstate cierra
    else close();
  };
  const zoom = createZoom(layer, () => current?.panel ?? null);
  window.addEventListener('popstate', () => {
    if (zoom.isOpen()) {
      zoom.close();
      return;
    }
    historyEntry = false;
    if (current) close();
  });

  sheets.forEach((sheet) => {
    // Tocar una captura (celular) la abre a pantalla completa
    sheet.track.addEventListener('click', (event) => {
      if (!PHONE.matches) return;
      const item = (event.target as Element).closest<HTMLElement>('[data-sheet-item]');
      const img = item?.querySelector('img');
      if (!item || !img || !item.dataset['zoomSrc']) return;
      zoom.open(item.dataset['zoomSrc'], img.alt);
    });
    sheet.toggle.addEventListener('click', (event) => openFromPage(sheet, { keyboard: event.detail === 0 }));
    // En táctiles la tira de la fila tiene scroll propio (queda por encima del botón): un toque también abre
    sheet.toggle
      .closest('[data-work]')
      ?.querySelector('[data-work-strip]')
      ?.addEventListener('click', () => openFromPage(sheet));
    sheet.el.querySelectorAll('[data-sheet-close]').forEach((btn) => btn.addEventListener('click', () => requestClose()));
    sheet.el.querySelectorAll<HTMLElement>('[data-sheet-go]').forEach((btn) => {
      const dir = btn.dataset['sheetGo'] === '-1' ? -1 : 1;
      btn.addEventListener('click', (event) => go(dir, { keyboard: event.detail === 0 }));
    });
    initTrack(sheet.track, sheet.panel);
  });

  // Esc cierra; Tab no sale de la hoja
  document.addEventListener('keydown', (event) => {
    if (!current) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      if (zoom.isOpen()) zoom.requestClose();
      else requestClose();
      return;
    }
    if (zoom.isOpen()) return;
    if (event.key !== 'Tab') return;
    const focusables = [...current.panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
      (el) => el.offsetParent !== null || el === current?.track,
    );
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (!first || !last) return;
    const active = document.activeElement as HTMLElement | null;
    if (!active || !current.panel.contains(active)) {
      event.preventDefault();
      first.focus();
    } else if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  });
}

/* ------------------------------------------------------------------ */
/* Parallax de la tira en hover                                       */
/* ------------------------------------------------------------------ */

/** Cuánto (y hacia dónde) se corre cada imagen según su posición en la tira. */
const PARALLAX = [1, -0.7, 0.5, -1, 0.8];
const PARALLAX_PX = 6;

function initParallax(root: HTMLElement): void {
  const mm = gsap.matchMedia();
  mm.add(`(hover: hover) and (pointer: fine) and (min-width: 768px) and ${QUERY_MOTION}`, () => {
    const cleanups = gsap.utils.toArray<HTMLElement>('[data-work-head]', root).map((head) => {
      const shots = gsap.utils.toArray<HTMLElement>('[data-work-shot]', head);
      const movers = shots.map((shot) => gsap.quickTo(shot, 'x', { duration: 0.6, ease: 'power3' }));
      const onMove = (event: PointerEvent) => {
        const rect = head.getBoundingClientRect();
        const nx = ((event.clientX - rect.left) / rect.width - 0.5) * 2; // -1 a 1
        movers.forEach((move, i) => move(nx * PARALLAX[i % PARALLAX.length]! * PARALLAX_PX));
      };
      const onLeave = () => movers.forEach((move) => move(0));
      head.addEventListener('pointermove', onMove);
      head.addEventListener('pointerleave', onLeave);
      return () => {
        head.removeEventListener('pointermove', onMove);
        head.removeEventListener('pointerleave', onLeave);
      };
    });
    return () => cleanups.forEach((fn) => fn());
  });
}

/* ------------------------------------------------------------------ */
/* Entrada de las filas                                                */
/* ------------------------------------------------------------------ */

function initReveal(root: HTMLElement): void {
  const heads = gsap.utils.toArray<HTMLElement>('[data-work-head]', root);
  const mm = gsap.matchMedia();

  mm.add({ motion: QUERY_MOTION, reduce: QUERY_REDUCE }, (context) => {
    const scrollTrigger = { trigger: root, start: 'top 85%', once: true };

    if (context.conditions?.['reduce']) {
      gsap.fromTo(heads, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3, ease: 'none', scrollTrigger });
      return;
    }

    gsap.fromTo(
      heads,
      { clipPath: 'inset(100% 0% 0% 0%)' },
      {
        clipPath: 'inset(0% 0% 0% 0%)',
        duration: 1.1,
        ease: 'expo.out',
        stagger: 0.08,
        clearProps: 'clipPath',
        scrollTrigger,
      },
    );
  });
}

if (list) {
  initSheets(list);
  initReveal(list);
  initParallax(list);
}
