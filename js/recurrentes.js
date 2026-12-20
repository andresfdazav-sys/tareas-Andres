// Pagos recurrentes automáticos: decide qué pagos mensuales hay que crear (sin dependencias).
//
// Una "serie" son todos los meses de un mismo pago mensual (mismo `serie`, o el id del primero).
// El mes más reciente de la serie es la plantilla: si tiene "Se repite cada mes", se crean solos
// los meses que faltan desde el mes actual hasta un mes adelante (p. ej. el 10 de diciembre ya
// existe el arriendo del 5 de enero). Nunca se crean meses pasados ni se duplica un mes que ya
// existe. Los meses que borraste a propósito quedan en `omitidos` ('AAAA-MM') y no vuelven.
//
// Escrito en ES5 a propósito: el mismo código va copiado en apps-script/Code.gs para que el
// correo y las notificaciones avisen del próximo mes aunque no hayas abierto la app.
(function (raiz) {
  'use strict';

  // --- inicio: copiado en apps-script/Code.gs ---
  var MAX_POR_SERIE = 12;

  function recPad(n) { return (n < 10 ? '0' : '') + n; }
  function recIso(d) { return d.getUTCFullYear() + '-' + recPad(d.getUTCMonth() + 1) + '-' + recPad(d.getUTCDate()); }
  function recPartes(s) { var p = String(s).slice(0, 10).split('-'); return [Number(p[0]), Number(p[1]) || 1, Number(p[2]) || 1]; }

  // Suma meses conservando el día (31 → último día del mes si no existe).
  function recSumarMeses(s, n, dia) {
    var p = recPartes(s);
    var base = new Date(Date.UTC(p[0], p[1] - 1 + n, 1));
    var ultimo = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0)).getUTCDate();
    base.setUTCDate(Math.min(dia || p[2], ultimo));
    return recIso(base);
  }
  function recMes(s) { return String(s || '').slice(0, 7); }
  function recSerie(p) { return p.serie || p.id; }
  // Fecha límite original: si el pago se postergó a otra quincena, su mes sigue siendo el de antes.
  function recBase(p) { return p.postergadoDe || p.fecha; }
  // Las cuotas, las compras de tarjeta y los préstamos tienen su propio calendario.
  function recEsMensual(p) { return !!p && p.tipo !== 'cobro' && !p.plan && !p.rodante && !!p.fecha; }

  function recOmitidos(grupo) {
    var o = {};
    grupo.forEach(function (x) { (x.omitidos || []).forEach(function (m) { o[m] = true; }); });
    return Object.keys(o).sort();
  }

  // Valor del mes siguiente: en los variables, lo último que se pagó (como estimado);
  // en los fijos, el valor fijo (montoBase), aunque este mes se haya pagado distinto.
  function recMontoSiguiente(p) {
    if (p.variable) return Number(p.monto) || 0;
    return Number(p.montoBase) || Number(p.monto) || 0;
  }

  // El pago de la serie de `p` con fecha límite `fecha` (otro mes), listo para guardar.
  function recSiguiente(p, fecha, omitidos) {
    var serie = recSerie(p);
    var dia = p.dia || recPartes(recBase(p))[2];
    var n = {
      id: serie + '-' + recMes(fecha), serie: serie, concepto: p.concepto, monto: recMontoSiguiente(p), fecha: fecha,
      dia: dia, recurrente: true, pagado: false, pagadoEl: '',
      avisos: p.avisos == null ? '3,1,0' : p.avisos, categoria: p.categoria || 'Otros', variable: !!p.variable,
      automatico: true,
    };
    if (p.montoBase) n.montoBase = Number(p.montoBase);
    if (p.notas) n.notas = p.notas;
    if (p.referencia) n.referencia = p.referencia;
    if (p.hasta) n.hasta = p.hasta;
    if (p.fechaCargo) {
      var meses = (recPartes(fecha)[0] - recPartes(recBase(p))[0]) * 12 + recPartes(fecha)[1] - recPartes(recBase(p))[1];
      n.diaCargo = p.diaCargo || recPartes(p.fechaCargo)[2];
      n.fechaCargo = recSumarMeses(p.fechaCargo, meses, n.diaCargo);
    }
    if (omitidos && omitidos.length) n.omitidos = omitidos.slice();
    return n;
  }

  // Agrupa los pagos mensuales por serie. Devuelve [{ serie, grupo, plantilla }].
  function recSeries(pagos) {
    var porSerie = {}, orden = [];
    (pagos || []).forEach(function (p) {
      if (!recEsMensual(p)) return;
      var s = recSerie(p);
      if (!porSerie[s]) { porSerie[s] = []; orden.push(s); }
      porSerie[s].push(p);
    });
    return orden.map(function (s) {
      var g = porSerie[s];
      var plantilla = g.reduce(function (a, b) { return String(recBase(b)) > String(recBase(a)) ? b : a; });
      return { serie: s, grupo: g, plantilla: plantilla };
    });
  }

  /**
   * Pagos mensuales que faltan por crear hoy.
   * @param {Array} pagos todos los pagos
   * @param {string} hoy 'AAAA-MM-DD'
   * @return {Array} pagos nuevos (aún no guardados)
   */
  function recFaltantes(pagos, hoy) {
    var limite = recSumarMeses(hoy, 1);
    var desde = recMes(hoy);
    var nuevos = [];
    recSeries(pagos).forEach(function (s) {
      var p = s.plantilla;
      if (!p.recurrente) return;
      var omitidos = recOmitidos(s.grupo);
      var hay = {};
      s.grupo.forEach(function (x) { hay[recMes(recBase(x))] = true; });
      var dia = p.dia || recPartes(recBase(p))[2];
      var creados = 0;
      for (var k = 1; k <= 600 && creados < MAX_POR_SERIE; k++) {
        var f = recSumarMeses(recBase(p), k, dia);
        if (f > limite) break;
        var m = recMes(f);
        if (m < desde || hay[m] || omitidos.indexOf(m) >= 0) continue;
        if (p.hasta && m > recMes(p.hasta)) break;
        nuevos.push(recSiguiente(p, f, omitidos));
        hay[m] = true;
        creados++;
      }
    });
    return nuevos;
  }

  // --- fin: copiado en apps-script/Code.gs ---

  var api = { base: recBase, faltantes: recFaltantes, siguiente: recSiguiente, series: recSeries, omitidos: recOmitidos, sumarMeses: recSumarMeses, esMensual: recEsMensual, montoSiguiente: recMontoSiguiente };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.Recurrentes = api;
})(typeof window !== 'undefined' ? window : this);
