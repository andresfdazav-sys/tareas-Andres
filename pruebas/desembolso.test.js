// Prueba del ticket de desembolso (compra diferida con cuotas distintas): node pruebas/desembolso.test.js
const assert = require('assert');
const D = require('../js/desembolso.js');

// Así salen las líneas del PDF del ticket (datos personales cambiados).
const ticket = ['STF GROUP S.A.', '805003626', 'Studio F Outlet Outlet STF Gran Zona 2', 'Cra 62 # 9- 63 Local 2', 'Tel:', 'Estimad@ cliente:',
  'En este momento ha adquirido un crédito', 'con las siguientes condiciones:', 'Nombre Cliente: Cliente de Prueba', 'Identificación: 1.000.000.000',
  'Fecha Crédito: 2026-12-19', 'Valor Crédito: 675.250', 'Interés Nominal: 2,1400', 'Porcentaje Aval: 10,0000', 'Valor Aval: 67.525', 'Valor Iva Aval: 12.830',
  'Pagare: PG-1.234.567', 'Desglose', '#  Valor  Corte',
  '1  105.214  15/01/2027', '2  105.248  15/02/2027', '3  104.708  15/03/2027', '4  104.575  15/04/2027',
  '5  104.182  15/05/2027', '6  103.876  15/06/2027', '7  103.491  15/07/2027', '8  100.727  15/08/2027',
  'Su fecha de pago máxima son 15 días', 'después a la fecha de corte.', '#  Fecha  Cap.  Int.  Aval  Iva',
  '1 15/01/2027  79.923  12.812 8.441  4.038', '2 15/02/2027  79.748  12.987 8.441  4.072', '3 15/03/2027  82.587  10.148 8.441  3.532',
  '4 15/04/2027  83.289  9.446 8.441  3.399', '5 15/05/2027  85.355  7.380 8.441  3.006', '6 15/06/2027  86.968  5.767 8.441  2.700',
  '7 15/07/2027  88.992  3.743 8.441  2.315', '8 15/08/2027  88.388  1.928 8.441  1.970', 'Fecha Impresión: 19/12/2026 9:29:22 p.', 'm.'];

const p = D.leer(ticket);
assert.ok(p, 'debe reconocer el plan');
assert.strictEqual(p.cuotas.length, 8);
assert.strictEqual(p.fecha, '2026-12-19');
assert.strictEqual(p.valor, 675250);
assert.strictEqual(p.desc, 'Studio F Outlet Outlet STF Gran Zona 2');
assert.deepStrictEqual(p.cuotas[0], { n: 1, fecha: '2027-01-15', monto: 105214, capital: 79923, interes: 12812, fianza: 12479 });
assert.deepStrictEqual(p.cuotas[7], { n: 8, fecha: '2027-08-15', monto: 100727, capital: 88388, interes: 1928, fianza: 10411 });
// Cada cuota cuadra: capital + interés + aval e IVA = valor de la cuota; el capital suma el valor del crédito.
p.cuotas.forEach((c) => assert.strictEqual(c.capital + c.interes + c.fianza, c.monto));
assert.strictEqual(p.cuotas.reduce((s, c) => s + c.capital, 0), 675250);
assert.strictEqual(p.usadas.length, 16);
assert.strictEqual(p.filasSueltas.length, 16);
assert.ok(!p.desc.includes('Prueba') && !JSON.stringify(p).includes('1.000.000.000'));

// Solo la tabla de detalle: el valor de cada cuota es la suma de sus partes; sin "Valor Crédito", el capital.
const soloDet = D.leer(ticket.filter((l, i) => i >= 29 && i <= 37));
assert.strictEqual(soloDet.cuotas[1].monto, 79748 + 12987 + 8441 + 4072);
assert.strictEqual(soloDet.valor, 675250);
assert.strictEqual(soloDet.fecha, '2026-12-15');

// Plan de pagos de Sistecrédito: fechas con mes en letras, "$ " en cada valor, fila "Inicial" y columna Total.
const siste = ['Firmado electrónicamente. Documento No. 0000', 'Hola, Cliente de Prueba', 'Esta es la información de tu crédito de consumo.',
  'Fecha de Compra  Cédula de ciudadanía', '19/dic/2026  1000000000', 'Valor capital', '$ 350.000', 'Aval  12,00%  Almacén', '$ 42.000  Tienda',
  '1  Plan de pago  Pág 2', '28,77% E.A  Términos y condiciones  Pág 3', '19 de abril de 2027', 'Plan de pagos',
  'Cuota  Vence  Capital  Interés (2,13%)  Aval (12,00%)  IVA Aval (19,00%)  Total',
  'Inicial  19/dic/2026  $ 0  $ 0  $ 0  $ 0  $ 0',
  '1  19/ene/2027  $ 84.754  $ 7.454  $ 10.500  $ 1.995  $ 104.703', '2  19/feb/2027  $ 86.559  $ 5.649  $ 10.500  $ 1.995  $ 104.703',
  '3  19/mar/2027  $ 88.402  $ 3.806  $ 10.500  $ 1.995  $ 104.703', '4  19/abr/2027  $ 90.285  $ 1.923  $ 10.500  $ 1.995  $ 104.703',
  '2  Decreto 1074 de 2015. Cláusula aceleratoria'];
const s = D.leer(siste);
assert.ok(s, 'debe reconocer el plan de Sistecrédito');
assert.strictEqual(s.fecha, '2026-12-19');
assert.strictEqual(s.valor, 350000);
assert.strictEqual(s.desc, 'Compra a cuotas'); // nunca el nombre del cliente
assert.deepStrictEqual(s.cuotas.map((c) => c.fecha), ['2027-01-19', '2027-02-19', '2027-03-19', '2027-04-19']);
assert.deepStrictEqual(s.cuotas[0], { n: 1, fecha: '2027-01-19', monto: 104703, capital: 84754, interes: 7454, fianza: 12495 });
assert.deepStrictEqual(s.filasSueltas.map((r) => r.valor), [84754, 86559, 88402, 90285]);

// Extractos normales (movimientos con fecha al inicio o "cuota 3/12") no son un plan.
assert.strictEqual(D.leer(['15/11/2026  Mercado  284.000  1/30  9.467  274.533', '20/11/2026  Apple  12.900  1/1']), null);
assert.strictEqual(D.leer(['1  105.214  15/01/2027']), null);
assert.strictEqual(D.leer(['1  105.214  15/02/2027', '2  105.214  15/01/2027']), null);
console.log('OK: ticket de desembolso');
