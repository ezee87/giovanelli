/**
 * Casos de prueba del simulador (brief 9.3). Correr con: npm test
 * Usa el corredor de tests de Node (sin dependencias); Node ≥ 22.18 entiende TypeScript solo.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_STATE,
  EMPTY_ANSWERS,
  answeredRows,
  firstOpenStep,
  isComplete,
  missingSteps,
  resolveState,
  startingTotal,
  type Answers,
  calculate,
  clampLanguages,
  languagesCost,
  rushPreview,
  summaryText,
  ticketRows,
  whatsappText,
  type BudgetState,
} from '../src/scripts/budget-calc.ts';
import { offerDaysLeft } from '../src/data/budget.ts';

const DURING_OFFER = new Date('2026-12-20T12:00:00-03:00').getTime();
const AFTER_OFFER = new Date('2027-01-07T00:00:01-03:00').getTime();

const ALL_EXTRAS: Partial<BudgetState> = { textos: true, identidad: true, movimiento: 'avanzado', idiomas: 1, blog: true };
const state = (over: Partial<BudgetState> = {}): BudgetState => ({ ...DEFAULT_STATE, ...over });
/** Los 7 casos se arman como los respondería el visitante: los 7 pasos contestados. */
const NONE: Required<Answers> = { tipo: 'landing', textos: false, identidad: false, movimiento: 'sutil', idiomas: 0, blog: false, plazo: 'normal' };
const ALL: Answers = { textos: true, identidad: true, movimiento: 'avanzado', idiomas: 1, blog: true };
const total = (over: Answers, now = DURING_OFFER) => {
  const answers = { ...NONE, ...over };
  assert.ok(isComplete(answers));
  return calculate(resolveState(answers), now).total;
};

test('estado inicial: nada elegido, faltan 7 pasos, "desde 100 USD" y el ticket vacío', () => {
  assert.equal(isComplete(EMPTY_ANSWERS), false);
  assert.equal(missingSteps(EMPTY_ANSWERS), 7);
  assert.equal(firstOpenStep(EMPTY_ANSWERS), 'tipo');
  assert.equal(startingTotal(DURING_OFFER), 100);
  assert.equal(startingTotal(AFTER_OFFER), 150);
  assert.deepEqual(answeredRows(EMPTY_ANSWERS, calculate(resolveState(EMPTY_ANSWERS), DURING_OFFER)), []);
});

test('a medio responder: solo las filas respondidas, total mínimo con lo que falta', () => {
  const a: Answers = { tipo: 'cinco', textos: true };
  const r = calculate(resolveState(a), DURING_OFFER);
  assert.equal(missingSteps(a), 5);
  assert.equal(firstOpenStep(a), 'identidad');
  assert.equal(r.total, 250);
  assert.deepEqual(answeredRows(a, r).map((row) => row.id), ['tipo', 'textos']);
  // idiomas en 0 y sin blog también cuentan como respuesta
  assert.deepEqual(answeredRows({ idiomas: 0, blog: false }, r).map((row) => row.id), ['idiomas', 'blog']);
});

test('Landing sin extras → 100', () => {
  assert.equal(total({}), 100);
});

test('Landing con todo (textos, identidad, avanzado, 1 idioma, blog) → 450', () => {
  assert.equal(total({ ...ALL }), 450);
});

test('5 páginas con todo + 1 idioma → 550', () => {
  assert.equal(total({ ...ALL, tipo: 'cinco' }), 550);
});

test('Sitio completo con todo + 1 idioma → 950', () => {
  assert.equal(total({ ...ALL, tipo: 'completo' }), 950);
});

test('Caso 1 con plazo urgente → 540', () => {
  assert.equal(total({ ...ALL, plazo: 'urgente' }), 540);
});

test('Landing + 3 idiomas (sin otros extras) → 300', () => {
  assert.equal(total({ idiomas: 3 }), 300);
});

test('Sitio completo con todo + 1 idioma, urgente → 1140', () => {
  assert.equal(total({ ...ALL, tipo: 'completo', plazo: 'urgente' }), 1140);
});

test('ahorro con la oferta y días que quedan', () => {
  const r = calculate(resolveState({ ...NONE, ...ALL, tipo: 'completo', plazo: 'urgente' }), DURING_OFFER);
  assert.equal(r.savings, 120);
  assert.equal(calculate(state({}), AFTER_OFFER).savings, 0);
  assert.equal(offerDaysLeft(new Date('2026-12-17T12:00:00-03:00').getTime()), 21);
  assert.equal(offerDaysLeft(new Date('2027-01-06T20:00:00-03:00').getTime()), 1);
  assert.equal(offerDaysLeft(AFTER_OFFER), 0);
});

test('resumen a medio armar: solo lo respondido y "desde"', () => {
  const a: Answers = { tipo: 'cinco', textos: true };
  const s = resolveState(a);
  const text = summaryText(s, calculate(s, DURING_OFFER), ['tipo', 'textos']);
  assert.equal(
    text,
    [
      'Empecé a armar mi presupuesto en la web:',
      '',
      '• Tipo de sitio: Hasta 5 páginas',
      '• Textos: Necesito que los escriban',
      '• Mantenimiento mensual: No',
      '',
      'Total estimado hasta ahora: desde 250 USD (sin impuestos).',
      'Me gustaría hablar de mi proyecto.',
    ].join('\n'),
  );
});

test('mantenimiento: el total no cambia y se informa +30 USD/mes aparte', () => {
  const without = calculate(state({ ...ALL_EXTRAS }), DURING_OFFER);
  const withIt = calculate(state({ ...ALL_EXTRAS, mantenimiento: true }), DURING_OFFER);
  assert.equal(withIt.total, without.total);
  assert.equal(withIt.maintenance, 30);
  assert.equal(without.maintenance, 0);
  assert.match(whatsappText(state({ mantenimiento: true }), calculate(state({ mantenimiento: true }), DURING_OFFER)), /Mantenimiento mensual: Sí \(\+30 USD\/mes\)/);
});

test('idiomas: 100 el primero, 50 cada uno siguiente; entre 0 y 5', () => {
  assert.deepEqual([0, 1, 2, 3, 5].map(languagesCost), [0, 100, 150, 200, 300]);
  assert.equal(clampLanguages(-2), 0);
  assert.equal(clampLanguages(9), 5);
});

test('plazos: normal y urgente según el tipo', () => {
  assert.deepEqual(calculate(state({ tipo: 'cinco' }), DURING_OFFER).days, [10, 15]);
  assert.deepEqual(calculate(state({ tipo: 'cinco', plazo: 'urgente' }), DURING_OFFER).days, [5, 8]);
});

test('total sin oferta (tachado): precio regular + extras, ×1,2 si es urgente', () => {
  assert.equal(calculate(state({ ...ALL_EXTRAS }), DURING_OFFER).regularTotal, 500);
  assert.equal(calculate(state({ ...ALL_EXTRAS, tipo: 'completo', plazo: 'urgente' }), DURING_OFFER).regularTotal, 1260);
});

test('oferta vencida: usa el precio regular', () => {
  const r = calculate(state({}), AFTER_OFFER);
  assert.equal(r.offer, false);
  assert.equal(r.total, 150);
});

test('líneas del ticket', () => {
  const r = calculate(state({ ...ALL_EXTRAS, idiomas: 2, plazo: 'urgente' }), DURING_OFFER);
  assert.deepEqual(
    r.lines.map((l) => `${l.label} ${l.amount}`),
    ['Landing 100', 'Textos 50', 'Identidad visual 100', 'Movimiento avanzado 50', '2 idiomas 150', 'Blog 50', 'Urgente (+20 %) 100'],
  );
});

test('mensaje de WhatsApp (brief 9.4)', () => {
  const s = state({ ...ALL_EXTRAS, tipo: 'completo', plazo: 'urgente' });
  assert.equal(
    whatsappText(s, calculate(s, DURING_OFFER)),
    [
      'Hola Giovanelli Studio! Armé mi presupuesto en la web:',
      '',
      '• Tipo de sitio: Sitio completo (6+ pág.)',
      '• Textos: Necesito que los escriban',
      '• Identidad visual: Necesito renovarla',
      '• Movimiento: Avanzado',
      '• Idiomas adicionales: 1',
      '• Blog: Sí',
      '• Plazo: Urgente (10 a 15 días hábiles)',
      '• Mantenimiento mensual: No',
      '',
      'Total estimado: 1.140 USD (sin impuestos).',
      'Me gustaría hablar de mi proyecto.',
    ].join('\n'),
  );
  assert.ok(!summaryText(s, calculate(s, DURING_OFFER)).startsWith('Hola'), 'el resumen para el formulario va sin saludo');
});

test('ticket: siempre 7 filas y suman el total', () => {
  for (const over of [{}, { ...ALL_EXTRAS }, { ...ALL_EXTRAS, tipo: 'completo' as const, plazo: 'urgente' as const }, { idiomas: 3 }]) {
    const s = state(over);
    const r = calculate(s, DURING_OFFER);
    const rows = ticketRows(s, r);
    assert.equal(rows.length, 7);
    assert.equal(rows.reduce((sum, row) => sum + row.amount, 0), r.total);
  }
  const rows = ticketRows(state({ ...ALL_EXTRAS, idiomas: 2, plazo: 'urgente' }), calculate(state({ ...ALL_EXTRAS, idiomas: 2, plazo: 'urgente' }), DURING_OFFER));
  assert.deepEqual(
    rows.map((r) => `${r.label}|${r.value}|${r.amount}`),
    ['Tipo|Landing|100', 'Textos|los escribimos|50', 'Identidad|renovada|100', 'Movimiento|avanzado|50', 'Idiomas|2|150', 'Blog|sí|50', 'Plazo|urgente|100'],
  );
});

test('vista previa del urgente: 20 % de lo elegido', () => {
  assert.equal(rushPreview(state({ ...ALL_EXTRAS }), DURING_OFFER), 90);
  assert.equal(rushPreview(state({ ...ALL_EXTRAS, plazo: 'urgente' }), DURING_OFFER), 90);
});
