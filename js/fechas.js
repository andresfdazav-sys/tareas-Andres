// Utilidades de fechas, dinero y urgencia (sin dependencias).
(function () {
  'use strict';

  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

  const pad = (n) => String(n).padStart(2, '0');

  // Las fechas se guardan como texto 'AAAA-MM-DD' en hora local.
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function hoyIso() { return iso(new Date()); }
  function aFecha(s) {
    const [a, m, d] = String(s).split('-').map(Number);
    return new Date(a, (m || 1) - 1, d || 1);
  }
  function diasHasta(s, desde) {
    const a = aFecha(s), b = aFecha(desde || hoyIso());
    return Math.round((a - b) / 86400000);
  }
  function sumarDias(s, n) { const d = aFecha(s); d.setDate(d.getDate() + n); return iso(d); }
  // Suma meses conservando el día original (31 → último día del mes si no existe).
  function sumarMeses(s, n, diaPreferido) {
    const d = aFecha(s);
    const dia = diaPreferido || d.getDate();
    const base = new Date(d.getFullYear(), d.getMonth() + n, 1);
    const ultimo = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
    base.setDate(Math.min(dia, ultimo));
    return iso(base);
  }
  function corta(s) { const d = aFecha(s); return d.getDate() + ' ' + MESES_CORTOS[d.getMonth()]; }
  function larga(s) {
    const d = aFecha(s);
    const t = DIAS[d.getDay()] + ', ' + d.getDate() + ' de ' + MESES[d.getMonth()];
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  function mesAnio(a, m) { const t = MESES[m] + ' ' + a; return t.charAt(0).toUpperCase() + t.slice(1); }
  function nombreMes(m) { const t = MESES[m]; return t.charAt(0).toUpperCase() + t.slice(1); }
  function aTextoUsuario(s) { const d = aFecha(s); return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear(); }

  function dinero(n) {
    const v = Math.round(Number(n) || 0);
    // Espacio que no se parte: el "$" nunca queda solo al final de una línea.
    return '$\u00A0' + v.toLocaleString('es-CO', { maximumFractionDigits: 0 }).replace(/,/g, '.');
  }
  function leerMonto(txt) { return Number(String(txt).replace(/[^\d]/g, '')) || 0; }

  // Urgencia por color: rojo vencida/hoy, naranja 1–3 días, azul con tiempo, verde hecho/pagado.
  function urgencia(fecha, hecho) {
    if (hecho) return 'ok';
    if (!fecha) return 'tiempo';
    const d = diasHasta(fecha);
    if (d <= 0) return 'urgente';
    if (d <= 3) return 'pronto';
    return 'tiempo';
  }
  function etiquetaPlazo(fecha) {
    const d = diasHasta(fecha);
    if (d < -1) return 'Vencida ' + -d + ' días';
    if (d === -1) return 'Vencida ayer';
    if (d === 0) return 'Vence hoy';
    if (d === 1) return 'Mañana';
    if (d <= 3) return 'En ' + d + ' días';
    return corta(fecha);
  }

  window.F = {
    iso, hoyIso, aFecha, diasHasta, sumarDias, sumarMeses, corta, larga, mesAnio, nombreMes,
    aTextoUsuario, dinero, leerMonto, urgencia, etiquetaPlazo, MESES,
  };
})();
