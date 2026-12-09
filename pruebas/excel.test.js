// Prueba del exportador a Excel: node pruebas/excel.test.js [salida.xlsx]
const assert = require('assert');
const fs = require('fs');
const Excel = require('../js/excel.js');

assert.strictEqual(Excel.serialFecha('1900-03-01'), 61);
assert.strictEqual(Excel.serialFecha('2026-12-09'), 46365);
assert.strictEqual(Excel.serialFecha(''), null);

const hojas = [
  { nombre: 'Tareas', columnas: [{ t: 'Tarea' }, { t: 'Entrega', tipo: 'fecha' }], filas: [['Informe <Andina> & "socios"', '2026-12-10'], ['Sin fecha', '']] },
  { nombre: 'Pagos: [dic]', columnas: [{ t: 'Concepto' }, { t: 'Valor', tipo: 'dinero' }, { t: 'Día', tipo: 'numero' }], filas: [['Arriendo', 1800000, 5], ['Crédito Addi', 152340.4, '']] },
  { nombre: 'Pagos: [dic]', columnas: [{ t: 'Uno' }], filas: [] },
];
const f = Excel.archivos(hojas);
assert.ok(f['xl/workbook.xml'].includes('name="Pagos   dic"'));
assert.ok(f['xl/workbook.xml'].includes('name="Pagos   dic 2"'));
assert.ok(f['xl/worksheets/sheet1.xml'].includes('Informe &lt;Andina&gt; &amp; &quot;socios&quot;'));
assert.ok(f['xl/worksheets/sheet1.xml'].includes('<c r="B2" s="2"><v>46366</v></c>'));
assert.ok(f['xl/worksheets/sheet2.xml'].includes('<c r="B2" s="3"><v>1800000</v></c>'));

Excel.crear(hojas).arrayBuffer().then((buf) => {
  const b = Buffer.from(buf);
  assert.strictEqual(b.readUInt32LE(0), 0x04034b50);
  if (process.argv[2]) fs.writeFileSync(process.argv[2], b);
  console.log('OK: exportar a Excel');
});
