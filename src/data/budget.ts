/**
 * Precios y textos del simulador de presupuesto.
 * Para cambiar un precio, editá los números de TYPES o EXTRAS.
 * Para terminar o extender la oferta, cambiá OFFER_END.
 */

/** Fin de la oferta de Navidad (hora de Argentina). */
export const OFFER_END = new Date('2027-01-06T23:59:59-03:00');
export const offerActive = (now: number = Date.now()): boolean => now <= OFFER_END.getTime();
/** Días que quedan de oferta, contando el de hoy (0 si ya terminó). */
export const offerDaysLeft = (now: number = Date.now()): number => Math.max(0, Math.ceil((OFFER_END.getTime() - now) / 86_400_000));

export const TYPES = {
  landing: { label: 'Landing', price: 100, regular: 150, days: [5, 10], rush: [4, 5] },
  cinco: { label: 'Hasta 5 páginas', price: 200, regular: 300, days: [10, 15], rush: [5, 8] },
  completo: { label: 'Sitio completo (6+ pág.)', price: 600, regular: 700, days: [20, 30], rush: [10, 15] },
} as const;

export type SiteType = keyof typeof TYPES;

export const EXTRAS = {
  /** "Necesito que los escriban" */
  textos: 50,
  /** "Necesito renovarla" */
  identidad: 100,
  movimientoAvanzado: 50,
  blog: 50,
  idiomaPrimero: 100,
  idiomaSiguiente: 50,
} as const;

/** +20 % del total por plazo urgente. */
export const RUSH_RATE = 0.2;
/** USD por mes, se muestra aparte y nunca suma al total. */
export const MAINTENANCE = 30;
export const MAX_LANGUAGES = 5;

/* ------------------------------------------------------------------ */
/* Textos                                                              */
/* ------------------------------------------------------------------ */

export const BUDGET_TEXT = {
  title: 'Presupuesto',
  lead: 'Armá tu proyecto y mirá cuánto cuesta, en un minuto.',
  offer: 'Oferta de Navidad: precios reducidos hasta el 6 de enero.',
  offerTag: 'oferta de Navidad',
  offerText: 'precios reducidos hasta el 6 de enero',
  ticketTitle: 'Tu presupuesto estimado',
  maintenanceCheck: 'Sumar mantenimiento mensual (+30 USD por mes)',
  disclaimer: 'Valor orientativo, sin impuestos. Lo confirmamos en una llamada.',
  sendButton: 'Enviarnos este presupuesto',
  talkButton: 'Hablemos de mi proyecto',
  deadlinesNote: 'Los plazos cuentan desde que recibimos tus textos y materiales.',
} as const;

export const STEP_TYPE = {
  legend: '¿Qué tipo de sitio necesitás?',
  options: {
    landing: {
      title: 'Landing',
      text: 'Una sola página, larga, que presenta tu servicio o producto y lleva a quien la ve a una acción: escribirte, reservar o comprar. Ideal para un lanzamiento o una oferta concreta.',
    },
    cinco: {
      title: 'Hasta 5 páginas',
      text: 'Una web con varias páginas, por ejemplo Inicio, Servicios, Sobre mí, Trabajos y Contacto. Ideal para presentar un negocio completo.',
    },
    completo: {
      title: 'Sitio completo, 6 páginas o más',
      text: 'Una web grande, con varios servicios, secciones por tema y mucho para mostrar.',
    },
  } satisfies Record<SiteType, { title: string; text: string }>,
} as const;

export const STEP_TEXTOS = {
  legend: 'Textos',
  own: { title: 'Ya tengo mis textos.', short: 'Ya tengo los míos', text: 'Vos escribís lo que dice la web y nosotros lo acomodamos y lo diseñamos.' },
  extra: {
    title: 'Necesito que los escriban',
    short: 'Necesito que los escriban',
    text: 'Redactamos todos los textos: títulos, descripciones y botones, pensados para que quien entre entienda qué ofrecés y te contacte. Vos nos contás sobre tu negocio.',
  },
} as const;

export const STEP_IDENTIDAD = {
  legend: 'Identidad visual',
  own: { title: 'Ya tengo mi imagen.', short: 'Ya tengo mi imagen', text: 'Usamos tu logo, colores, tipografías y fotos tal como están.' },
  extra: {
    title: 'Necesito renovarla',
    short: 'Necesito renovarla',
    text: 'Creamos o mejoramos la imagen de tu marca: paleta de colores, tipografías, logotipo y selección de imágenes.',
  },
} as const;

export const STEP_MOVIMIENTO = {
  legend: 'Movimiento',
  sutil: {
    title: 'Sutil (incluido).',
    short: 'Sutil',
    text: 'Los elementos aparecen suavemente al bajar y los botones reaccionan. Da un acabado profesional sin recargar.',
  },
  avanzado: {
    title: 'Avanzado',
    short: 'Avanzado',
    text: 'Animaciones elaboradas: secciones que se transforman mientras se baja, efectos interactivos y transiciones. Hace que tu web se destaque y se recuerde.',
  },
} as const;

export const STEP_IDIOMAS = {
  legend: 'Idiomas adicionales',
  text: 'Tu web viene en un idioma. Si necesitás más (por ejemplo español e inglés), elegí cuántos suma: el primero cuesta 100 USD y cada uno siguiente, 50 USD. Incluye un selector para que el visitante cambie de idioma.',
  remove: 'Quitar un idioma',
  add: 'Agregar un idioma',
} as const;

export const STEP_EXTRAS = {
  legend: 'Extras',
  blog: {
    title: 'Blog',
    text: 'Una sección donde publicar artículos o novedades, para que tu web siempre tenga contenido nuevo y aparezca más en Google.',
  },
} as const;

export const STEP_PLAZO = {
  legend: 'Plazo',
  normal: { title: 'Normal (incluido).', short: 'Normal', text: 'Los tiempos del paso 1.' },
  urgente: {
    title: 'Urgente',
    short: 'Urgente',
    text: 'Entregamos en la mitad del tiempo. Landing: 4 a 5 días hábiles. Hasta 5 páginas: 5 a 8 días hábiles. Sitio completo: 10 a 15 días hábiles.',
  },
} as const;

export const ALWAYS_INCLUDED = {
  title: 'Siempre incluido',
  items: [
    'SEO y analíticas avanzadas: palabras clave, GA4 y mapas de calor',
    'Formulario de contacto con aviso por email y conexión con WhatsApp',
    'Panel para editar tu web (textos, títulos, imágenes y SEO básico) y manual paso a paso',
    'Optimización de carga y adaptación a celular',
    'Recomendación y configuración de dominio y hosting (el costo lo cubrís vos, a tu nombre)',
    'Dos rondas de ajustes completas y un mes de soporte',
  ],
} as const;

export const MAINTENANCE_DETAIL = {
  title: '30 USD por mes',
  items: [
    'Actualizaciones y copias de seguridad',
    'Corrección de errores',
    'Control de que tu web esté en línea y cargue rápido',
    'Hasta 3 horas por mes de cambios de contenido',
    'Resumen mensual de visitas y velocidad',
    'Soporte por WhatsApp o email, con respuesta en 48 horas hábiles',
  ],
  note: 'No incluye páginas nuevas, rediseños ni funciones nuevas, que se cotizan aparte.',
  excludes: 'Páginas nuevas, rediseños ni funciones nuevas: se cotizan aparte.',
  apart: 'No se suma al total del sitio: se paga aparte, por mes.',
} as const;

/** Paso a paso: nombre corto de cada paso (barra de progreso) y la ayuda que se ve abajo. */
export const WIZARD = {
  names: { tipo: 'tipo', textos: 'textos', identidad: 'identidad', movimiento: 'movimiento', idiomas: 'idiomas', extras: 'extras', plazo: 'plazo' },
  back: '← Atrás',
  next: 'Siguiente →',
  emptyTicket: 'tus respuestas aparecen acá',
  doneTag: 'listo',
  doneTitle: 'Ya tenés tu presupuesto.',
  nextTitle: 'qué pasa ahora',
  nextSteps: [
    'Lo mandás por WhatsApp.',
    'Lo confirmamos en una llamada.',
    'Empezamos cuando recibimos tus textos y materiales.',
  ],
  edit: 'Editar respuestas',
} as const;

/**
 * Filas del ticket: siempre las 7 (una por paso), así el alto no cambia y se ve todo lo elegido.
 * `values`: la palabra corta que se muestra según la opción elegida.
 */
export const TICKET_ROWS = {
  tipo: { label: 'Tipo', step: 1 },
  textos: { label: 'Textos', step: 2, values: { own: 'tuyos', extra: 'los escribimos' } },
  identidad: { label: 'Identidad', step: 3, values: { own: 'la tuya', extra: 'renovada' } },
  movimiento: { label: 'Movimiento', step: 4, values: { sutil: 'sutil', avanzado: 'avanzado' } },
  idiomas: { label: 'Idiomas', step: 5 },
  blog: { label: 'Blog', step: 6, values: { no: 'no', si: 'sí' } },
  plazo: { label: 'Plazo', step: 7, values: { normal: 'normal', urgente: 'urgente' } },
} as const;

export type TicketRowId = keyof typeof TICKET_ROWS;

/** Texto del importe cuando una fila no suma nada. */
export const INCLUDED = 'incluido';
