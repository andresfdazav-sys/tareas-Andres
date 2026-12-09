// Plan para salir de deudas: simula mes a mes cómo bajan tus deudas (sin dependencias).
//
// Cada deuda trae su saldo (capital pendiente, o lo que falta si no tiene intereses), la tasa
// efectiva anual (0 si no se anotó) y lo que toca pagar cada mes según sus cuotas (cuotasMes[i],
// sin la fianza). Mes 0 = el mes actual.
//
// - modo 'base': pagas solo tus cuotas, como vas hoy.
// - modo 'plan': cada mes pones a deudas lo mismo (tus cuotas de hoy + el extra). Lo que sobra
//   (el extra y las cuotas de las deudas que ya terminaste) se abona a capital de la deuda que
//   va primero: la de mayor interés (avalancha) o la más pequeña (bola de nieve).
(function (raiz) {
  'use strict';

  const MAX_MESES = 600;

  function ordenar(deudas, metodo) {
    const l = deudas.slice();
    if (metodo === 'bola') l.sort((a, b) => a.saldo - b.saldo || b.tasaEA - a.tasaEA);
    else l.sort((a, b) => b.tasaEA - a.tasaEA || a.saldo - b.saldo);
    return l.map((d) => d.id);
  }

  // Cuota mensual "de hoy" de cada deuda: la que le toca en el primer mes con cuota.
  function cuotaTipica(d) {
    const c = (d.cuotasMes || []).find((v) => v > 0);
    return c || 0;
  }

  function simular(deudas, op) {
    op = op || {};
    const plan = op.modo === 'plan';
    const extra = plan ? Math.max(0, Number(op.extra) || 0) : 0;
    const orden = ordenar(deudas, op.metodo);
    const est = {};
    deudas.forEach((d) => {
      est[d.id] = { d, saldo: Math.max(0, Number(d.saldo) || 0), r: Math.pow(1 + (Number(d.tasaEA) || 0) / 100, 1 / 12) - 1, interes: 0, finMes: null, primerPago: 0 };
      if (est[d.id].saldo <= 0.5) est[d.id].finMes = -1;
    });
    const presupuesto = deudas.reduce((s, d) => s + cuotaTipica(d), 0) + extra;
    let interes = 0, pagado = 0, ultimoMes = -1;
    let mes = 0;
    for (; mes < MAX_MESES; mes++) {
      const activos = orden.map((id) => est[id]).filter((e) => e.finMes === null);
      if (!activos.length) break;
      let pagadoMes = 0, cuotasDelMes = 0;
      // 1) Intereses del mes y la cuota que toca en cada deuda.
      activos.forEach((e) => {
        const i = e.saldo * e.r;
        e.interes += i; interes += i;
        e.saldo += i;
        const cuotas = e.d.cuotasMes || [];
        let pago = mes < cuotas.length ? Number(cuotas[mes]) || 0 : e.saldo; // sin más cuotas: se paga lo que quede
        cuotasDelMes += pago;
        pago = Math.min(pago, e.saldo);
        e.saldo -= pago; pagadoMes += pago;
        if (mes === 0) e.primerPago += pago;
      });
      // 2) Lo que sobra del presupuesto va a la deuda que va primero.
      if (plan) {
        let sobra = Math.max(mes === 0 ? cuotasDelMes + extra : presupuesto, pagadoMes) - pagadoMes;
        for (const e of activos) {
          if (sobra <= 0.5) break;
          if (e.saldo <= 0.5) continue;
          const abono = Math.min(sobra, e.saldo);
          e.saldo -= abono; sobra -= abono; pagadoMes += abono;
          if (mes === 0) e.primerPago += abono;
        }
      }
      pagado += pagadoMes;
      activos.forEach((e) => { if (e.saldo <= 0.5) { e.saldo = 0; e.finMes = mes; } });
      if (pagadoMes > 0.5) ultimoMes = mes;
    }
    const porDeuda = {};
    orden.forEach((id) => { const e = est[id]; porDeuda[id] = { finMes: e.finMes, interes: Math.round(e.interes), primerPago: Math.round(e.primerPago) }; });
    return {
      orden, porDeuda, presupuesto: Math.round(presupuesto),
      finMes: ultimoMes, interes: Math.round(interes), pagado: Math.round(pagado),
      termina: mes < MAX_MESES,
    };
  }

  // Compara los dos métodos con el extra dado y con no hacer nada distinto.
  function comparar(deudas, extra) {
    return {
      base: simular(deudas, { modo: 'base' }),
      avalancha: simular(deudas, { modo: 'plan', metodo: 'avalancha', extra }),
      bola: simular(deudas, { modo: 'plan', metodo: 'bola', extra }),
    };
  }

  const api = { simular, comparar, ordenar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.Deudas = api;
})(typeof window !== 'undefined' ? window : this);
