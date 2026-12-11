// Pagos agrupados por entidad: lo que se le paga a una misma entidad (Falabella, Nequi, Addi,
// una tarjeta…) se muestra como un solo pago, porque se paga todo junto. Adentro quedan los
// conceptos (cada compra, cuota u "otros cargos del extracto").
//
// Solo se agrupan las cuotas de compras y préstamos (tienen `plan` y `contraparte`) y los
// "otros cargos" de una tarjeta (`tjAjuste`). Los recibos (servicios), plataformas y demás
// pagos sueltos siguen cada uno por su lado. Las cuotas que te pagan a ti (cobros) tampoco.
//
// Escrito en ES5 a propósito: el mismo código va copiado en apps-script/Code.gs para que el
// correo y las notificaciones agrupen igual. La prueba compara que sea idéntico.
(function (raiz) {
  'use strict';

  // --- inicio: copiado en apps-script/Code.gs ---
  // Nombre de la entidad a la que se paga, o '' si el pago va solo.
  function entNombre(p) {
    if (!p || p.tipo === 'cobro') return '';
    if (p.tjAjuste) return String(p.tjAjuste).trim();
    if (p.plan && p.contraparte) return String(p.contraparte).trim();
    return '';
  }
  // Clave para comparar nombres: sin mayúsculas, tildes ni espacios de más.
  function entClave(nombre) {
    var s = String(nombre || '').trim().toLowerCase().replace(/\s+/g, ' ');
    var tildes = { 'á': 'a', 'é': 'e', 'í': 'i', 'ó': 'o', 'ú': 'u', 'ü': 'u' };
    return s.replace(/[áéíóúü]/g, function (c) { return tildes[c]; });
  }
  // Agrupa una lista (ya ordenada) conservando el orden: cada grupo queda donde aparece su
  // primer pago. Devuelve [{ clave, nombre, l: [pagos], monto, fecha (la más temprana) }];
  // los pagos sueltos son grupos de uno con clave ''.
  function entAgrupar(lista) {
    var grupos = [], porClave = {};
    (lista || []).forEach(function (p) {
      var nombre = entNombre(p), clave = entClave(nombre), g = clave ? porClave[clave] : null;
      if (!g) {
        g = { clave: clave, nombre: nombre, l: [], monto: 0, fecha: '' };
        grupos.push(g);
        if (clave) porClave[clave] = g;
      }
      g.l.push(p);
      g.monto += Number(p.monto) || 0;
      var f = String(p.fecha || '').slice(0, 10);
      if (f && (!g.fecha || f < g.fecha)) g.fecha = f;
    });
    return grupos;
  }
  // --- fin: copiado en apps-script/Code.gs ---

  var api = { nombre: entNombre, clave: entClave, agrupar: entAgrupar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.Entidades = api;
})(typeof window !== 'undefined' ? window : this);
