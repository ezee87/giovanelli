/**
 * Videos de fondo del hero (se alternan con fundido cruzado).
 * - El orden de la lista es el orden de reproducción.
 * - Archivos en public/hero/: {id}.mp4, {id}.webm y {id}-poster.webp (1280×720, ~10 s).
 * - Si falta el .mp4 o el póster de un clip, ese clip se omite al compilar (sin errores 404).
 *   Sin ningún clip, el hero queda con fondo tinta y el campo de puntos.
 * - tint: color de la capa "multiply" que le da identidad a cada clip.
 * - shade: opacidad de la capa oscura (tinta) para que el H1 mantenga contraste AA.
 */

export type HeroTint = 'tomate' | 'hueso' | 'salvia';

export interface HeroClip {
  id: string;
  mp4: string;
  webm: string;
  poster: string;
  tint: HeroTint;
  /** Opacidad de la capa oscura (0–1). Por defecto HERO_VIDEO.shade. */
  shade?: number;
}

const clip = (id: string, tint: HeroTint, shade?: number): HeroClip => ({
  id,
  mp4: `/hero/${id}.mp4`,
  webm: `/hero/${id}.webm`,
  poster: `/hero/${id}-poster.webp`,
  tint,
  ...(shade === undefined ? {} : { shade }),
});

export const HERO_CLIPS: HeroClip[] = [
  clip('clip-01', 'tomate'),
  clip('clip-03', 'hueso'),
  clip('clip-05', 'tomate'),
  clip('clip-02', 'salvia', 0.65), // muy brillante (amarillo): capa oscura más fuerte
  clip('clip-04', 'tomate'),
];

/** Ajustes del ciclo de videos. */
export const HERO_VIDEO = {
  /** Segundos que se ve cada clip. */
  interval: 7,
  /** Duración del fundido cruzado (s). */
  fade: 1.2,
  /** En escritorio, el clip siguiente se empieza a cargar esta cantidad de segundos antes de su turno. */
  preloadLead: 3,
  /** Opacidad por defecto de la capa oscura. */
  shade: 0.55,
  /** Opacidad de la capa de color (multiply). */
  tintOpacity: 0.3,
} as const;
