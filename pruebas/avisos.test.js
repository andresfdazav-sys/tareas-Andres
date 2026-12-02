// Pruebas de la lógica de recordatorios del Apps Script: node pruebas/avisos.test.js
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const codigo = fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'Code.gs'), 'utf8');
const ctx = { module: { exports: {} } };
vm.runInNewContext(codigo, ctx);
const { calcularAvisos, armarCorreo } = ctx.module.exports;

const hoy = '2026-12-01';
const pagos = [
  { id: 'a', concepto: 'Arriendo', monto: 1800000, fecha: '2026-12-01', avisos: '3,1,0', pagado: false, recurrente: true },
  { id: 'b', concepto: 'Celular', monto: 65000, fecha: '2026-12-02', avisos: '3,1,0', pagado: false },
  { id: 'c', concepto: 'Tarjeta', monto: 255000, fecha: '2026-12-04', avisos: '3,1,0', pagado: false },
  { id: 'd', concepto: 'Internet', monto: 110000, fecha: '2026-12-03', avisos: '3,1,0', pagado: false }, // 2 días: no avisa
  { id: 'e', concepto: 'Gimnasio', monto: 90000, fecha: '2026-12-04', avisos: '0', pagado: false }, // solo mismo día
  { id: 'f', concepto: 'Agua', monto: 50000, fecha: '2026-11-28', avisos: '3,1,0', pagado: false }, // vencido
  { id: 'g', concepto: 'Luz', monto: 80000, fecha: '2026-12-01', avisos: '3,1,0', pagado: true }, // ya pagado
  { id: 'h', concepto: 'Seguro', monto: 70000, fecha: '2026-12-31', avisos: '3,1,0', pagado: false }, // lejos
];
const tareas = [
  { id: 't1', titulo: 'Enviar cotización', tema: 'Andina', entrega: '2026-12-01', estado: 'pendiente', avisar: true },
  { id: 't2', titulo: 'Informe', entrega: '2026-11-29', estado: 'en_curso', avisar: true },
  { id: 't3', titulo: 'Sin aviso', entrega: '2026-12-01', estado: 'pendiente', avisar: false },
  { id: 't4', titulo: 'Hecha', entrega: '2026-12-01', estado: 'hecha', avisar: true },
  { id: 't5', titulo: 'Presentación', entrega: '2026-12-04', estado: 'pendiente', avisar: true },
];

const av = calcularAvisos(pagos, tareas, hoy);
const ids = (g) => av[g].map((x) => x.item.id).sort().join(',');
assert.strictEqual(ids('hoy'), 'a,t1');
assert.strictEqual(ids('manana'), 'b');
assert.strictEqual(ids('tres'), 'c,t5');
assert.strictEqual(ids('vencidos'), 'f,t2');
assert.strictEqual(av.total, 7);

// Cambio de mes y de año.
assert.strictEqual(calcularAvisos([{ fecha: '2027-01-01', avisos: '1', pagado: false, concepto: 'x', monto: 1 }], [], '2026-12-31').manana.length, 1);

const msj = armarCorreo(av, hoy, 'https://ejemplo.github.io/app/');
assert.match(msj.asunto, /4 pagos y 3 tareas/);
assert.match(msj.html, /\$ 1\.800\.000/);
assert.match(msj.html, /Vence hoy, 1 de diciembre/);
assert.match(msj.texto, /Para pagar hoy \(incluye vencidos\): \$ 1\.850\.000/);

const uno = calcularAvisos([pagos[0]], [], hoy);
assert.strictEqual(armarCorreo(uno, hoy, '').asunto, 'Hoy vence: Arriendo ($ 1.800.000)');

// Escapa HTML en los textos del usuario.
const xss = calcularAvisos([{ concepto: '<b>x</b>', monto: 1, fecha: hoy, avisos: '0', pagado: false }], [], hoy);
assert.ok(!armarCorreo(xss, hoy, '').html.includes('<b>x</b>'));

console.log('OK: avisos y correo');

// Subactividades: el correo muestra el avance.
const conSub = calcularAvisos([], [{ titulo: 'Propuesta', entrega: hoy, estado: 'pendiente', avisar: true, subtareas: JSON.stringify([{ texto: 'a', hecha: true }, { texto: 'b', hecha: false }]) }], hoy);
assert.match(armarCorreo(conSub, hoy, '').texto, /1\/2 subactividades/);
console.log('OK: subactividades en el correo');

// Firestore: convierte los documentos leídos por la API al formato de siempre.
const { desdeFirestore_, mezclar_ } = ctx.module.exports;
const docFs = {
  mapValue: {
    fields: {
      id: { stringValue: 'p1' }, concepto: { stringValue: 'Arriendo' }, monto: { integerValue: '1800000' },
      fecha: { stringValue: '2026-12-05' }, pagado: { booleanValue: false }, recurrente: { booleanValue: true },
      avisos: { stringValue: '3,1,0' }, extra: { nullValue: null },
    },
  },
};
const pagoFs = mezclar_({}, desdeFirestore_(docFs), 'pago');
assert.strictEqual(pagoFs.monto, 1800000);
assert.strictEqual(pagoFs.pagado, false);
assert.strictEqual(pagoFs.recurrente, true);
const tareaFs = mezclar_({}, desdeFirestore_({ mapValue: { fields: {
  id: { stringValue: 't1' }, titulo: { stringValue: 'Informe' }, entrega: { stringValue: '2026-12-01' }, avisar: { booleanValue: true },
  subtareas: { arrayValue: { values: [{ mapValue: { fields: { texto: { stringValue: 'a' }, hecha: { booleanValue: true } } } }, { mapValue: { fields: { texto: { stringValue: 'b' }, hecha: { booleanValue: false } } } }] } },
  seguimientos: { arrayValue: {} },
} } }), 'tarea');
assert.strictEqual(tareaFs.subtareas.length, 2);
assert.strictEqual(tareaFs.seguimientos.length, 0);
const avFs = calcularAvisos([pagoFs], [tareaFs], '2026-12-02');
assert.strictEqual(avFs.tres.length, 1);
assert.strictEqual(avFs.vencidos.length, 1);
assert.match(armarCorreo(avFs, '2026-12-02', '').texto, /1\/2 subactividades/);
console.log('OK: lectura de Firestore');
