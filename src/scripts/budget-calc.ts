/**
 * Simulador de presupuesto: estado + cálculo, sin DOM (se testea con `npm test`).
 * Los precios y textos viven en src/data/budget.ts; acá solo está la lógica (brief 9.2 y 9.4).
 */
import {
  EXTRAS,
  INCLUDED,
  MAINTENANCE,
  MAX_LANGUAGES,
  RUSH_RATE,
  STEP_IDENTIDAD,
  STEP_MOVIMIENTO,
  STEP_PLAZO,
  STEP_TEXTOS,
  TICKET_ROWS,
  TYPES,
  offerActive,
  type SiteType,
  type TicketRowId,
} from '../data/budget.ts';

export type Motion = 'sutil' | 'avanzado';
export type Deadline = 'normal' | 'urgente';

export interface BudgetState {
  tipo: SiteType;
  /** true = "Necesito que los escriban" */
  textos: boolean;
  /** true = "Necesito renovarla" */
  identidad: boolean;
  movimiento: Motion;
  /** Idiomas adicionales (0 a MAX_LANGUAGES). */
  idiomas: number;
  blog: boolean;
  plazo: Deadline;
  mantenimiento: boolean;
}

/** Defecto al cargar: Landing, todo propio, sutil, sin idiomas ni blog, normal → 100 USD. */
export const DEFAULT_STATE: Readonly<BudgetState> = {
  tipo: 'landing',
  textos: false,
  identidad: false,
  movimiento: 'sutil',
  idiomas: 0,
  blog: false,
  plazo: 'normal',
  mantenimiento: false,
};

export type LineId = 'tipo' | 'textos' | 'identidad' | 'movimiento' | 'idiomas' | 'blog' | 'urgente';

export interface BudgetLine {
  id: LineId;
  label: string;
  amount: number;
}

export interface BudgetResult {
  offer: boolean;
  base: number;
  /** Suma de todo lo que no es el tipo de sitio (idiomas incluidos). */
  extras: number;
  subtotal: number;
  /** Recargo por urgencia (0 si el plazo es normal). */
  rush: number;
  total: number;
  /** Total con precios sin oferta (se muestra tachado solo si `offer`). */
  regularTotal: number;
  /** Lo que se ahorra con la oferta (0 sin oferta). */
  savings: number;
  /** Días hábiles [desde, hasta]. */
  days: readonly [number, number];
  /** USD por mes si se marcó; nunca suma al total. */
  maintenance: number;
  lines: BudgetLine[];
}

export const clampLanguages = (n: number): number => Math.min(MAX_LANGUAGES, Math.max(0, Math.round(n)));

/** El primer idioma adicional cuesta 100; cada uno siguiente, 50. */
export const languagesCost = (n: number): number => {
  const count = clampLanguages(n);
  return count === 0 ? 0 : EXTRAS.idiomaPrimero + EXTRAS.idiomaSiguiente * (count - 1);
};

export function calculate(state: BudgetState, now: number = Date.now()): BudgetResult {
  const type = TYPES[state.tipo];
  const offer = offerActive(now);
  const base = offer ? type.price : type.regular;
  const idiomas = languagesCost(state.idiomas);
  const urgent = state.plazo === 'urgente';

  const extras =
    (state.textos ? EXTRAS.textos : 0) +
    (state.identidad ? EXTRAS.identidad : 0) +
    (state.movimiento === 'avanzado' ? EXTRAS.movimientoAvanzado : 0) +
    (state.blog ? EXTRAS.blog : 0) +
    idiomas;

  const subtotal = base + extras;
  const rush = urgent ? Math.round(subtotal * RUSH_RATE) : 0;
  const total = subtotal + rush;
  const regularSubtotal = type.regular + extras;
  const regularTotal = regularSubtotal + (urgent ? Math.round(regularSubtotal * RUSH_RATE) : 0);

  const lines: BudgetLine[] = [{ id: 'tipo', label: type.label, amount: base }];
  if (state.textos) lines.push({ id: 'textos', label: 'Textos', amount: EXTRAS.textos });
  if (state.identidad) lines.push({ id: 'identidad', label: 'Identidad visual', amount: EXTRAS.identidad });
  if (state.movimiento === 'avanzado') lines.push({ id: 'movimiento', label: 'Movimiento avanzado', amount: EXTRAS.movimientoAvanzado });
  if (idiomas) lines.push({ id: 'idiomas', label: languagesLabel(state.idiomas), amount: idiomas });
  if (state.blog) lines.push({ id: 'blog', label: 'Blog', amount: EXTRAS.blog });
  if (rush) lines.push({ id: 'urgente', label: `Urgente (+${Math.round(RUSH_RATE * 100)} %)`, amount: rush });

  return {
    offer,
    base,
    extras,
    subtotal,
    rush,
    total,
    regularTotal,
    savings: offer ? regularTotal - total : 0,
    days: urgent ? type.rush : type.days,
    maintenance: state.mantenimiento ? MAINTENANCE : 0,
    lines,
  };
}

export interface TicketRow {
  id: TicketRowId;
  label: string;
  /** Lo elegido, en una palabra o dos. */
  value: string;
  /** USD que suma (0 = incluido). */
  amount: number;
}

/** Las 7 filas fijas del ticket, una por paso. */
export function ticketRows(state: BudgetState, result: BudgetResult = calculate(state)): TicketRow[] {
  const R = TICKET_ROWS;
  const idiomas = clampLanguages(state.idiomas);
  return [
    { id: 'tipo', label: R.tipo.label, value: TYPES[state.tipo].label, amount: result.base },
    { id: 'textos', label: R.textos.label, value: R.textos.values[state.textos ? 'extra' : 'own'], amount: state.textos ? EXTRAS.textos : 0 },
    { id: 'identidad', label: R.identidad.label, value: R.identidad.values[state.identidad ? 'extra' : 'own'], amount: state.identidad ? EXTRAS.identidad : 0 },
    { id: 'movimiento', label: R.movimiento.label, value: R.movimiento.values[state.movimiento], amount: state.movimiento === 'avanzado' ? EXTRAS.movimientoAvanzado : 0 },
    { id: 'idiomas', label: R.idiomas.label, value: String(idiomas), amount: languagesCost(idiomas) },
    { id: 'blog', label: R.blog.label, value: R.blog.values[state.blog ? 'si' : 'no'], amount: state.blog ? EXTRAS.blog : 0 },
    { id: 'plazo', label: R.plazo.label, value: R.plazo.values[state.plazo], amount: result.rush },
  ];
}

/** Lo que sumaría el plazo urgente con lo elegido hasta ahora (para mostrarlo en la opción). */
export const rushPreview = (state: BudgetState, now: number = Date.now()): number =>
  Math.round(calculate({ ...state, plazo: 'normal' }, now).subtotal * RUSH_RATE);

export const languagesLabel = (n: number): string => {
  const count = clampLanguages(n);
  return `${count} ${count === 1 ? 'idioma' : 'idiomas'}`;
};

export const daysLabel = ([from, to]: readonly [number, number]): string => `${from} a ${to} días hábiles`;

/** 1140 → "1.140" (separador de miles rioplatense). */
export const formatUSD = (value: number): string => value.toLocaleString('es-AR', { maximumFractionDigits: 0 });

/**
 * Resumen sin saludo (para el formulario de contacto).
 * Con `answered`, solo lista los pasos respondidos (presupuesto a medio armar).
 */
export function summaryText(
  state: BudgetState,
  result: BudgetResult = calculate(state),
  answered: readonly StepId[] = STEP_IDS,
): string {
  const has = (id: StepId) => answered.includes(id);
  const complete = STEP_IDS.every(has);
  const items: [StepId, string][] = [
    ['tipo', `• Tipo de sitio: ${TYPES[state.tipo].label}`],
    ['textos', `• Textos: ${state.textos ? STEP_TEXTOS.extra.short : STEP_TEXTOS.own.short}`],
    ['identidad', `• Identidad visual: ${state.identidad ? STEP_IDENTIDAD.extra.short : STEP_IDENTIDAD.own.short}`],
    ['movimiento', `• Movimiento: ${state.movimiento === 'avanzado' ? STEP_MOVIMIENTO.avanzado.short : STEP_MOVIMIENTO.sutil.short}`],
    ['idiomas', `• Idiomas adicionales: ${clampLanguages(state.idiomas)}`],
    ['extras', `• Blog: ${state.blog ? 'Sí' : 'No'}`],
    ['plazo', `• Plazo: ${state.plazo === 'urgente' ? STEP_PLAZO.urgente.short : STEP_PLAZO.normal.short} (${daysLabel(result.days)})`],
  ];
  return [
    complete ? 'Armé mi presupuesto en la web:' : 'Empecé a armar mi presupuesto en la web:',
    '',
    ...items.filter(([id]) => has(id)).map(([, line]) => line),
    `• Mantenimiento mensual: ${state.mantenimiento ? `Sí (+${MAINTENANCE} USD/mes)` : 'No'}`,
    '',
    complete ? `Total estimado: ${formatUSD(result.total)} USD (sin impuestos).` : `Total estimado hasta ahora: desde ${formatUSD(result.total)} USD (sin impuestos).`,
    'Me gustaría hablar de mi proyecto.',
  ].join('\n');
}

/** Mensaje de WhatsApp de "Enviarnos este presupuesto" (brief 9.4). */
export function whatsappText(state: BudgetState, result: BudgetResult = calculate(state)): string {
  return `Hola Giovanelli Studio! ${summaryText(state, result)}`;
}

/* ------------------------------------------------------------------ */
/* Paso a paso: nada viene elegido                                     */
/* ------------------------------------------------------------------ */

/** Los 7 pasos, en orden. "extras" es el paso del blog. */
export const STEP_IDS = ['tipo', 'textos', 'identidad', 'movimiento', 'idiomas', 'extras', 'plazo'] as const;
export type StepId = (typeof STEP_IDS)[number];

/** Respuestas del visitante: un paso sin respuesta no tiene valor. */
export interface Answers {
  tipo?: SiteType;
  textos?: boolean;
  identidad?: boolean;
  movimiento?: Motion;
  idiomas?: number;
  blog?: boolean;
  plazo?: Deadline;
}

/** Estado inicial: nada elegido. */
export const EMPTY_ANSWERS: Readonly<Answers> = {};

const STEP_KEY: Record<StepId, keyof Answers> = {
  tipo: 'tipo',
  textos: 'textos',
  identidad: 'identidad',
  movimiento: 'movimiento',
  idiomas: 'idiomas',
  extras: 'blog',
  plazo: 'plazo',
};

export const isAnswered = (answers: Answers, step: StepId): boolean => answers[STEP_KEY[step]] !== undefined;
export const answeredSteps = (answers: Answers): StepId[] => STEP_IDS.filter((id) => isAnswered(answers, id));
export const missingSteps = (answers: Answers): number => STEP_IDS.length - answeredSteps(answers).length;
export const isComplete = (answers: Answers): boolean => missingSteps(answers) === 0;
/** Primer paso sin responder (el último desbloqueado), o null si están todos. */
export const firstOpenStep = (answers: Answers): StepId | null => STEP_IDS.find((id) => !isAnswered(answers, id)) ?? null;

/** Completa lo que falta con la opción más barata: así el total es el mínimo posible ("desde"). */
export const resolveState = (answers: Answers, mantenimiento = false): BudgetState => ({
  tipo: answers.tipo ?? DEFAULT_STATE.tipo,
  textos: answers.textos ?? DEFAULT_STATE.textos,
  identidad: answers.identidad ?? DEFAULT_STATE.identidad,
  movimiento: answers.movimiento ?? DEFAULT_STATE.movimiento,
  idiomas: clampLanguages(answers.idiomas ?? DEFAULT_STATE.idiomas),
  blog: answers.blog ?? DEFAULT_STATE.blog,
  plazo: answers.plazo ?? DEFAULT_STATE.plazo,
  mantenimiento,
});

/** Precio más bajo posible ("desde 100 USD" antes de responder). */
export const startingTotal = (now: number = Date.now()): number => calculate(DEFAULT_STATE, now).total;

const ROW_STEP: Record<TicketRowId, StepId> = {
  tipo: 'tipo',
  textos: 'textos',
  identidad: 'identidad',
  movimiento: 'movimiento',
  idiomas: 'idiomas',
  blog: 'extras',
  plazo: 'plazo',
};

/** Filas del ticket solo de los pasos respondidos. */
export function answeredRows(answers: Answers, result: BudgetResult = calculate(resolveState(answers))): TicketRow[] {
  return ticketRows(resolveState(answers), result).filter((row) => isAnswered(answers, ROW_STEP[row.id]));
}

/* ------------------------------------------------------------------ */
/* Presupuesto adjunto al formulario de contacto                       */
/* ------------------------------------------------------------------ */

/** Lo que muestra la tarjeta "[ presupuesto adjunto ]" de Contacto y lo que se envía. */
export interface BudgetAttachment {
  complete: boolean;
  /** "desde 250 USD" mientras falten pasos; "1.140 USD" completo. */
  totalText: string;
  /** "entrega en 10 a 15 días hábiles" (o "según el tipo de sitio" sin el paso 1). */
  daysText: string;
  /** Las filas respondidas, como en el ticket. */
  rows: { label: string; value: string; amount: string }[];
  /** "30 USD/mes" si sumó mantenimiento. */
  maintenance: string | null;
  /** Resumen completo para el email (el mismo texto que el de WhatsApp, sin el saludo). */
  summary: string;
}

/** Arma el adjunto con lo respondido hasta ahora; null si no respondió nada. */
export function budgetAttachment(answers: Answers, mantenimiento = false, now: number = Date.now()): BudgetAttachment | null {
  const answered = answeredSteps(answers);
  if (!answered.length) return null;
  const state = resolveState(answers, mantenimiento);
  const result = calculate(state, now);
  const complete = answered.length === STEP_IDS.length;
  return {
    complete,
    totalText: `${complete ? '' : 'desde '}${formatUSD(result.total)} USD`,
    daysText: answers.tipo ? `entrega en ${daysLabel(result.days)}` : 'entrega según el tipo de sitio',
    rows: answeredRows(answers, result).map((row) => ({
      label: row.label,
      value: row.value,
      amount: row.amount ? formatUSD(row.amount) : INCLUDED,
    })),
    maintenance: mantenimiento ? `${MAINTENANCE} USD/mes` : null,
    summary: summaryText(state, result, answered),
  };
}
