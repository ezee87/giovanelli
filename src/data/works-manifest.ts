/**
 * Lee public/works/manifest.json al compilar (solo del lado del servidor: usa node:fs).
 * Formato: { desktop: { slug: [{ n, src, sm, w, h }] }, mobile: { slug: [{ n, src, w, h }] } }
 * - desktop: capturas de escritorio, 1600 px (src) y 800 px (sm).
 * - mobile: capturas de celular, 540 px de ancho (proporción ~1:2,1), sin versión chica.
 * Las medidas reales (w, h) se usan para mostrar cada imagen completa con su proporción.
 * Las entradas cuyo archivo no existe en public/ se ignoran (p. ej. stefany-4, que se borró).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export type ShotKind = 'desktop' | 'mobile';

export interface Shot {
  kind: ShotKind;
  /** Número dentro de su tipo, según el manifest. */
  n: number;
  /** Imagen para el visor: 1600 px (escritorio) o 540 px (celular). */
  src: string;
  /** Imagen para la tira y las miniaturas (800 px en escritorio; en celular, la misma de 540 px). */
  sm: string;
  w: number;
  h: number;
}

interface RawShot {
  n: number;
  src: string;
  sm?: string;
  w: number;
  h: number;
}

type Manifest = Record<ShotKind, Record<string, Shot[]>>;

const PUBLIC = join(process.cwd(), 'public');
const exists = (url: string) => existsSync(join(PUBLIC, url));

let cache: Manifest | null = null;

function parse(kind: ShotKind, data: unknown): Record<string, Shot[]> {
  if (!data || typeof data !== 'object') return {};
  return Object.fromEntries(
    Object.entries(data as Record<string, RawShot[]>).map(([slug, list]) => [
      slug,
      list
        .map(({ n, src, sm, w, h }) => ({ kind, n, src, sm: sm ?? src, w, h }))
        .filter((shot) => exists(shot.src) && exists(shot.sm))
        .sort((a, b) => a.n - b.n),
    ]),
  );
}

function load(): Manifest {
  if (cache) return cache;
  try {
    const raw = JSON.parse(readFileSync(join(PUBLIC, 'works', 'manifest.json'), 'utf8')) as Record<string, unknown>;
    cache = { desktop: parse('desktop', raw['desktop']), mobile: parse('mobile', raw['mobile']) };
  } catch {
    cache = { desktop: {}, mobile: {} };
  }
  return cache;
}

/** Capturas disponibles de un trabajo, de un tipo, en orden. */
export const workShots = (slug: string, kind: ShotKind): Shot[] => load()[kind][slug] ?? [];

/**
 * Resuelve una composición como 'D1 M1 D2' a capturas reales: "Dn" es la n-ésima captura de
 * escritorio disponible y "Mn" la n-ésima de celular. Las que no existen se omiten (y se avisa al compilar).
 */
export function resolveStrip(slug: string, composition: string): Shot[] {
  const pools: Record<string, Shot[]> = { D: workShots(slug, 'desktop'), M: workShots(slug, 'mobile') };
  return composition
    .trim()
    .split(/\s+/)
    .flatMap((token) => {
      const match = /^([DM])(\d+)$/i.exec(token);
      const shot = match ? pools[match[1]!.toUpperCase()]?.[Number(match[2]) - 1] : undefined;
      if (!shot) console.warn(`[works] ${slug}: "${token}" no existe en el manifest`);
      return shot ? [shot] : [];
    });
}

/**
 * Todas las capturas de un trabajo para las miniaturas: primero las de la tira (en ese orden)
 * y después el resto, alternando escritorio y celular.
 */
export function gallery(slug: string, composition: string): Shot[] {
  const first = resolveStrip(slug, composition);
  const used = new Set(first);
  const restD = workShots(slug, 'desktop').filter((s) => !used.has(s));
  const restM = workShots(slug, 'mobile').filter((s) => !used.has(s));
  const rest: Shot[] = [];
  for (let i = 0; i < Math.max(restD.length, restM.length); i++) {
    if (restD[i]) rest.push(restD[i]!);
    if (restM[i]) rest.push(restM[i]!);
  }
  return [...first, ...rest];
}
