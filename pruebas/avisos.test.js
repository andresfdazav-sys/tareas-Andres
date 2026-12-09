// Pruebas de la lógica de recordatorios del Apps Script: node pruebas/avisos.test.js
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const codigo = fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'Code.gs'), 'utf8');
const ctx = { module: { exports: {} } };
vm.runInNewContext(codigo, ctx);
const { calcularAvisos, armarCorreo, armarPush } = ctx.module.exports;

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

// Quincenas: la copia del Apps Script da lo mismo que la de la app, y el correo avisa el día que llega.
const Q = require(path.join(__dirname, '..', 'js', 'quincenas.js'));
const { fechaQuincena, festivosColombia } = ctx.module.exports;
assert.deepStrictEqual(Array.from(festivosColombia(2026)), ['2026-01-01', '2026-01-12', '2026-03-23', '2026-04-02', '2026-04-03', '2026-05-01', '2026-05-18', '2026-06-08', '2026-06-15', '2026-06-29', '2026-07-20', '2026-08-07', '2026-08-17', '2026-10-12', '2026-11-02', '2026-11-16', '2026-12-08', '2026-12-25']);
for (let a = 2025; a <= 2035; a++) {
  assert.deepStrictEqual(Array.from(festivosColombia(a)), Q.festivosColombia(a));
  for (let m = 1; m <= 12; m++) for (const d of [15, 30]) assert.strictEqual(fechaQuincena(a, m, d), Q.fechaQuincena(a, m, d));
}
assert.strictEqual(Q.fechaQuincena(2026, 3, 15), '2026-03-13'); // domingo -> viernes
assert.strictEqual(Q.fechaQuincena(2026, 6, 15), '2026-06-12'); // lunes festivo -> viernes
assert.strictEqual(Q.fechaQuincena(2027, 2, 30), '2027-02-26'); // febrero: último día (domingo) -> viernes
assert.strictEqual(Q.quincenaSiguiente('2026-12-15', [15, 30]), '2026-12-30');
assert.strictEqual(Q.quincenaDe('2026-12-06', [15, 30]), '2026-11-30');
const pq = [
  { id: 'v', concepto: 'Agua', monto: 50000, fecha: '2026-12-10', pagado: false, avisos: '' },
  { id: 'x', concepto: 'Arriendo', monto: 1800000, fecha: '2026-12-28', pagado: false, avisos: '' },
  { id: 'y', concepto: 'Tarjeta', monto: 300000, fecha: '2026-12-30', pagado: false, avisos: '' },
];
const avQ = calcularAvisos(pq, [], '2026-12-15', [15, 30]);
assert.deepStrictEqual(avQ.quincena.pagos.map((p) => p.id), ['v', 'x']);
assert.strictEqual(avQ.quincena.total, 1850000);
const msjQ = armarCorreo(avQ, '2026-12-15', '');
assert.match(msjQ.asunto, /Hoy llega tu quincena: 2 pagos por \$ 1\.850\.000 antes del 30 de diciembre/);
assert.match(msjQ.texto, /HOY LLEGA TU QUINCENA/);
assert.strictEqual(calcularAvisos(pq, [], '2026-12-14', [15, 30]).quincena, null);
console.log('OK: quincenas y festivos');

// Préstamos: las cuotas que te deben llegan como "cobro" y no suman en lo que tienes que pagar.
const conCobro = pq.concat([{ id: 'c1', tipo: 'cobro', contraparte: 'Juan', planNombre: 'Moto', cuota: 2, cuotas: 5, monto: 200000, fecha: '2026-12-15', pagado: false, avisos: '0' }]);
const avC = calcularAvisos(conCobro, [], '2026-12-15', [15, 30]);
assert.strictEqual(avC.hoy[0].tipo, 'cobro');
assert.strictEqual(avC.quincena.total, 1850000);
const msjC = armarCorreo(avC, '2026-12-15', '');
assert.match(msjC.texto, /Te paga Juan · \$ 200\.000/);
assert.match(msjC.texto, /cuota 2 de 5/);
assert.match(msjC.texto, /Para pagar hoy \(incluye vencidos\): \$ 50\.000/); // solo el Agua vencida, no el cobro
console.log('OK: préstamos en el correo');

// Notificación push: título = asunto del correo; cuerpo corto con hasta 4 renglones.
const push = armarPush(calcularAvisos(pagos, tareas, hoy), hoy);
assert.strictEqual(push.titulo, armarCorreo(calcularAvisos(pagos, tareas, hoy), hoy, '').asunto);
assert.strictEqual(push.cuerpo.split('\n').length, 5); // 4 renglones + "y N más"
assert.match(push.cuerpo, /Agua · \$ 50\.000 \(vencido\)/);
assert.match(push.cuerpo, /y \d+ más$/);
assert.strictEqual(push.tag, 'avisos-' + hoy);
const pushQ = armarPush(calcularAvisos([], [], '2026-12-15', [15, 30]), '2026-12-15');
assert.match(pushQ.titulo, /Hoy llega tu quincena/);
assert.strictEqual(pushQ.cuerpo, 'Estás al día.');
const pushC = armarPush(avC, '2026-12-15');
assert.match(pushC.cuerpo, /Te paga Juan · \$ 200\.000 \(hoy\)/);
console.log('OK: notificación push');
