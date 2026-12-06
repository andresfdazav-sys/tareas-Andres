// Quincenas y festivos de Colombia (sin dependencias).
// La quincena llega el día hábil ANTERIOR si su día cae en sábado, domingo o festivo.
// Este mismo código está copiado en apps-script/Code.gs (las pruebas revisan que den igual).
(function (raiz) {
  'use strict';

  var cacheFestivos = {};

  // Domingo de Pascua (algoritmo de Meeus/Jones/Butcher).
  function pascua(a) {
    var b = a % 19, c = Math.floor(a / 100), d = a % 100, e = Math.floor(c / 4), f = c % 4;
    var g = Math.floor((c + 8) / 25), h = Math.floor((c - g + 1) / 3), i = (19 * b + c - e - h + 15) % 30;
    var k = Math.floor(d / 4), l = d % 4, m = (32 + 2 * f + 2 * k - i - l) % 7, n = Math.floor((b + 11 * i + 22 * m) / 451);
    var mes = Math.floor((i + m - 7 * n + 114) / 31), dia = ((i + m - 7 * n + 114) % 31) + 1;
    return new Date(Date.UTC(a, mes - 1, dia));
  }
  function isoUTC(d) { return d.toISOString().slice(0, 10); }
  function siguienteLunes(d) { d.setUTCDate(d.getUTCDate() + (8 - d.getUTCDay()) % 7); return d; }

  // Festivos de Colombia (Ley 51 de 1983: varios se pasan al lunes siguiente).
  function festivosColombia(a) {
    if (cacheFestivos[a]) return cacheFestivos[a];
    var l = [];
    var fijo = function (m, d) { l.push(isoUTC(new Date(Date.UTC(a, m - 1, d)))); };
    var alLunes = function (m, d) { l.push(isoUTC(siguienteLunes(new Date(Date.UTC(a, m - 1, d))))); };
    var desdePascua = function (n) { var d = pascua(a); d.setUTCDate(d.getUTCDate() + n); l.push(isoUTC(d)); };
    fijo(1, 1); fijo(5, 1); fijo(7, 20); fijo(8, 7); fijo(12, 8); fijo(12, 25);
    alLunes(1, 6); alLunes(3, 19); alLunes(6, 29); alLunes(8, 15); alLunes(10, 12); alLunes(11, 1); alLunes(11, 11);
    desdePascua(-3); desdePascua(-2); // Jueves y Viernes Santo
    desdePascua(43); desdePascua(64); desdePascua(71); // Ascensión, Corpus Christi y Sagrado Corazón (ya en lunes)
    cacheFestivos[a] = l.sort();
    return cacheFestivos[a];
  }
  function esHabil(iso) {
    var d = new Date(iso + 'T00:00:00Z'), w = d.getUTCDay();
    return w !== 0 && w !== 6 && festivosColombia(d.getUTCFullYear()).indexOf(iso) < 0;
  }

  // Fecha real de la quincena de un mes (mes de 1 a 12). Día 30 o 31 en febrero = último día.
  function fechaQuincena(a, mes, dia) {
    var ultimo = new Date(Date.UTC(a, mes, 0)).getUTCDate();
    var d = new Date(Date.UTC(a, mes - 1, Math.min(dia, ultimo)));
    while (!esHabil(isoUTC(d))) d.setUTCDate(d.getUTCDate() - 1);
    return isoUTC(d);
  }
  function diasValidos(dias) {
    var l = (dias || []).map(Number).filter(function (x) { return x >= 1 && x <= 31; });
    return l.length ? l : [15, 30];
  }
  // Quincenas de los meses alrededor de una fecha, ordenadas.
  function quincenasCerca(iso, dias) {
    var p = iso.split('-').map(Number), r = [];
    for (var k = -2; k <= 2; k++) {
      var d = new Date(Date.UTC(p[0], p[1] - 1 + k, 1));
      diasValidos(dias).forEach(function (dia) { r.push(fechaQuincena(d.getUTCFullYear(), d.getUTCMonth() + 1, dia)); });
    }
    return r.filter(function (x, i) { return r.indexOf(x) === i; }).sort();
  }
  function esQuincena(iso, dias) { return quincenasCerca(iso, dias).indexOf(iso) >= 0; }
  // Primera quincena después de la fecha (sin contarla).
  function quincenaSiguiente(iso, dias) { return quincenasCerca(iso, dias).filter(function (x) { return x > iso; })[0]; }
  // Última quincena en la fecha o antes: es la quincena "con la que se paga" algo que vence ese día.
  function quincenaDe(iso, dias) { var l = quincenasCerca(iso, dias).filter(function (x) { return x <= iso; }); return l[l.length - 1]; }

  var Q = { festivosColombia: festivosColombia, fechaQuincena: fechaQuincena, esQuincena: esQuincena, quincenaSiguiente: quincenaSiguiente, quincenaDe: quincenaDe, diasValidos: diasValidos };
  if (typeof module !== 'undefined' && module.exports) module.exports = Q;
  if (raiz) raiz.Q = Q;
})(typeof window !== 'undefined' ? window : null);
