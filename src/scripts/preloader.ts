/**
 * Intro (≈1,6 s, una vez por sesión): barras que crecen, el punto cae con rebote
 * y el panel sube mientras arranca el reveal del hero.
 * Saltable con clic o Esc; nunca bloquea más de 2 s.
 */
import { gsap, signalIntroDone, startScroll } from './motion';

const root = document.documentElement;
const panel = document.querySelector<HTMLElement>('[data-preloader]');

const MAX_BLOCK_MS = 2000;
const HERO_OVERLAP = 0.3; // el hero arranca 0,3 s antes de que termine de subir el panel

function finish(): void {
  root.classList.remove('is-loading');
  panel?.remove();
}

function initPreloader(): void {
  if (!panel || !root.classList.contains('is-loading')) {
    panel?.remove();
    signalIntroDone();
    return;
  }

  try {
    sessionStorage.setItem('gv_intro', '1');
  } catch {
    /* modo privado sin storage: la intro se vuelve a ver, no pasa nada */
  }

  const mark = panel.querySelector<SVGSVGElement>('svg');
  const bar1 = panel.querySelector('[data-pre-bar1]');
  const bar2 = panel.querySelector('[data-pre-bar2]');
  const dot = panel.querySelector('[data-pre-dot]');

  // El punto cae 140 px (en unidades del SVG, que está escalado)
  const scale = mark ? mark.getBoundingClientRect().width / 210 : 1;
  const fall = 140 / (scale || 1);

  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    startScroll();
  };

  const tl = gsap.timeline({ onComplete: finish });

  tl.set([bar1, bar2], { scaleY: 0, transformOrigin: '50% 100%' })
    .set(dot, { y: -fall, autoAlpha: 0 })
    .set(mark, { visibility: 'visible' })
    .to(bar1, { scaleY: 1, duration: 0.7, ease: 'expo.out' }, 0)
    .to(bar2, { scaleY: 1, duration: 0.7, ease: 'expo.out' }, 0.12)
    .to(dot, { autoAlpha: 1, duration: 0.15, ease: 'none' }, 0.45)
    .to(dot, { y: 0, duration: 0.6, ease: 'bounce.out' }, 0.45)
    .addLabel('exit', '+=0.25')
    .call(release, [], 'exit')
    .to(panel, { yPercent: -100, duration: 0.9, ease: 'expo.inOut' }, 'exit')
    .call(signalIntroDone, [], `exit+=${0.9 - HERO_OVERLAP}`);

  const exitTime = tl.labels['exit'] ?? 0;

  const skip = () => {
    if (tl.time() < exitTime) tl.seek('exit');
  };

  panel.addEventListener('click', skip, { once: true });
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      skip();
      window.removeEventListener('keydown', onKey);
    }
  };
  window.addEventListener('keydown', onKey);

  // Seguridad (no es animación): si algo se demora, a los 2 s se libera sí o sí
  window.setTimeout(() => {
    skip();
    release();
  }, MAX_BLOCK_MS);
  window.setTimeout(() => {
    if (root.classList.contains('is-loading')) {
      tl.progress(1);
      finish();
      signalIntroDone();
    }
  }, MAX_BLOCK_MS + 1500);
}

initPreloader();
