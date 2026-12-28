/**
 * Trabajos que aparecen en la lista.
 * - Para quitar un trabajo, borrá su objeto: la lista y el contador se ajustan solos.
 * - Para agregar uno, sumá un objeto y poné sus archivos con el mismo slug:
 *   public/videos/{slug}-full.mp4 (recorrido completo, 1440×900) y {slug}-poster.webp (16:10)
 *   public/works/{slug}-{n}.webp (1600 px) + {slug}-{n}-sm.webp (800 px)   → capturas de escritorio
 *   public/works/{slug}-m{n}.webp (540 px)                                  → capturas de celular
 *   y sus medidas en public/works/manifest.json.
 * - `strip` arma la tira de la fila cerrada: "D2" = 2.ª captura de escritorio DISPONIBLE en el
 *   manifest (no el número de archivo), "M1" = 1.ª de celular. Todas van al mismo alto.
 *   Las miniaturas de la fila abierta muestran primero esas y después el resto.
 */

import { WORKANA_MODE } from './site';

export interface Work {
  slug: string;
  name: string;
  /** Rubro, se muestra como chip. */
  category: string;
  /** Línea descriptiva (se ve al abrir la fila). */
  line: string;
  url: string;
  /** Marca el trabajo como concepto (no es un cliente real publicado). */
  concept?: boolean;
  /** Alto de la fila colapsada en px a 1440 de ancho (escala con el ancho, con límites). */
  rowH: number;
  /** Margen extra antes de la primera imagen de la tira, en vw. */
  pad: number;
  /** Composición de la tira, p. ej. 'D1 M1 D2 M2'. */
  strip: string;
}

const ALL_WORKS: Work[] = [
  {
    slug: 'panthera',
    name: 'Panthera Group',
    category: 'Consultoría comercial',
    line: 'Sitio para una consultora de sistemas comerciales para expertos y coaches.',
    url: 'https://panthera-five.vercel.app/',
    rowH: 230,
    pad: 0,
    strip: 'D1 M1 D2 M2',
  },
  {
    slug: 'ivra',
    name: 'IVRA Abogados',
    category: 'Estudio jurídico',
    line: 'Concepto de estudio jurídico con seis áreas de consulta.',
    url: 'https://ivra-abogados.vercel.app/',
    concept: true,
    rowH: 190,
    pad: 6,
    strip: 'M1 D1 D2 M3 D3',
  },
  {
    slug: 'claudia',
    name: 'Claudia Sánchez',
    category: 'Coaching ejecutivo',
    line: 'Sitio para una coach de transiciones de carrera de directivos.',
    url: 'https://claudia-sanchez.vercel.app/',
    rowH: 260,
    pad: 2,
    strip: 'D1 M1 M2',
  },
  {
    slug: 'stefany',
    name: 'Stefany',
    category: 'Arquitectura',
    line: 'Portafolio de arquitectura, interiorismo y visualización 3D.',
    url: 'https://stefany-portfolio-silk.vercel.app/',
    rowH: 200,
    pad: 10,
    strip: 'D1 M1 D2 D3 M2',
  },
  {
    slug: 'planifica',
    name: 'Planifica tus redes',
    category: 'Producto digital',
    line: 'Landing de una herramienta de planificación de contenido.',
    url: 'https://planificatusredes-steel.vercel.app/',
    rowH: 240,
    pad: 4,
    strip: 'M1 D1 D2 M2',
  },
  {
    slug: 'empodera',
    name: 'Empodera · Impulso Laboral',
    category: 'Coaching de empleo',
    line: 'Landing de un programa premium para altos ejecutivos.',
    url: 'https://f.empodera.cl/impulso-laboral?variant=B',
    rowH: 210,
    pad: 8,
    strip: 'D1 D2 D3',
  },
  {
    slug: 'gaston',
    name: 'Gastón Hendlin · Método Puente',
    category: 'Coaching profesional',
    line: 'Landing de un método de transición hacia un negocio propio.',
    url: 'https://f.gastonhendlin.com/',
    rowH: 270,
    pad: 1,
    strip: 'D1 M1 D2 M2 D3',
  },
  {
    slug: 'lucas',
    name: 'Lucas Casalins · Programa Areté',
    category: 'Salud y fitness',
    line: 'Landing de un programa de transformación física para profesionales.',
    url: 'https://www.lucascoacharete.com/?variant=B',
    rowH: 190,
    pad: 7,
    strip: 'M1 D1 M2 D2',
  },
  {
    slug: 'laura',
    name: 'Laura Sánchez',
    category: 'Coaching de liderazgo',
    line: 'Sitio para una coach de liderazgo para dueños de negocio.',
    url: 'https://laura-sanchez-beta.vercel.app/',
    rowH: 250,
    pad: 3,
    strip: 'D1 D2 M1 D3',
  },
  {
    slug: 'gabriel',
    name: 'Gabriel Miceli · Revolution',
    category: 'Trading',
    line: 'Landing de un programa de formación en trading.',
    url: 'https://gabriel-miceli.vercel.app/landing?variant=B',
    rowH: 220,
    pad: 11,
    strip: 'D1 M1 D2',
  },
];

/** En la versión para Workana no va Planifica tus redes (su landing tiene contacto y enlaces de compra). */
export const WORKS: Work[] = WORKANA_MODE ? ALL_WORKS.filter((w) => w.slug !== 'planifica') : ALL_WORKS;

export const workMedia = (slug: string) => ({
  /** Recorrido completo del sitio (visor de la fila abierta). */
  full: `/videos/${slug}-full.mp4`,
  poster: `/videos/${slug}-poster.webp`,
});

/** Tamaño de los videos completos (16:10). */
export const VIDEO_SIZE = { width: 1440, height: 900 } as const;
