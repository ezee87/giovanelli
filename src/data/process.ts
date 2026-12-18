/** Textos de la sección "Cómo trabajamos". */

export const PROCESS_TEXT = {
  title: 'Cómo trabajamos',
  lead: 'Comunicación constante en todas las etapas: siempre sabés en qué punto está tu web.',
} as const;

export interface ProcessStep {
  title: string;
  text: string;
}

export const PROCESS_STEPS: ProcessStep[] = [
  {
    title: 'Descubrimiento',
    text: 'Hacemos una llamada, completás un cuestionario y auditamos lo que ya tenés: tu web actual, tus redes, tu marca y tu competencia.',
  },
  {
    title: 'Estrategia y contenido',
    text: 'Definimos qué comunica cada sección, a quién le habla y qué acción buscamos. Cada texto se piensa con un objetivo.',
  },
  {
    title: 'Diseño',
    text: 'Presentamos una propuesta visual alineada a tu marca y la afinamos juntos.',
  },
  {
    title: 'Desarrollo',
    text: 'Construimos el sitio a medida, con animaciones fluidas, adaptado a cualquier pantalla y optimizado para cargar rápido. Incluye dos rondas de ajustes completas, durante todo el proceso y antes de publicar.',
  },
  {
    title: 'Configuración y medición',
    text: 'Nos encargamos de la parte técnica: SEO, GEO (para aparecer también en buscadores con IA), analíticas con GA4, mapas de calor, y la recomendación y configuración de tu dominio y hosting. Medimos y te mostramos los resultados de velocidad de carga.',
  },
  {
    title: 'Lanzamiento y soporte',
    text: 'Publicamos tu web y te entregamos un panel para editarla vos mismo, con un manual paso a paso. Incluye un mes de soporte para corregir errores, optimizar la carga y hacer ajustes menores.',
  },
];
