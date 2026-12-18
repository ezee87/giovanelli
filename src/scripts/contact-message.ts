/**
 * Mensaje que llega por Web3Forms: primero lo que escribió la persona y, si dejó el
 * presupuesto adjunto, después el resumen completo. Sin DOM (se testea con `npm test`).
 */

/** Separador entre el comentario y el resumen del presupuesto. */
export const ATTACHMENT_DIVIDER = '[ presupuesto adjunto ]';

export function composeMessage(comment: string, summary: string | null | undefined): string {
  const text = comment.trim();
  const budget = summary?.trim();
  if (!budget) return text;
  return text ? `${text}\n\n${ATTACHMENT_DIVIDER}\n${budget}` : `${ATTACHMENT_DIVIDER}\n${budget}`;
}

/** Sin adjunto el comentario es obligatorio; con adjunto es opcional. */
export const messageRequired = (attached: boolean): boolean => !attached;
