/**
 * Hero: videos de fondo (src/scripts/hero-video.ts) dibujados con WebGL y distorsión que sigue
 * al puntero (src/scripts/hero-gl.ts), y encima el campo de caracteres (src/scripts/hero-field.ts).
 * El texto lo revela motion.ts tras la intro.
 *
 * Sin WebGL: <video> normal con las capas CSS de tinte y oscurecimiento, sin distorsión.
 *
 * Con prefers-reduced-motion o ahorro de datos: solo el póster del primer clip, sin cambios
 * de clip (el contador no se muestra).
 */
import { introDone, prefersReducedMotion } from './motion';
import { createHeroField, type HeroField } from './hero-field';
import { createHeroVideo, type ClipData, type HeroVideo } from './hero-video';

declare global {
  interface Window {
    __heroField?: HeroField;
    __heroVideo?: HeroVideo;
  }
  interface Navigator {
    connection?: { saveData?: boolean };
  }
}

const TINTS: Record<string, string> = {
  tomate: 'var(--tomate)',
  hueso: 'var(--hueso)',
  salvia: 'var(--salvia)',
};

/** Colores en RGB 0–1 para el shader (mismos valores que tokens.css). */
const hex = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number];
const TINT_RGB: Record<string, [number, number, number]> = {
  tomate: hex('#ff5a36'),
  hueso: hex('#f2ede3'),
  salvia: hex('#c9d8b6'),
};
const INK_RGB = hex('#14161a');

const hero = document.querySelector<HTMLElement>('[data-hero]');

function readClips(el: HTMLElement): ClipData[] {
  try {
    return JSON.parse(el.dataset['heroClips'] ?? '[]') as ClipData[];
  } catch {
    return [];
  }
}

if (hero) {
  const canvas = hero.querySelector<HTMLCanvasElement>('[data-hero-field]');
  const content = hero.querySelector<HTMLElement>('[data-hero-content]');
  const glCanvas = hero.querySelector<HTMLCanvasElement>('[data-hero-gl]');
  const counter = hero.querySelector<HTMLButtonElement>('[data-hero-counter]');
  const counterCurrent = counter?.querySelector<HTMLElement>('[data-hero-current]');
  const slots = [...hero.querySelectorAll<HTMLVideoElement>('[data-hero-video]')];
  const clips = readClips(hero);
  const reduced = prefersReducedMotion();
  const saveData = Boolean(navigator.connection?.saveData);

  // Videos ------------------------------------------------------------------
  const pad = (n: number) => String(n).padStart(2, '0');
  const applyClip = (clip: ClipData, index: number) => {
    hero.style.setProperty('--hero-tint', TINTS[clip.tint] ?? 'transparent');
    hero.style.setProperty('--hero-shade', String(clip.shade));
    if (counterCurrent) counterCurrent.textContent = pad(index + 1);
  };

  const [slotA, slotB] = slots;
  if (slotA && slotB && clips.length && !reduced && !saveData) {
    const lazyNext = window.matchMedia('(max-width: 767px), (hover: none)').matches;
    const cycler = createHeroVideo({
      hero,
      slots: [slotA, slotB],
      clips,
      start: introDone,
      lazyNext,
      interval: Number(hero.dataset['heroInterval'] ?? 7),
      fade: Number(hero.dataset['heroFade'] ?? 1.2),
      preloadLead: Number(hero.dataset['heroLead'] ?? 3),
      onClip: applyClip,
      glCanvas,
      tintColors: TINT_RGB,
      ink: INK_RGB,
      tintAmount: Number(hero.dataset['heroTintOpacity'] ?? 0.3),
      touch: !window.matchMedia('(hover: hover) and (pointer: fine)').matches,
      guard: hero.querySelector<HTMLElement>('#hero-title'),
      // con WebGL el canvas reemplaza a los <video> y aplica él mismo el tinte y el oscurecimiento
      onGL: (active) => hero.classList.toggle('hero--gl', active),
    });
    if (cycler) {
      window.__heroVideo = cycler;
      if (counter && clips.length > 1) {
        counter.hidden = false;
        counter.addEventListener('click', () => cycler.next());
      }
    }
  }

  // Campo de caracteres (encima del video) ---------------------------------------
  if (canvas && content) {
    const field = createHeroField({
      hero,
      canvas,
      textEls: () => [...content.children].filter((el): el is HTMLElement => el instanceof HTMLElement),
      reducedMotion: reduced,
      start: introDone,
    });
    if (field) window.__heroField = field;
  }
}
