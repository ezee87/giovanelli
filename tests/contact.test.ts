/**
 * Envío del formulario de contacto: qué texto llega por Web3Forms y cuándo el comentario es
 * obligatorio, con y sin el presupuesto adjunto. Correr con: npm test
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ATTACHMENT_DIVIDER, composeMessage, messageRequired } from '../src/scripts/contact-message.ts';
import { budgetAttachment, summaryText, resolveState, calculate, type Answers } from '../src/scripts/budget-calc.ts';

const DURING_OFFER = new Date('2026-12-20T12:00:00-03:00').getTime();

const FULL: Answers = { tipo: 'completo', textos: true, identidad: true, movimiento: 'avanzado', idiomas: 1, blog: true, plazo: 'urgente' };
const PARTIAL: Answers = { tipo: 'cinco', textos: true };

test('sin adjunto: llega solo el comentario, sin espacios de más', () => {
  assert.equal(composeMessage('  Quiero una web para mi estudio.  ', null), 'Quiero una web para mi estudio.');
  assert.equal(composeMessage('Hola', undefined), 'Hola');
});

test('con adjunto: primero el comentario y después el resumen completo', () => {
  const summary = 'Armé mi presupuesto en la web:\n\n• Tipo de sitio: Landing';
  assert.equal(composeMessage('Necesito la web para marzo.', summary), `Necesito la web para marzo.\n\n${ATTACHMENT_DIVIDER}\n${summary}`);
});

test('con adjunto y sin comentario: llega solo el resumen', () => {
  const summary = 'Armé mi presupuesto en la web:';
  assert.equal(composeMessage('   ', summary), `${ATTACHMENT_DIVIDER}\n${summary}`);
});

test('el comentario es obligatorio solo sin adjunto', () => {
  assert.equal(messageRequired(false), true);
  assert.equal(messageRequired(true), false);
});

test('adjunto completo: total sin "desde", plazo, 7 filas y el resumen del simulador', () => {
  const a = budgetAttachment(FULL, false, DURING_OFFER);
  assert.ok(a);
  assert.equal(a.complete, true);
  assert.equal(a.totalText, '1.140 USD');
  assert.equal(a.daysText, 'entrega en 10 a 15 días hábiles');
  assert.equal(a.rows.length, 7);
  assert.deepEqual(a.rows[0], { label: 'Tipo', value: 'Sitio completo (6+ pág.)', amount: '600' });
  assert.equal(a.maintenance, null);
  const state = resolveState(FULL);
  assert.equal(a.summary, summaryText(state, calculate(state, DURING_OFFER)));
});

test('adjunto parcial: "desde", solo lo respondido y mantenimiento aparte', () => {
  const a = budgetAttachment(PARTIAL, true, DURING_OFFER);
  assert.ok(a);
  assert.equal(a.complete, false);
  assert.equal(a.totalText, 'desde 250 USD');
  assert.deepEqual(a.rows.map((r) => r.label), ['Tipo', 'Textos']);
  assert.equal(a.maintenance, '30 USD/mes');
  assert.ok(a.summary.startsWith('Empecé a armar mi presupuesto en la web:'));
  assert.ok(a.summary.includes('• Mantenimiento mensual: Sí (+30 USD/mes)'));
});

test('sin el paso 1 el plazo dice "según el tipo de sitio"; sin respuestas no hay adjunto', () => {
  assert.equal(budgetAttachment({ textos: false }, false, DURING_OFFER)?.daysText, 'entrega según el tipo de sitio');
  assert.equal(budgetAttachment({}, false, DURING_OFFER), null);
});

test('mensaje final con el adjunto parcial', () => {
  const a = budgetAttachment(PARTIAL, false, DURING_OFFER);
  const msg = composeMessage('¿Pueden empezar en enero?', a?.summary);
  assert.ok(msg.startsWith('¿Pueden empezar en enero?\n\n[ presupuesto adjunto ]\nEmpecé a armar mi presupuesto'));
  assert.ok(msg.endsWith('Me gustaría hablar de mi proyecto.'));
});
