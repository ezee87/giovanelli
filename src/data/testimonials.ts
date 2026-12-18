/**
 * Testimonios (sección entre "Sobre mí" y "Cómo trabajamos").
 * - Los comentarios van TEXTUALES, tal como los escribió cada cliente (sin corregir ni traducir).
 * - El orden es el de la fila: el primero va en la tarjeta hueso (la alta) y el segundo en la
 *   tinta, como las dos pastillas del logo de Sobre mí.
 * - Para sumar uno, agregá un objeto al array. Con 3 o más, la sección pasa sola de dos
 *   tarjetas fijas a una tira que se arrastra (sin barra visible).
 */
export interface Testimonial {
  quote: string;
  name: string;
  /** De dónde viene (se muestra debajo del nombre). */
  source: string;
  /** Estrellas (de 5). */
  rating: number;
}

export const TESTIMONIALS_TEXT = {
  title: 'Lo que dicen mis clientes',
  /** Texto del enlace al perfil; {n} = cantidad de calificaciones. */
  link: 'Ver las {n} calificaciones en Workana ↗',
} as const;

export const TESTIMONIALS: Testimonial[] = [
  {
    quote:
      'Muy buen profesional. La comunicación ha sido fluida desde el principio y el trabajo lo ha hecho rápido y sin complicaciones. Todo muy ordenado y con buena actitud. Da gusto trabajar con alguien así, totalmente recomendable',
    name: 'Noe Á.',
    source: 'Cliente en Workana',
    rating: 5,
  },
  {
    quote:
      'Un trabajador excelente Ezequiel, trabajo completo en poco tiempo, modificó unos aspectos que consideró que aportarían más calidad al proyecto.',
    name: 'Jose Luis',
    source: 'Cliente en Workana',
    rating: 5,
  },
];
