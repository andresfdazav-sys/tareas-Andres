// Pruebas del plan para salir de deudas: node pruebas/deudas.test.js
const assert = require('assert');
const D = require('../js/deudas.js');

// Sin intereses: con solo las cuotas, termina cuando termina el calendario.
const sinInt = [
  { id: 'a', saldo: 300000, tasaEA: 0, cuotasMes: [100000, 100000, 100000] },
  { id: 'b', saldo: 1200000, tasaEA: 0, cuotasMes: Array(12).fill(100000) },
];
let r = D.simular(sinInt, { modo: 'base' });
assert.strictEqual(r.finMes, 11);
assert.strictEqual(r.porDeuda.a.finMes, 2);
assert.strictEqual(r.interes, 0);
assert.strictEqual(r.pagado, 1500000);

// Con el plan (mismo total al mes = 200.000): al acabar "a" su cuota pasa a "b".
r = D.simular(sinInt, { modo: 'plan', metodo: 'bola', extra: 0 });
assert.strictEqual(r.porDeuda.a.finMes, 2);
// b: 3 meses x 100.000 + 200.000 desde el mes 3 => 1.200.000 en el mes 7.
assert.strictEqual(r.porDeuda.b.finMes, 7);
assert.strictEqual(r.pagado, 1500000);

// Extra de 100.000: bola de nieve abona primero a la más pequeña.
r = D.simular(sinInt, { modo: 'plan', metodo: 'bola', extra: 100000 });
assert.deepStrictEqual(r.orden, ['a', 'b']);
assert.strictEqual(r.porDeuda.a.finMes, 1);
assert.strictEqual(r.porDeuda.a.primerPago, 200000);

// Avalancha va primero a la de mayor tasa aunque sea más grande.
const conInt = [
  { id: 'chica', saldo: 500000, tasaEA: 10, cuotasMes: Array(10).fill(52500) },
  { id: 'cara', saldo: 3000000, tasaEA: 30, cuotasMes: Array(36).fill(125000) },
];
assert.deepStrictEqual(D.ordenar(conInt, 'avalancha'), ['cara', 'chica']);
assert.deepStrictEqual(D.ordenar(conInt, 'bola'), ['chica', 'cara']);
const c = D.comparar(conInt, 200000);
assert.ok(c.avalancha.interes <= c.bola.interes, 'avalancha paga menos intereses');
assert.ok(c.avalancha.interes < c.base.interes, 'con extra se pagan menos intereses');
assert.ok(c.avalancha.finMes < c.base.finMes, 'con extra se termina antes');
assert.ok(c.base.termina && c.avalancha.termina && c.bola.termina);

// Cuota que no alcanza para los intereses: nunca termina y no se queda pegado.
r = D.simular([{ id: 'x', saldo: 10000000, tasaEA: 40, cuotasMes: Array(1000).fill(10000) }], { modo: 'base' });
assert.strictEqual(r.termina, false);

console.log('deudas: todas las pruebas pasan');
