// Datos de la app: se guardan en el teléfono/PC (localStorage) y se
// sincronizan con la Hoja de Google a través del Apps Script.
(function () {
  'use strict';

  const LS = { datos: 'mt.datos', cola: 'mt.cola', cfg: 'mt.cfg', sync: 'mt.ultimoSync' };

  function leer(clave, porDefecto) {
    try {
      const v = localStorage.getItem(clave);
      return v ? JSON.parse(v) : porDefecto;
    } catch (e) {
      return porDefecto;
    }
  }
  function escribir(clave, valor) {
    try { localStorage.setItem(clave, JSON.stringify(valor)); } catch (e) { /* sin espacio o bloqueado */ }
  }

  const estado = {
    datos: leer(LS.datos, { tareas: [], pagos: [] }),
    cola: leer(LS.cola, []),
    cfg: Object.assign({ apiUrl: '', token: '', nombre: '' }, leer(LS.cfg, {})),
    ultimoSync: leer(LS.sync, null),
    sincronizando: false,
    error: null,
  };
  if (!Array.isArray(estado.datos.tareas)) estado.datos.tareas = [];
  if (!Array.isArray(estado.datos.pagos)) estado.datos.pagos = [];

  const oyentes = new Set();
  function avisar() { oyentes.forEach((fn) => fn()); }

  function guardarLocal() {
    escribir(LS.datos, estado.datos);
    escribir(LS.cola, estado.cola);
  }

  function nuevoId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function lista(tipo) { return tipo === 'tarea' ? estado.datos.tareas : estado.datos.pagos; }

  function upsert(tipo, item) {
    item.actualizado = new Date().toISOString();
    const arr = lista(tipo);
    const i = arr.findIndex((x) => x.id === item.id);
    if (i >= 0) arr[i] = item; else arr.push(item);
    encolar({ action: 'upsert', tipo, item });
  }

  function eliminar(tipo, id) {
    const arr = lista(tipo);
    const i = arr.findIndex((x) => x.id === id);
    if (i >= 0) arr.splice(i, 1);
    encolar({ action: 'delete', tipo, id });
  }

  function encolar(op) {
    // Si ya hay una operación pendiente para el mismo elemento, la reemplazamos.
    const id = op.item ? op.item.id : op.id;
    estado.cola = estado.cola.filter((o) => !(o.tipo === op.tipo && (o.item ? o.item.id : o.id) === id));
    estado.cola.push(op);
    guardarLocal();
    avisar();
    programarSync();
  }

  let temporizador = null;
  function programarSync() {
    clearTimeout(temporizador);
    temporizador = setTimeout(sincronizar, 800);
  }

  function conectado() { return !!(estado.cfg.apiUrl && estado.cfg.token); }

  async function llamarApi(cuerpo, cfg) {
    const c = cfg || estado.cfg;
    // text/plain evita la verificación CORS previa, que Apps Script no admite.
    const r = await fetch(c.apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({ token: c.token }, cuerpo)),
      redirect: 'follow',
    });
    if (!r.ok) throw new Error('El servidor respondió ' + r.status);
    let j;
    try { j = await r.json(); } catch (e) {
      throw new Error('Respuesta inesperada. Revisa que la URL termine en /exec y que el acceso sea "Cualquier persona".');
    }
    if (!j.ok) throw new Error(j.error || 'Error desconocido');
    return j;
  }

  async function sincronizar() {
    if (!conectado() || estado.sincronizando) return;
    if (!navigator.onLine) { estado.error = 'Sin conexión. Los cambios se guardan y se envían al volver.'; avisar(); return; }
    estado.sincronizando = true;
    avisar();
    const enviadas = estado.cola.slice();
    try {
      const j = await llamarApi({ action: 'sync', ops: enviadas });
      // Quitamos de la cola solo lo que se envió (pudo llegar algo nuevo mientras tanto).
      estado.cola = estado.cola.filter((o) => !enviadas.includes(o));
      const pendientes = new Set(estado.cola.map((o) => o.tipo + ':' + (o.item ? o.item.id : o.id)));
      const fusionar = (tipo, remotos, locales) => {
        const conservar = locales.filter((x) => pendientes.has(tipo + ':' + x.id));
        const ids = new Set(conservar.map((x) => x.id));
        const borrados = new Set(estado.cola.filter((o) => o.action === 'delete' && o.tipo === tipo).map((o) => o.id));
        return conservar.concat(remotos.filter((x) => !ids.has(x.id) && !borrados.has(x.id)));
      };
      estado.datos = {
        tareas: fusionar('tarea', j.tareas || [], estado.datos.tareas),
        pagos: fusionar('pago', j.pagos || [], estado.datos.pagos),
      };
      estado.ultimoSync = new Date().toISOString();
      escribir(LS.sync, estado.ultimoSync);
      estado.error = null;
      guardarLocal();
    } catch (e) {
      estado.error = 'No se pudo sincronizar: ' + e.message;
    } finally {
      estado.sincronizando = false;
      avisar();
      if (estado.cola.length && !estado.error) programarSync();
    }
  }

  function guardarCfg(cfg) {
    estado.cfg = Object.assign({}, estado.cfg, cfg);
    escribir(LS.cfg, estado.cfg);
    avisar();
  }

  async function probarConexion(cfg) {
    const j = await llamarApi({ action: 'ping' }, cfg);
    return j;
  }

  window.addEventListener('online', () => { estado.error = null; sincronizar(); });

  window.Store = {
    estado, upsert, eliminar, sincronizar, guardarCfg, probarConexion, conectado, nuevoId,
    alCambiar(fn) { oyentes.add(fn); return () => oyentes.delete(fn); },
    reemplazarTodo(datos) {
      estado.datos = { tareas: datos.tareas || [], pagos: datos.pagos || [] };
      estado.datos.tareas.forEach((t) => estado.cola.push({ action: 'upsert', tipo: 'tarea', item: t }));
      estado.datos.pagos.forEach((p) => estado.cola.push({ action: 'upsert', tipo: 'pago', item: p }));
      guardarLocal(); avisar(); programarSync();
    },
  };
})();
