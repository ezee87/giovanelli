/**
 * Datos generales del sitio: metadatos, contacto, navegación y textos de cada sección.
 * Editá los textos acá; los componentes los leen de este archivo.
 */

export const SITE = {
  name: 'Giovanelli Studio',
  url: (import.meta.env.PUBLIC_SITE_URL || 'https://giovanelli.vercel.app').replace(/\/$/, ''),
  title: 'Giovanelli Studio | Diseño y desarrollo web',
  description:
    'Estudio digital que diseña y desarrolla sitios web a medida, con movimiento, para marcas y negocios profesionales.',
  lang: 'es',
  locale: 'es_AR',
  ogImage: '/brand/og-image.png',
  themeColor: '#14161A',
  tagline: 'webs con movimiento',
  founder: 'Ezequiel Miceli',
} as const;

/** Versión para Workana (PUBLIC_WORKANA_MODE=1): sin WhatsApp, email, Instagram, formulario ni presupuesto. */
export const WORKANA_MODE = import.meta.env.PUBLIC_WORKANA_MODE === '1';

const WHATSAPP_NUMBER = WORKANA_MODE ? '' : '5492284574707';
const EMAIL = WORKANA_MODE ? '' : 'miceliezequiel01@gmail.com';

export const CONTACT = {
  whatsapp: {
    label: WORKANA_MODE ? '' : '+54 9 2284 57-4707',
    number: WHATSAPP_NUMBER,
    href: WORKANA_MODE ? '' : `https://wa.me/${WHATSAPP_NUMBER}?text=Hola%20Giovanelli%20Studio%21%20Quiero%20consultar%20por%20una%20web%20para%20mi%20negocio.`,
  },
  instagram: {
    label: WORKANA_MODE ? '' : '@giovanelli_studio',
    href: WORKANA_MODE ? '' : 'https://www.instagram.com/giovanelli_studio',
  },
  email: {
    label: EMAIL,
    href: WORKANA_MODE ? '' : `mailto:${EMAIL}`,
  },
} as const;

/** Arma un link de WhatsApp con un mensaje propio. */
export const whatsappLink = (message: string): string =>
  `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;

const NAV_ALL = [
  { label: 'Trabajos', href: '#trabajos' },
  { label: 'Sobre mí', href: '#sobre-mi' },
  { label: 'Proceso', href: '#proceso' },
  { label: 'Presupuesto', href: '#presupuesto' },
  { label: 'Contacto', href: '#contacto' },
] as const;

export const NAV = WORKANA_MODE
  ? NAV_ALL.filter((item) => item.href !== '#presupuesto' && item.href !== '#contacto')
  : NAV_ALL;

export const HERO = {
  label: 'Esto es Giovanelli Studio',
  title: 'Un estudio digital que hace que las marcas se vean, se sientan y se recuerden.',
  text: 'Creamos sitios a medida que se ven distintos, cargan rápido y convierten visitas en conversaciones. Estrategia, diseño, desarrollo y medición, bajo un mismo techo.',
  cta: 'Ver trabajos',
} as const;

export const WORKS_TEXT = {
  title: 'Trabajos',
  lead: 'Una selección de sitios que diseñamos y desarrollamos.',
  button: 'Ver sitio ↗',
  close: 'Cerrar',
  /** Al final del visor en el celular: "( Siguiente proyecto → )". */
  next: 'Siguiente proyecto',
  concept: 'CONCEPT',
} as const;

export const ABOUT = {
  title: 'Sobre mí',
  paragraphs: [
    'Soy Ezequiel, fundador de Giovanelli Studio. Tengo 27 años y empecé a hacer páginas a los 13, para el servidor de un juego del que era fanático. Hice foros y sitios para esa comunidad, y desde entonces no paré.',
    'Hace más de 5 años que lo hago como profesión: la mayor parte como profesional independiente, y un tiempo dentro de una empresa de marketing digital.',
    'Para mí una web no es un folleto: es la primera conversación con tu cliente. Mi trabajo es que valga la pena tenerla.',
  ],
  /**
   * Cifras de la frase: la calificación sale de src/data/workana.ts y el plazo de la landing de
   * src/data/budget.ts (TYPES.landing.days); acá solo los años haciendo webs.
   */
  metrics: {
    years: { value: 5 },
  },
  /**
   * Las cifras como frase, una oración por línea. Las {claves} son los destacados
   * (píldoras): {rating} = "5/5", {years} = "5 años", {days} = "5 a 10 días".
   */
  phrase: [
    '{rating} en {reviews} calificaciones de Workana.',
    'Más de {years} haciendo webs.',
    'Tu landing en {days} hábiles.',
  ],
  phraseLink: 'Ver calificaciones',
  /**
   * Texto que se escribe solo en la segunda pastilla (frases del texto de arriba).
   * El espacio duro (\u00a0) mantiene "a los 13" junto: si no entra, corta después de "empecé".
   */
  typing: ['> empecé a\u00a0los\u00a013', '> no paré'],
  /** Lo mismo para lectores de pantalla. */
  typingLabel: 'Empecé a los 13. No paré.',
  photos: {
    vertical: { src: '/img/ezequiel-vertical.webp', width: 1086, height: 1448, alt: 'Ezequiel Miceli, fundador de Giovanelli Studio' },
    working: { src: '/img/ezequiel-trabajando.webp', width: 1122, height: 1402, alt: 'Ezequiel trabajando en su computadora' },
  },
} as const;

export const CONTACT_TEXT = {
  title: 'Hablemos de tu proyecto.',
  lead: 'Contanos qué necesitás y te respondemos en 48 horas hábiles.',
  fields: {
    name: 'Nombre',
    email: 'Email',
    business: 'Tu negocio (opcional)',
    message: '¿Qué necesitás?',
    /** Con el presupuesto adjunto, el comentario pasa a ser opcional. */
    messageAttached: '¿Querés agregar algo? (opcional)',
  },
  placeholders: {
    name: 'Cómo te llamás',
    email: 'nombre@ejemplo.com',
    business: 'Tu marca o empresa',
    message: 'Escribí acá tu consulta',
    messageAttached: 'Contanos tu idea o dejá tu pregunta',
  },
  /** Tarjeta "[ presupuesto adjunto ]" (llega desde "Hablemos de mi proyecto"). */
  attachment: {
    tag: 'presupuesto adjunto',
    show: 'ver detalle',
    hide: 'ocultar detalle',
    remove: 'quitar',
    maintenance: 'Mantenimiento',
    maintenanceNote: 'aparte, por mes',
  },
  errors: {
    name: 'Escribí tu nombre',
    email: 'Revisá el email',
    message: 'Contanos qué necesitás',
  },
  submit: 'Enviar',
  sending: 'Enviando…',
  /** Bloque de enviado: título en una línea y el plazo debajo ("48 horas" nunca se separa). */
  success: { title: 'Recibido.', text: 'Te escribimos en un máximo de 48 horas hábiles.' },
  /** Vuelve a mostrar el formulario vacío. */
  again: 'Enviar otra consulta',
  error: `No pudimos enviarlo. Escribinos por WhatsApp o a ${EMAIL}.`,
  /** El mismo texto de error, partido para poner los links. */
  errorParts: { before: 'No pudimos enviarlo. Escribinos por', whatsapp: 'WhatsApp', middle: 'o a', after: '.' },
  subject: 'Nuevo contacto desde Giovanelli Studio',
  fromName: 'Giovanelli Studio',
  /** Etiquetas de los datos de contacto (columna derecha). */
  channels: { whatsapp: 'whatsapp', instagram: 'instagram', email: 'email' },
} as const;

export const FOOTER = {
  tagline: 'diseño y desarrollo web',
  /** Reloj en vivo con la hora de Argentina. */
  clockLabel: 'Hora en Argentina',
  /** "Email +": abre el correo y copia la dirección. */
  copied: 'copiado',
  copiedLive: 'Email copiado al portapapeles',
  timeZone: 'America/Argentina/Buenos_Aires',
} as const;
