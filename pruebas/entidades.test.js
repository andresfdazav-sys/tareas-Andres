// Pruebas de los pagos agrupados por entidad: node pruebas/entidades.test.js
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const E = require('../js/entidades.js');

const lista = [
  { id: 'r1', concepto: 'Rappi · cuota 1', planNombre: 'Rappi', plan: 'p1', contraparte: 'falabella', monto: 34100, fecha: '2026-12-10', cuota: 1, cuotas: 1 },
  { id: 'luz', concepto: 'Luz', categoria: 'Servicios', monto: 80000, fecha: '2026-12-10' },
  { id: 'r2', concepto: 'Rappi', planNombre: 'Rappi', plan: 'p2', contraparte: 'Falabella ', monto: 84500, fecha: '2026-12-10', cuota: 1, cuotas: 1 },
  { id: 'aj', concepto: 'Falabella · otros cargos del extracto', tjAjuste: 'Falabella', tjMes: '2026-12', monto: 20000, fecha: '2026-12-12' },
  { id: 'net', concepto: 'Netflix', categoria: 'Plataformas', monto: 29000, fecha: '2026-12-10' },
  { id: 'nq', concepto: 'Préstamo de Nequi', planNombre: 'Préstamo de Nequi', plan: 'p3', contraparte: 'Nequi', planTipo: 'deuda', monto: 325429, fecha: '2026-12-16', cuota: 1, cuotas: 16 },
  { id: 'cb', concepto: 'Juan', plan: 'p4', contraparte: 'Falabella', tipo: 'cobro', monto: 1, fecha: '2026-12-10' },
];
const g = E.agrupar(lista);
// Falabella junta las 2 compras y los otros cargos; Luz, Netflix, Nequi y el cobro van solos.
assert.deepStrictEqual(g.map((x) => x.l.map((p) => p.id).join('+')), ['r1+r2+aj', 'luz', 'net', 'nq', 'cb']);
assert.strictEqual(g[0].monto, 34100 + 84500 + 20000);
assert.strictEqual(g[0].fecha, '2026-12-10');
assert.strictEqual(g[0].nombre, 'falabella');
assert.strictEqual(E.clave('  Crédito  Fácil '), 'credito facil');
assert.strictEqual(E.nombre({ concepto: 'Agua' }), '');
console.log('OK: agrupar por entidad');

// El Apps Script usa exactamente la misma lógica.
const codigo = fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'Code.gs'), 'utf8');
const app = fs.readFileSync(path.join(__dirname, '..', 'js', 'entidades.js'), 'utf8');
const limpio = (t) => t.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('// ---')).join('\n');
const bloqueApp = app.slice(app.indexOf('// --- inicio: copiado'), app.indexOf('// --- fin: copiado'));
const bloqueGs = codigo.slice(codigo.indexOf('// --- inicio: entidades'), codigo.indexOf('// --- fin: entidades'));
assert.strictEqual(limpio(bloqueGs), limpio(bloqueApp));

// Correo y notificación: Falabella sale una sola vez con el total.
const ctx = { module: { exports: {} } };
vm.runInNewContext(codigo, ctx);
const { calcularAvisos, armarCorreo, armarPush } = ctx.module.exports;
const conAvisos = lista.map((p) => Object.assign({ avisos: '3,1,0', pagado: false }, p));
const av = calcularAvisos(conAvisos, [], '2026-12-10', [15, 30]);
assert.strictEqual(av.hoy.filter((a) => a.tipo === 'pago').length, 3); // Falabella (2 compras), Luz, Netflix
const fala = av.hoy.find((a) => a.item.concepto === 'Falabella');
assert.strictEqual(fala.item.monto, 118600);
assert.strictEqual(av.tres.length, 0); // los otros cargos del 13 no avisan a 2 días
const correo = armarCorreo(av, '2026-12-10', '');
assert.match(correo.texto, /Falabella · \$ 118\.600 \(Pago · 2 conceptos/);
assert.ok(!/Rappi/.test(correo.texto));
assert.match(armarPush(av, '2026-12-10').cuerpo, /Falabella · \$ 118\.600/);
// Quincena del 15: Falabella entero (compras + otros cargos) en una línea; el total no cambia.
const avQ = calcularAvisos(conAvisos, [], '2026-12-15', [15, 30]);
const fq = Array.from(avQ.quincena.pagos).find((p) => p.concepto === 'Falabella');
assert.strictEqual(fq.monto, 138600);
assert.strictEqual(avQ.quincena.total, 34100 + 80000 + 84500 + 20000 + 29000 + 325429);
console.log('OK: correo y notificación agrupan por entidad');
