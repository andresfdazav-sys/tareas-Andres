// Crea un archivo de Excel (.xlsx) sin librerías: arma las hojas en XML y las empaca en un ZIP.
// Uso: Excel.descargar('archivo.xlsx', [{ nombre, columnas: [{ t, tipo, ancho }], filas: [[...]] }])
// tipo: 'texto' (por defecto), 'dinero' (COP sin decimales), 'fecha' ('AAAA-MM-DD'), 'numero'.
(function () {
  'use strict';

  const xml = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
    // Excel no acepta caracteres de control dentro del XML.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');

  // Letra de la columna: 0 → A, 25 → Z, 26 → AA.
  function letra(i) {
    let s = '';
    for (i += 1; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s;
    return s;
  }

  // Excel cuenta los días desde el 30/12/1899.
  function serialFecha(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    if (!m) return null;
    return Math.round((Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(1899, 11, 30)) / 86400000);
  }

  // Estilos: 0 normal, 1 encabezado, 2 fecha, 3 dinero, 4 número.
  const ESTILO = { texto: 0, fecha: 2, dinero: 3, numero: 4 };
  const ESTILOS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<numFmts count="2"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="&quot;$&quot;\\ #,##0"/></numFmts>' +
    '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>' +
    '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FF1F4FC7"/><bgColor indexed="64"/></patternFill></fill></fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="5">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>' +
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
    '<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
    '<xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
    '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

  function celda(ref, v, tipo, estilo) {
    if (v == null || v === '') return estilo ? '<c r="' + ref + '" s="' + estilo + '"/>' : '';
    if (tipo === 'fecha') {
      const n = serialFecha(v);
      if (n != null) return '<c r="' + ref + '" s="2"><v>' + n + '</v></c>';
    } else if ((tipo === 'dinero' || tipo === 'numero') && Number.isFinite(Number(v))) {
      return '<c r="' + ref + '" s="' + ESTILO[tipo] + '"><v>' + Number(v) + '</v></c>';
    }
    return '<c r="' + ref + '" t="inlineStr"' + (estilo ? ' s="' + estilo + '"' : '') + '><is><t xml:space="preserve">' + xml(v) + '</t></is></c>';
  }

  function hojaXml(hoja) {
    const cols = hoja.columnas;
    const ultima = letra(cols.length - 1);
    const n = hoja.filas.length + 1;
    const filas = ['<row r="1">' + cols.map((c, i) => celda(letra(i) + '1', c.t, 'texto', 1)).join('') + '</row>']
      .concat(hoja.filas.map((f, j) => '<row r="' + (j + 2) + '">' + cols.map((c, i) => celda(letra(i) + (j + 2), f[i], c.tipo)).join('') + '</row>'));
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
      '<cols>' + cols.map((c, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + (c.ancho || 14) + '" customWidth="1"/>').join('') + '</cols>' +
      '<sheetData>' + filas.join('') + '</sheetData>' +
      // Flechas de filtro en el encabezado para ordenar y filtrar dentro de Excel.
      '<autoFilter ref="A1:' + ultima + n + '"/>' +
      '</worksheet>';
  }

  // Nombre de hoja válido para Excel: sin []:*?/\ y máximo 31 letras, sin repetir.
  function nombresHojas(hojas) {
    const usados = new Set();
    return hojas.map((hj, i) => {
      let base = String(hj.nombre || 'Hoja ' + (i + 1)).replace(/[[\]:*?/\\]/g, ' ').trim().slice(0, 31) || 'Hoja ' + (i + 1);
      let nombre = base, k = 2;
      while (usados.has(nombre.toLowerCase())) nombre = base.slice(0, 28) + ' ' + k++;
      usados.add(nombre.toLowerCase());
      return nombre;
    });
  }

  function archivos(hojas) {
    const nombres = nombresHojas(hojas);
    const f = {
      '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        hojas.map((_, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('') +
        '</Types>',
      '_rels/.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
      'xl/workbook.xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
        nombres.map((n, i) => '<sheet name="' + xml(n) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') +
        '</sheets><definedNames>' +
        hojas.map((hj, i) => '<definedName name="_xlnm._FilterDatabase" localSheetId="' + i + '" hidden="1">\'' + xml(nombres[i].replace(/'/g, "''")) + '\'!$A$1:$' + letra(hj.columnas.length - 1) + '$' + (hj.filas.length + 1) + '</definedName>').join('') +
        '</definedNames></workbook>',
      'xl/_rels/workbook.xml.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        hojas.map((_, i) => '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') +
        '<Relationship Id="rId' + (hojas.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
      'xl/styles.xml': ESTILOS,
    };
    hojas.forEach((hj, i) => { f['xl/worksheets/sheet' + (i + 1) + '.xml'] = hojaXml(hj); });
    return f;
  }

  // ---------- ZIP sin compresión ----------
  const TABLA_CRC = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(b) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < b.length; i++) c = TABLA_CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function zip(mapa) {
    const enc = new TextEncoder();
    const partes = [], central = [];
    let pos = 0;
    const ahora = new Date();
    const hora = (ahora.getHours() << 11) | (ahora.getMinutes() << 5) | (ahora.getSeconds() >> 1);
    const dia = ((ahora.getFullYear() - 1980) << 9) | ((ahora.getMonth() + 1) << 5) | ahora.getDate();
    Object.keys(mapa).forEach((nombre) => {
      const n = enc.encode(nombre), datos = enc.encode(mapa[nombre]), crc = crc32(datos);
      const loc = new DataView(new ArrayBuffer(30));
      loc.setUint32(0, 0x04034b50, true); loc.setUint16(4, 20, true); loc.setUint16(6, 0x0800, true); loc.setUint16(8, 0, true);
      loc.setUint16(10, hora, true); loc.setUint16(12, dia, true); loc.setUint32(14, crc, true);
      loc.setUint32(18, datos.length, true); loc.setUint32(22, datos.length, true); loc.setUint16(26, n.length, true); loc.setUint16(28, 0, true);
      const cen = new DataView(new ArrayBuffer(46));
      cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true); cen.setUint16(8, 0x0800, true); cen.setUint16(10, 0, true);
      cen.setUint16(12, hora, true); cen.setUint16(14, dia, true); cen.setUint32(16, crc, true);
      cen.setUint32(20, datos.length, true); cen.setUint32(24, datos.length, true); cen.setUint16(28, n.length, true);
      cen.setUint32(42, pos, true);
      partes.push(new Uint8Array(loc.buffer), n, datos);
      central.push(new Uint8Array(cen.buffer), n);
      pos += 30 + n.length + datos.length;
    });
    const tamCentral = central.reduce((s, b) => s + b.length, 0);
    const fin = new DataView(new ArrayBuffer(22));
    const cuantos = Object.keys(mapa).length;
    fin.setUint32(0, 0x06054b50, true); fin.setUint16(8, cuantos, true); fin.setUint16(10, cuantos, true);
    fin.setUint32(12, tamCentral, true); fin.setUint32(16, pos, true);
    return new Blob(partes.concat(central, [new Uint8Array(fin.buffer)]), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  function crear(hojas) { return zip(archivos(hojas)); }

  function descargar(nombreArchivo, hojas) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(crear(hojas));
    a.download = nombreArchivo;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  const api = { crear, descargar, archivos, serialFecha };
  if (typeof window !== 'undefined') window.Excel = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
