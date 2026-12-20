// Pruebas de los pagos recurrentes automáticos: node pruebas/recurrentes.test.js
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const R = require('../js/recurrentes.js');

const base = { concepto: 'Arriendo', monto: 1800000, avisos: '3,1,0', categoria: 'Hogar', recurrente: true, pagado: false };
const pago = (o) => Object.assign({}, base, o);
const fechas = (l) => l.map((x) => x.fecha).join(',');

// 1. Arriendo de diciembre sin pagar: el 10 dic ya se crea el del 5 de enero (un mes adelante).
let r = R.faltantes([pago({ id: 'a', fecha: '2026-12-05', dia: 5 })], '2026-12-10');
assert.strictEqual(fechas(r), '2027-01-05');
assert.strictEqual(r[0].id, 'a-2027-01');
assert.strictEqual(r[0].serie, 'a');
assert.strictEqual(r[0].monto, 1800000);
assert.strictEqual(r[0].categoria, 'Hogar');
assert.strictEqual(r[0].pagado, false);

// 2. Si el mes siguiente queda a más de un mes, todavía no se crea.
assert.strictEqual(R.faltantes([pago({ id: 'a', fecha: '2026-12-20' })], '2026-12-10').length, 0);

// 3. No duplica: si ya existe un pago de esa serie en el mes (aunque con otro día), no se crea.
r = R.faltantes([pago({ id: 'a', fecha: '2026-12-05' }), pago({ id: 'x', serie: 'a', fecha: '2027-01-08' })], '2026-12-10');
assert.strictEqual(r.length, 0);
// Correr dos veces seguidas no crea más.
const lista = [pago({ id: 'a', fecha: '2026-12-05' })];
const r1 = R.faltantes(lista, '2026-12-10');
assert.strictEqual(R.faltantes(lista.concat(r1), '2026-12-10').length, 0);

// 4. Meses atrasados: no se crean meses pasados; se pone al día desde el mes actual.
r = R.faltantes([pago({ id: 'a', fecha: '2026-08-05' })], '2026-12-10');
assert.strictEqual(fechas(r), '2026-12-05,2027-01-05');

// 5. Dejó de repetirse (el último mes no es recurrente): nada.
r = R.faltantes([pago({ id: 'a', fecha: '2026-11-05' }), pago({ id: 'b', serie: 'a', fecha: '2026-12-05', recurrente: false })], '2026-12-10');
assert.strictEqual(r.length, 0);

// 6. Meses borrados a propósito no vuelven.
r = R.faltantes([pago({ id: 'a', fecha: '2026-11-05', omitidos: ['2026-12'] })], '2026-12-10');
assert.strictEqual(fechas(r), '2027-01-05');
assert.deepStrictEqual(r[0].omitidos, ['2026-12']);

// 7. "Se repite hasta": no pasa del mes final.
r = R.faltantes([pago({ id: 'a', fecha: '2026-11-05', hasta: '2026-12' })], '2026-12-10');
assert.strictEqual(fechas(r), '2026-12-05');
assert.strictEqual(r[0].hasta, '2026-12');

// 8. Día 31 → último día de los meses cortos, y vuelve al 31 después.
r = R.faltantes([pago({ id: 'a', fecha: '2027-01-31', dia: 31 })], '2027-02-01');
assert.strictEqual(fechas(r), '2027-02-28');
r = R.faltantes([pago({ id: 'a', fecha: '2027-01-31', dia: 31 }), pago({ id: 'b', serie: 'a', fecha: '2027-02-28', dia: 31 })], '2027-03-01');
assert.strictEqual(fechas(r), '2027-03-31');

// 9. Valor fijo vs. variable.
r = R.faltantes([pago({ id: 'a', fecha: '2026-12-05', monto: 1900000, montoBase: 1800000, pagado: true })], '2026-12-10');
assert.strictEqual(r[0].monto, 1800000, 'fijo: usa el valor fijo aunque este mes se pagó distinto');
r = R.faltantes([pago({ id: 'a', fecha: '2026-12-05', monto: 95000, montoBase: 80000, variable: true })], '2026-12-10');
assert.strictEqual(r[0].monto, 95000, 'variable: usa lo último como estimado');
assert.strictEqual(r[0].variable, true);

// 10. Fecha de cargo: se mueve igual que la fecha límite.
r = R.faltantes([pago({ id: 'a', fecha: '2026-12-15', fechaCargo: '2026-12-01' })], '2026-12-20');
assert.strictEqual(r[0].fechaCargo, '2027-01-01');
assert.strictEqual(r[0].diaCargo, 1);

// 11. Cuotas, compras de tarjeta, préstamos y pagos no mensuales se ignoran.
r = R.faltantes([
  pago({ id: 'c', fecha: '2026-12-05', plan: 'p1' }),
  pago({ id: 'd', fecha: '2026-12-05', rodante: true }),
  pago({ id: 'e', fecha: '2026-12-05', tipo: 'cobro' }),
  pago({ id: 'f', fecha: '2026-12-05', recurrente: false }),
], '2026-12-10');
assert.strictEqual(r.length, 0);

// 12. Cambio de año y varias series a la vez.
r = R.faltantes([pago({ id: 'a', fecha: '2026-12-28' }), pago({ id: 'n', concepto: 'Netflix', fecha: '2027-01-02' })], '2027-01-05');
assert.strictEqual(r.map((x) => x.id).join(','), 'a-2027-01,n-2027-02');

// 13. El Apps Script tiene una copia idéntica de la lógica.
const fuente = fs.readFileSync(path.join(__dirname, '..', 'js', 'recurrentes.js'), 'utf8');
const gs = fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'Code.gs'), 'utf8');
// Pago postergado a la quincena siguiente: su mes sigue siendo el de la fecha límite original.
// El arriendo del 30 nov pasó al 15 dic: el de diciembre (30 dic) igual se crea.
r = R.faltantes([pago({ id: 'p', fecha: '2026-12-15', postergadoDe: '2026-11-30', dia: 30 })], '2026-12-10');
assert.strictEqual(fechas(r), '2026-12-30');
assert.strictEqual(r[0].id, 'p-2026-12');
// El de diciembre postergado al 30 dic: se crea el de enero con su día de siempre.
r = R.faltantes([pago({ id: 'p', fecha: '2026-12-30', dia: 5, postergadoDe: '2026-12-05' })], '2026-12-10');
assert.strictEqual(fechas(r), '2027-01-05');
// El de diciembre pasó a enero: no se crea otro diciembre y enero sale el 30.
r = R.faltantes([pago({ id: 'p', fecha: '2027-01-15', dia: 30, postergadoDe: '2026-12-30' })], '2027-01-02');
assert.strictEqual(fechas(r), '2027-01-30');

const bloque = (t) => t.slice(t.indexOf('// --- inicio: copiado'), t.indexOf('// --- fin: copiado')).split('\n').map((l) => l.trim()).join('\n');
assert.strictEqual(bloque(gs), bloque(fuente), 'apps-script/Code.gs debe tener la misma lógica que js/recurrentes.js');
const ctx = { module: { exports: {} } };
vm.runInNewContext(gs, ctx);
const lista2 = [pago({ id: 'a', fecha: '2026-08-05', omitidos: ['2027-01'] }), pago({ id: 'n', fecha: '2026-12-31' })];
assert.strictEqual(JSON.stringify(ctx.module.exports.recFaltantes(lista2, '2026-12-10')), JSON.stringify(R.faltantes(lista2, '2026-12-10')));

console.log('OK: pagos recurrentes');

// Referencia de pago: el mes siguiente la conserva.
{
  const rr = R.faltantes([pago({ id: 'luz', fecha: '2026-12-15', variable: true, monto: 0, referencia: '12345678' })], '2026-12-20');
  assert.strictEqual(rr[0].referencia, '12345678');
  assert.strictEqual(rr[0].variable, true);
}
