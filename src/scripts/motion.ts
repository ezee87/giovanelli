/**
 * Movimiento global: Lenis + ScrollTrigger, color de fondo por sección,
 * revelados de texto y links ancla. Lo importa Base.astro una sola vez.
 */
import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';

gsap.registerPlugin(ScrollTrigger, SplitText);
gsap.defaults({ ease: 'expo.out' });

const root = document.documentElement;

export const QUERY_MOTION = '(prefers-reduced-motion: no-preference)';
export const QUERY_REDUCE = '(prefers-reduced-motion: reduce)';
export const prefersReducedMotion = (): boolean => window.matchMedia(QUERY_REDUCE).matches;

/* ------------------------------------------------------------------ */
/* Scroll suave (Lenis), sincronizado con ScrollTrigger                */
/* ------------------------------------------------------------------ */

export const lenis: Lenis | null = prefersReducedMotion() ? null : new Lenis({ lerp: 0.1, smoothWheel: true });

if (lenis) {
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}

export const stopScroll = (): void => lenis?.stop();
export const startScroll = (): void => lenis?.start();

const NAV_OFFSET = -80;

/** Scroll hasta un elemento (o 0 para volver arriba), con Lenis si está activo. */
export function scrollToTarget(target: HTMLElement | number, onComplete?: () => void): void {
  if (lenis) {
    lenis.scrollTo(target, {
      offset: typeof target === 'number' ? 0 : NAV_OFFSET,
      duration: 1.4,
      ...(onComplete ? { onComplete } : {}),
    });
    return;
  }
  const top = typeof target === 'number' ? target : target.getBoundingClientRect().top + window.scrollY + NAV_OFFSET;
  window.scrollTo({ top: Math.max(0, top), behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  onComplete?.();
}

/** Lleva el foco a la sección destino sin volver a scrollear (para teclado y lectores de pantalla). */
function focusTarget(target: HTMLElement): void {
  if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
  target.focus({ preventScroll: true });
}

/** Links ancla de toda la página: <a href="#seccion">. */
function initAnchorLinks(): void {
  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
    const link = (event.target as Element | null)?.closest<HTMLAnchorElement>('a[href^="#"]');
    if (!link) return;
    const id = link.getAttribute('href')?.slice(1);
    if (!id) return;
    const target = document.getElementById(id);
    if (!target) return;
    event.preventDefault();
    scrollToTarget(target);
    focusTarget(target);
  });
}

/* ------------------------------------------------------------------ */
/* Intro: el hero espera a que la intro libere la pantalla             */
/* ------------------------------------------------------------------ */

let resolveIntro: () => void = () => {};
export const introDone = new Promise<void>((resolve) => {
  resolveIntro = resolve;
});
export const signalIntroDone = (): void => resolveIntro();

/* ------------------------------------------------------------------ */
/* Color de fondo por sección                                          */
/* ------------------------------------------------------------------ */

const readToken = (name: string): string => getComputedStyle(root).getPropertyValue(`--${name}`).trim();

interface SectionColors {
  '--bg': string;
  '--fg': string;
  '--linea': string;
}

function colorsFor(section: HTMLElement): SectionColors {
  const fg = section.dataset['fg'] ?? 'hueso';
  return {
    '--bg': readToken(section.dataset['bg'] ?? 'tinta'),
    '--fg': readToken(fg),
    // texto claro → fondo oscuro → líneas claras
    '--linea': readToken(fg === 'hueso' ? 'linea-clara' : 'linea-oscura'),
  };
}

const SECTION_START = 0.55; // "top 55%"

function initSectionColors(): void {
  const sections = gsap.utils.toArray<HTMLElement>('[data-bg]');
  if (!sections.length) return;

  const apply = (colors: SectionColors) =>
    gsap.to(root, { ...colors, duration: 0.7, ease: 'power2.out', overwrite: 'auto' });

  sections.forEach((section) => {
    const colors = colorsFor(section);
    ScrollTrigger.create({
      trigger: section,
      start: 'top 55%',
      end: 'bottom 55%',
      onEnter: () => apply(colors),
      onEnterBack: () => apply(colors),
    });
  });

  // Estado inicial correcto aunque la página cargue a mitad de scroll
  const line = window.innerHeight * SECTION_START;
  const current = [...sections].reverse().find((s) => s.getBoundingClientRect().top <= line) ?? sections[0];
  if (current) gsap.set(root, colorsFor(current));
}

/* ------------------------------------------------------------------ */
/* Revelados                                                           */
/*   data-reveal="lines"  → título por líneas con máscara               */
/*   data-reveal="up"     → sube 20 px + opacidad                       */
/*   data-reveal-on="intro" → espera a la intro en vez de al scroll     */
/* ------------------------------------------------------------------ */

const show = (el: Element) => gsap.set(el, { visibility: 'visible' });

function initReveals(): void {
  const mm = gsap.matchMedia();

  mm.add({ motion: QUERY_MOTION, reduce: QUERY_REDUCE }, (context) => {
    const reduce = Boolean(context.conditions?.['reduce']);

    // Títulos por líneas -------------------------------------------------
    gsap.utils.toArray<HTMLElement>('[data-reveal="lines"]').forEach((el) => {
      const onIntro = el.dataset['revealOn'] === 'intro';

      if (reduce) {
        show(el);
        const fade = { autoAlpha: 1, duration: 0.3, ease: 'none' };
        if (onIntro) {
          gsap.set(el, { autoAlpha: 0 });
          introDone.then(() => gsap.to(el, fade));
        } else {
          gsap.fromTo(el, { autoAlpha: 0 }, { ...fade, scrollTrigger: { trigger: el, start: 'clamp(top 85%)', once: true } });
        }
        return;
      }

      SplitText.create(el, {
        type: 'lines',
        mask: 'lines',
        linesClass: 'split-line',
        autoSplit: true,
        onSplit(self) {
          show(el);
          const vars: gsap.TweenVars = {
            yPercent: 110,
            duration: 1.1,
            stagger: 0.08,
            ease: 'expo.out',
            // terminada la entrada, la máscara deja de recortar (ver .is-revealed en base.css)
            onComplete: () => el.classList.add('is-revealed'),
          };
          if (onIntro) {
            const tween = gsap.from(self.lines, { ...vars, paused: true });
            introDone.then(() => tween.play());
            return tween;
          }
          return gsap.from(self.lines, {
            ...vars,
            scrollTrigger: { trigger: el, start: 'clamp(top 85%)', once: true },
          });
        },
      });
    });

    // Elementos que suben ---------------------------------------------------
    const ups = gsap.utils.toArray<HTMLElement>('[data-reveal="up"]');
    const introUps = ups.filter((el) => el.dataset['revealOn'] === 'intro');
    const scrollUps = ups.filter((el) => el.dataset['revealOn'] !== 'intro');
    const from = reduce ? { autoAlpha: 0 } : { autoAlpha: 0, y: 20 };
    const to = reduce ? { autoAlpha: 1, duration: 0.3, ease: 'none' } : { autoAlpha: 1, y: 0, duration: 0.9 };

    if (introUps.length) {
      gsap.set(introUps, from);
      introDone.then(() => gsap.to(introUps, { ...to, stagger: 0.1, delay: reduce ? 0 : 0.35 }));
    }

    if (scrollUps.length) {
      gsap.set(scrollUps, from);
      ScrollTrigger.batch(scrollUps, {
        // clamp(): lo que está al fondo de la página (y nunca llega al 85 %) entra igual al final del scroll
        start: 'clamp(top 85%)',
        once: true,
        onEnter: (batch) => gsap.to(batch, { ...to, stagger: 0.06, overwrite: true }),
      });
    }
  });
}

/* ------------------------------------------------------------------ */
/* Inicio                                                              */
/* ------------------------------------------------------------------ */

declare global {
  interface Window {
    __gvMotion?: boolean;
  }
}

function init(): void {
  window.__gvMotion = true;
  if (root.classList.contains('is-loading')) stopScroll();

  initAnchorLinks();
  initSectionColors();

  // Partir los textos recién cuando la tipografía final está cargada
  document.fonts.ready.then(() => {
    initReveals();
    ScrollTrigger.refresh();
  });

  window.addEventListener('load', () => ScrollTrigger.refresh(), { once: true });
}

init();

export { gsap, ScrollTrigger, SplitText };
