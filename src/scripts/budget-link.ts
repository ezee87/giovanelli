/**
 * Puente entre el presupuesto y el formulario de contacto.
 * - "Hablemos de mi proyecto" emite ATTACH_EVENT con el adjunto (BudgetAttachment).
 * - Cada cambio del simulador emite UPDATE_EVENT (con el adjunto o null si no hay respuestas).
 * - El formulario guarda el adjunto en sessionStorage (ATTACH_KEY) mientras esté adjunto,
 *   así sobrevive a una recarga; "( quitar )" o un envío exitoso lo borran.
 */
export type { BudgetAttachment } from './budget-calc';

export const ATTACH_KEY = 'giovanelli:budget-attachment';
export const ATTACH_EVENT = 'budget:attach';
export const UPDATE_EVENT = 'budget:update';
