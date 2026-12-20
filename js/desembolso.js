// Ticket de desembolso o plan de pagos de UNA compra diferida a cuotas (p. ej. el ticket que
// entrega la tienda al pagar con el cupo: "# Valor Corte" y "# Fecha Cap. Int. Aval Iva").
// Cada fila numerada (1, 2, 3…) es una cuota de la misma compra, con su propia fecha y su
// propio valor; no son compras distintas. Aquí se junta todo en una sola compra con sus cuotas.
//
// Lógica pura (sin la página) para poder probarla: node pruebas/desembolso.test.js
(function (raiz) {
  'use strict';

  const RE_FECHA = /\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b|\b(\d{4})-(\d{1,2})-(\d{1,2})\b/;
  // Montos con puntos de miles (105.214) o con "$"; también números sueltos de 3 o más cifras.
  const RE_MONTO = /\$?\s*\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\$\s*\d+(?:,\d{1,2})?|\b\d{3,}\b/g;
  const dos = (n) => (n < 10 ? '0' : '') + n;
  function fechaDe(txt) {
    const m = String(txt).match(RE_FECHA);
    if (!m) return null;
    const a = m[3] ? +m[3] : +m[4], me = m[3] ? +m[2] : +m[5], d = m[3] ? +m[1] : +m[6];
    if (me < 1 || me > 12 || d < 1 || d > 31) return null;
    return { iso: a + '-' + dos(me) + '-' + dos(d), t: m[0] };
  }
  const monto = (t) => Number(String(t).replace(/,\d{1,2}\s*$/, '').replace(/[^\d]/g, '')) || 0;
  const montos = (txt) => (String(txt).match(RE_MONTO) || []).map(monto).filter((v) => v > 0);

  // Valor que acompaña a una etiqueta ("Valor Crédito: 675.250").
  function etiqueta(lineas, re, tipo) {
    for (let i = 0; i < lineas.length; i++) {
      const m = lineas[i].match(re);
      if (!m) continue;
      const resto = lineas[i].slice(m.index + m[0].length);
      if (tipo === 'fecha') { const f = fechaDe(resto); if (f) return f.iso; } else { const v = montos(resto); if (v.length) return v[0]; }
    }
    return tipo === 'fecha' ? '' : 0;
  }

  // Nombre de la tienda: una de las primeras líneas con letras, sin ":" ni números largos.
  // Se prefiere el nombre del almacén al de la razón social ("S.A.", "S.A.S.", "Ltda").
  function nombreTienda(lineas) {
    const cand = lineas.slice(0, 8).map((l) => l.trim()).filter((l) => /[a-záéíóúñ]{3,}/i.test(l) && !/[:@#]/.test(l) && !/\d{5,}/.test(l.replace(/[.\s]/g, '')) && !/^(tel|nit|cra|calle|carrera|cl|av|direcci)/i.test(l) && l.length <= 60);
    const sinRazon = cand.find((l) => !/\b(s\.?\s?a\.?(\s?s\.?)?|ltda\.?|e\.?s\.?p\.?)\s*$/i.test(l));
    return (sinRazon || cand[0] || '').replace(/\s+/g, ' ').slice(0, 40).trim();
  }

  // Devuelve null si el texto no es un plan de cuotas de una sola compra.
  function leer(lineas) {
    lineas = (lineas || []).map((l) => String(l || ''));
    const filas = [];
    lineas.forEach((l, i) => {
      const m = l.match(/^\s*#?\s*(\d{1,3})[.)]?\s+(.+)$/);
      if (!m || /\b\d{1,3}\s*\/\s*\d{1,3}\b(?!\s*\/)/.test(m[2].replace(RE_FECHA, ' '))) return;
      const f = fechaDe(m[2]);
      if (!f) return;
      const v = montos(m[2].replace(f.t, ' '));
      if (!v.length) return;
      filas.push({ i, n: +m[1], fecha: f.iso, v });
    });
    const porN = {};
    filas.forEach((f) => { (porN[f.n] = porN[f.n] || []).push(f); });
    const N = Object.keys(porN).length;
    if (N < 2) return null;
    for (let n = 1; n <= N; n++) if (!porN[n]) return null; // 1, 2, 3… sin saltos
    const cuotas = [];
    for (let n = 1; n <= N; n++) {
      const l = porN[n];
      const sola = l.find((f) => f.v.length === 1); // "# Valor Corte"
      const det = l.find((f) => f.v.length >= 2); // "# Fecha Cap. Int. Aval Iva"
      const suma = det ? det.v.reduce((s, x) => s + x, 0) : 0;
      const valor = sola ? sola.v[0] : suma;
      const capital = det ? det.v[0] : 0, interes = det && det.v.length > 1 ? det.v[1] : 0;
      cuotas.push({ n, fecha: (det || sola).fecha, monto: valor, capital, interes, fianza: det ? Math.max(0, valor - capital - interes) : 0 });
    }
    for (let k = 1; k < N; k++) if (cuotas[k].fecha <= cuotas[k - 1].fecha) return null;
    const capitalTotal = cuotas.reduce((s, c) => s + c.capital, 0);
    const valor = etiqueta(lineas, /valor\s+(del\s+)?(cr[eé]dito|compra|financiad[oa]|desembolso|venta)/i, 'monto') || capitalTotal || cuotas.reduce((s, c) => s + c.monto, 0);
    const f1 = cuotas[0].fecha.split('-').map(Number);
    const unMesAntes = f1[1] === 1 ? (f1[0] - 1) + '-12-' + dos(f1[2]) : f1[0] + '-' + dos(f1[1] - 1) + '-' + dos(f1[2]);
    const fecha = etiqueta(lineas, /fecha\s+(del\s+)?(cr[eé]dito|compra|desembolso|venta|transacci[oó]n)/i, 'fecha') || unMesAntes;
    return {
      fecha, valor, desc: nombreTienda(lineas) || 'Compra a cuotas', cuotas,
      usadas: filas.filter((f) => f.n <= N).map((f) => f.i),
      // Como lo leía la app antes (cada fila, una compra de 1 cuota): sirve para borrar lo que quedó mal.
      filasSueltas: filas.filter((f) => f.n <= N).map((f) => ({ n: f.n, fecha: f.fecha, valor: f.v[0] })),
    };
  }

  const api = { leer };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.Desembolso = api;
})(typeof window !== 'undefined' ? window : this);
