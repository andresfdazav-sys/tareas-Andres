// Datos de la app.
//
// Con Firebase configurado (js/firebase-config.js), los datos viven en tu cuenta:
// entras con Google y Firestore los sincroniza al instante entre el celular, la tablet
// y el PC. También funciona sin conexión: los cambios se guardan en el dispositivo y
// se envían solos al volver la señal.
//
// Sin Firebase configurado, la app funciona en "modo local" (solo en este navegador).
(function () {
  'use strict';

  // Versión de Firebase que se carga desde el sitio oficial de Google (gstatic).
  const SDK = 'https://www.gstatic.com/firebasejs/13.2.0/';

  const LS = { datos: 'mt.datos', cola: 'mt.cola', cfg: 'mt.cfg', migrado: 'mt.migrado.', categorias: 'mt.categorias', quincenas: 'mt.quincenas', tarjetas: 'mt.tarjetas', personasPago: 'mt.personasPago' };
  const COLECCION = { tarea: 'tareas', pago: 'pagos' };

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
  function datosLocales() {
    const d = leer(LS.datos, null) || {};
    return { tareas: Array.isArray(d.tareas) ? d.tareas : [], pagos: Array.isArray(d.pagos) ? d.pagos : [] };
  }

  const cfgFb = window.FIREBASE_CONFIG;
  const configurado = !!(cfgFb && cfgFb.apiKey && cfgFb.projectId && !/PEGA/i.test(String(cfgFb.apiKey)));

  const estado = {
    // 'local' = sin Firebase · 'cargando' = revisando la sesión · 'fuera' = falta entrar · 'dentro' = con cuenta
    sesion: configurado ? 'cargando' : 'local',
    datos: configurado ? { tareas: [], pagos: [] } : datosLocales(),
    cfg: Object.assign({ nombre: '' }, leer(LS.cfg, {})),
    // Categorías de pagos que Andrés configuró en Ajustes (null = aún no las ha tocado: se usan las sugeridas).
    categorias: configurado ? null : leer(LS.categorias, null),
    // Días en que llega la quincena (null = los de siempre: 15 y 30).
    diasQuincena: configurado ? null : leer(LS.quincenas, null),
    // Tarjetas de crédito: [{ nombre, cupo, diaPago, extractos: { 'AAAA-MM': { minimo } } }].
    tarjetas: configurado ? [] : leer(LS.tarjetas, []),
    // Cuándo les pagan a otras personas (para sus cuotas): [{ nombre, dias: [5, 20] }] (un día = cada mes).
    personasPago: configurado ? [] : leer(LS.personasPago, []),
    usuario: null,
    cargado: !configurado, // ya llegaron los datos de la cuenta
    pendientes: false, // hay cambios guardados en el dispositivo que aún no llegan a la nube
    porEnviar: 0, // cuántas tareas/pagos cambiados sin señal esperan para subir a la nube
    sinConexion: typeof navigator !== 'undefined' && navigator.onLine === false,
    ultimoSync: null,
    error: null,
    entrando: false,
  };

  const oyentes = new Set();
  const oyentesMensaje = new Set();
  function avisar() { oyentes.forEach((fn) => fn()); }
  function mensaje(texto) { oyentesMensaje.forEach((fn) => fn(texto)); }

  function nuevoId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
  function lista(tipo) { return tipo === 'tarea' ? estado.datos.tareas : estado.datos.pagos; }
  // Firestore no acepta valores "undefined": los quitamos con una copia JSON.
  function limpio(item) { return JSON.parse(JSON.stringify(item)); }

  // ---------------------------------------------------------------------------
  // Cambios hechos en la app
  // ---------------------------------------------------------------------------

  // Muchos cambios de una vez (p. ej. al subir un extracto): un solo lote en la nube y un solo redibujo.
  function upsertVarios(tipo, items) {
    const arr = lista(tipo);
    const ahora = new Date().toISOString();
    items.forEach((item) => {
      item.actualizado = ahora;
      const i = arr.findIndex((x) => x.id === item.id);
      if (i >= 0) arr[i] = item; else arr.push(item);
    });
    if (nube.uid) {
      const { doc, writeBatch } = nube.fs;
      for (let i = 0; i < items.length; i += 400) {
        const lote = writeBatch(nube.db);
        items.slice(i, i + 400).forEach((item) => lote.set(doc(nube.db, 'usuarios', nube.uid, COLECCION[tipo], String(item.id)), limpio(item)));
        lote.commit().catch(errorEscritura);
      }
    } else {
      escribir(LS.datos, estado.datos);
    }
    avisar();
  }
  function upsert(tipo, item) {
    item.actualizado = new Date().toISOString();
    const arr = lista(tipo);
    const i = arr.findIndex((x) => x.id === item.id);
    if (i >= 0) arr[i] = item; else arr.push(item);
    if (nube.uid) {
      const { doc, setDoc } = nube.fs;
      setDoc(doc(nube.db, 'usuarios', nube.uid, COLECCION[tipo], String(item.id)), limpio(item)).catch(errorEscritura);
    } else {
      escribir(LS.datos, estado.datos);
    }
    avisar();
  }

  function eliminar(tipo, id) {
    const arr = lista(tipo);
    const i = arr.findIndex((x) => x.id === id);
    if (i >= 0) arr.splice(i, 1);
    if (nube.uid) {
      const { doc, deleteDoc } = nube.fs;
      deleteDoc(doc(nube.db, 'usuarios', nube.uid, COLECCION[tipo], String(id))).catch(errorEscritura);
    } else {
      escribir(LS.datos, estado.datos);
    }
    avisar();
  }

  function errorEscritura(e) {
    estado.error = e && e.code === 'permission-denied'
      ? 'Firebase no dejó guardar el cambio. Revisa las reglas de Firestore (paso 4 de la guía).'
      : 'No se pudo guardar en la nube: ' + (e && e.message ? e.message : e);
    avisar();
  }

  // Restaurar una copia (archivo .json descargado desde Ajustes).
  async function reemplazarTodo(datos) {
    const tareas = (datos.tareas || []).filter((x) => x && x.id);
    const pagos = (datos.pagos || []).filter((x) => x && x.id);
    if (!nube.uid) {
      estado.datos = { tareas, pagos };
      escribir(LS.datos, estado.datos);
      avisar();
      return;
    }
    // Sin señal, Firestore guarda el lote en el dispositivo pero no confirma hasta volver a la red:
    // no esperamos, así la app no se queda pegada.
    await escribirLote(tareas.map((x) => ['tarea', x]).concat(pagos.map((x) => ['pago', x])), !estado.sinConexion);
  }

  async function escribirLote(pares, esperar = true) {
    const { doc, writeBatch } = nube.fs;
    // Firestore admite hasta 500 escrituras por lote.
    for (let i = 0; i < pares.length; i += 400) {
      const lote = writeBatch(nube.db);
      pares.slice(i, i + 400).forEach(([tipo, item]) => {
        lote.set(doc(nube.db, 'usuarios', nube.uid, COLECCION[tipo], String(item.id)), limpio(item));
      });
      const p = lote.commit();
      if (esperar) await p; else p.catch(errorEscritura);
    }
  }

  // Lista de categorías de pagos: en la cuenta (documento usuarios/{uid}) para verla igual en todos los dispositivos.
  function guardarCategorias(listaCats) {
    estado.categorias = listaCats.slice();
    guardarPerfil({ categoriasPagos: estado.categorias }, LS.categorias, estado.categorias);
  }
  function guardarQuincenas(dias) {
    estado.diasQuincena = dias.slice();
    guardarPerfil({ diasQuincena: estado.diasQuincena }, LS.quincenas, estado.diasQuincena);
  }
  function guardarPersonasPago(lista) {
    estado.personasPago = lista.slice();
    guardarPerfil({ personasPago: estado.personasPago }, LS.personasPago, estado.personasPago);
  }
  // La lista va entera (un arreglo) para que borrar una tarjeta también se borre en la nube.
  function guardarTarjetas(lista) {
    estado.tarjetas = lista.slice();
    guardarPerfil({ tarjetas: estado.tarjetas }, LS.tarjetas, estado.tarjetas);
  }
  // Datos de la persona (no de un pago o tarea): van en usuarios/{uid}, o en el dispositivo en modo local.
  function guardarPerfil(campos, claveLocal, valorLocal) {
    if (nube.uid) {
      const { doc, setDoc } = nube.fs;
      setDoc(doc(nube.db, 'usuarios', nube.uid), campos, { merge: true }).catch(errorEscritura);
    } else {
      escribir(claveLocal, valorLocal);
    }
    avisar();
  }

  function guardarCfg(cfg) {
    estado.cfg = Object.assign({}, estado.cfg, cfg);
    escribir(LS.cfg, estado.cfg);
    avisar();
  }

  // ---------------------------------------------------------------------------
  // Firebase: sesión con Google y sincronización en tiempo real
  // ---------------------------------------------------------------------------

  const nube = { app: null, auth: null, db: null, fs: null, au: null, uid: null, cancelar: [], instantaneas: {} };

  async function iniciarNube() {
    let appM, authM, fsM;
    try {
      [appM, authM, fsM] = await Promise.all([
        import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js'), import(SDK + 'firebase-firestore.js'),
      ]);
    } catch (e) {
      estado.sesion = 'fuera';
      estado.error = 'No se pudo cargar Firebase. Revisa tu conexión a internet: la app vuelve a intentarlo sola cuando regrese la señal.';
      avisar();
      return;
    }
    const app = appM.initializeApp(cfgFb);
    const auth = authM.getAuth(app);
    auth.languageCode = 'es';
    let db;
    try {
      // Guarda los datos en el dispositivo para abrir la app y editar sin conexión.
      db = fsM.initializeFirestore(app, { localCache: fsM.persistentLocalCache({ tabManager: fsM.persistentMultipleTabManager() }) });
    } catch (e) {
      db = fsM.getFirestore(app);
    }
    if (cfgFb.emulador) { // solo para pruebas en el PC
      authM.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
      fsM.connectFirestoreEmulator(db, '127.0.0.1', 8080);
    }
    Object.assign(nube, { app, auth, db, fs: fsM, au: authM });

    authM.getRedirectResult(auth).catch((e) => { estado.error = textoErrorEntrada(e); avisar(); });
    authM.onAuthStateChanged(auth, (u) => {
      nube.cancelar.forEach((fn) => fn());
      nube.cancelar = [];
      nube.instantaneas = {};
      if (!u) {
        nube.uid = null;
        Object.assign(estado, { sesion: 'fuera', usuario: null, datos: { tareas: [], pagos: [] }, categorias: null, diasQuincena: null, tarjetas: [], personasPago: [], cargado: false, pendientes: false });
        avisar();
        return;
      }
      nube.uid = u.uid;
      Object.assign(estado, {
        sesion: 'dentro', error: null, cargado: false,
        usuario: { uid: u.uid, correo: u.email || '', nombre: u.displayName || '', foto: u.photoURL || '' },
      });
      // El documento del usuario guarda su correo: el aviso diario lo usa para saber a quién escribir.
      fsM.setDoc(fsM.doc(db, 'usuarios', u.uid), { correo: u.email || '', nombre: u.displayName || '', ultimaEntrada: new Date().toISOString() }, { merge: true })
        .catch(errorEscritura);
      escuchar('tarea');
      escuchar('pago');
      escucharPerfil();
      avisar();
      migrarLocal(false);
      renovarPush();
    });
  }

  function escucharPerfil() {
    const { doc, onSnapshot } = nube.fs;
    const uid = nube.uid;
    const cancelar = onSnapshot(doc(nube.db, 'usuarios', uid), (snap) => {
      if (nube.uid !== uid) return;
      const d = snap.exists() ? snap.data() : {};
      estado.categorias = Array.isArray(d.categoriasPagos) ? d.categoriasPagos : null;
      estado.diasQuincena = Array.isArray(d.diasQuincena) ? d.diasQuincena : null;
      estado.tarjetas = Array.isArray(d.tarjetas) ? d.tarjetas : [];
      estado.personasPago = Array.isArray(d.personasPago) ? d.personasPago : [];
      avisar();
    }, () => { /* sin perfil: se usan las categorías sugeridas */ });
    nube.cancelar.push(cancelar);
  }

  function escuchar(tipo) {
    const { collection, onSnapshot } = nube.fs;
    const uid = nube.uid;
    const cancelar = onSnapshot(collection(nube.db, 'usuarios', uid, COLECCION[tipo]), { includeMetadataChanges: true }, (snap) => {
      if (nube.uid !== uid) return;
      const items = snap.docs.map((d) => Object.assign({}, d.data(), { id: d.id }));
      if (tipo === 'tarea') estado.datos.tareas = items; else estado.datos.pagos = items;
      // Cuántos documentos cambiaste sin señal y siguen esperando (lo borrado ya no aparece: cuenta como 1).
      const nPend = snap.docs.filter((d) => d.metadata.hasPendingWrites).length || (snap.metadata.hasPendingWrites ? 1 : 0);
      nube.instantaneas[tipo] = { pendientes: snap.metadata.hasPendingWrites, cache: snap.metadata.fromCache, n: nPend };
      recalcularRed();
      if (estado.cargado && !estado.sinConexion) revisarMigracionPendiente();
    }, (e) => {
      estado.error = e && e.code === 'permission-denied'
        ? 'Firebase no deja leer tus datos. Revisa las reglas de Firestore (paso 4 de la guía).'
        : 'Error al leer tus datos: ' + (e && e.message ? e.message : e);
      avisar();
    });
    nube.cancelar.push(cancelar);
  }

  // Estado de la conexión: sin señal según el teléfono, o Firestore aún sin respuesta del servidor.
  let hechosSinRed = 0; // cambios que esperaron a la señal (para avisar cuando lleguen a la nube)
  function recalcularRed() {
    const ins = Object.values(nube.instantaneas);
    estado.cargado = ins.length === 2;
    estado.pendientes = ins.some((x) => x.pendientes);
    estado.porEnviar = ins.reduce((t, x) => t + (x.n || 0), 0);
    estado.sinConexion = navigator.onLine === false || ins.some((x) => x.cache);
    if (estado.sinConexion) hechosSinRed = Math.max(hechosSinRed, estado.porEnviar);
    if (estado.cargado && !estado.pendientes && !estado.sinConexion) {
      estado.ultimoSync = new Date().toISOString();
      if (hechosSinRed) mensaje(hechosSinRed === 1 ? 'Listo: el cambio que hiciste sin señal ya está en la nube' : 'Listo: los ' + hechosSinRed + ' cambios que hiciste sin señal ya están en la nube');
      hechosSinRed = 0;
    }
    avisar();
  }

  function textoErrorEntrada(e) {
    const c = (e && e.code) || '';
    if (c === 'auth/unauthorized-domain') return 'Este sitio aún no está autorizado en Firebase. Agrega el dominio en Authentication ▸ Configuración ▸ Dominios autorizados (paso 3 de la guía).';
    if (c === 'auth/operation-not-allowed') return 'Falta activar «Google» como método de acceso en Firebase (paso 3 de la guía).';
    if (c === 'auth/network-request-failed') return 'Sin conexión a internet. Conéctate para entrar la primera vez.';
    if (c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request') return null;
    return 'No se pudo entrar: ' + (e && e.message ? e.message : e);
  }

  async function entrar() {
    if (!nube.auth) return;
    const { GoogleAuthProvider, signInWithPopup, signInWithRedirect } = nube.au;
    const proveedor = new GoogleAuthProvider();
    proveedor.setCustomParameters({ prompt: 'select_account' });
    estado.entrando = true;
    estado.error = null;
    avisar();
    try {
      await signInWithPopup(nube.auth, proveedor);
    } catch (e) {
      const c = (e && e.code) || '';
      if (c === 'auth/popup-blocked' || c === 'auth/operation-not-supported-in-this-environment') {
        await signInWithRedirect(nube.auth, proveedor);
        return;
      }
      estado.error = textoErrorEntrada(e);
    } finally {
      estado.entrando = false;
      avisar();
    }
  }

  async function salir() {
    if (nube.auth) await nube.au.signOut(nube.auth);
  }

  // ---------------------------------------------------------------------------
  // Notificaciones push en este dispositivo (Firebase Cloud Messaging, gratis).
  // La app guarda el "token" del dispositivo en usuarios/{uid}.dispositivosPush y el
  // Apps Script de las 8 a. m. le envía ahí los mismos avisos del correo.
  // ---------------------------------------------------------------------------

  const VAPID = String(window.FCM_VAPID_KEY || '');
  const LS_PUSH = 'mt.push'; // { id, token } de este dispositivo cuando las notificaciones están activas

  function idDispositivo() {
    const p = leer(LS_PUSH, {});
    if (p.id) return p.id;
    const id = 'd' + nuevoId();
    escribir(LS_PUSH, { id });
    return id;
  }

  function nombreDispositivo() {
    const ua = navigator.userAgent || '';
    const so = /Android/i.test(ua) ? 'Android' : /iPhone|iPad|iPod/i.test(ua) ? 'iPhone/iPad' : /Windows/i.test(ua) ? 'Windows' : /Mac/i.test(ua) ? 'Mac' : /Linux/i.test(ua) ? 'Linux' : 'Otro';
    const nav = /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Navegador';
    return nav + ' en ' + so;
  }

  // 'sin-soporte' | 'instalar-iphone' | 'falta-clave' | 'sin-cuenta' | 'bloqueadas' | 'activas' | 'apagadas'
  function estadoPush() {
    const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent || '');
    const instalada = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
    if (!('serviceWorker' in navigator) || !('Notification' in window) || !('PushManager' in window)) {
      return ios && !instalada ? 'instalar-iphone' : 'sin-soporte';
    }
    if (!VAPID || /PEGA/i.test(VAPID)) return 'falta-clave';
    if (!nube.uid) return 'sin-cuenta';
    if (Notification.permission === 'denied') return 'bloqueadas';
    return Notification.permission === 'granted' && leer(LS_PUSH, {}).token ? 'activas' : 'apagadas';
  }

  let mensajeria = null;
  async function obtenerToken() {
    if (!mensajeria) {
      const mM = await import(SDK + 'firebase-messaging.js');
      mensajeria = { m: mM, msg: mM.getMessaging(nube.app) };
    }
    const reg = await navigator.serviceWorker.ready;
    const token = await mensajeria.m.getToken(mensajeria.msg, { vapidKey: VAPID, serviceWorkerRegistration: reg });
    if (!token) throw new Error('Firebase no entregó el código del dispositivo.');
    return token;
  }

  async function guardarToken(token) {
    const id = idDispositivo();
    escribir(LS_PUSH, { id, token });
    const { doc, setDoc } = nube.fs;
    await setDoc(doc(nube.db, 'usuarios', nube.uid), {
      dispositivosPush: { [id]: { token, nombre: nombreDispositivo(), actualizado: new Date().toISOString() } },
    }, { merge: true });
  }

  /** Pide permiso y registra este dispositivo. Devuelve el nuevo estado o lanza un error con texto para Andrés. */
  async function activarPush() {
    const ahora = estadoPush();
    if (!['apagadas', 'activas'].includes(ahora)) return ahora;
    const permiso = await Notification.requestPermission();
    if (permiso !== 'granted') { avisar(); return estadoPush(); }
    try {
      await guardarToken(await obtenerToken());
    } catch (e) {
      throw new Error('No se pudieron activar: ' + (e && e.message ? e.message : e));
    }
    avisar();
    return estadoPush();
  }

  async function desactivarPush() {
    const p = leer(LS_PUSH, {});
    escribir(LS_PUSH, { id: p.id });
    if (p.token) {
      try {
        await obtenerToken(); // carga Firebase Messaging si aún no estaba
        await mensajeria.m.deleteToken(mensajeria.msg);
      } catch (e) { /* ya no existía o sin conexión: el Apps Script lo borra cuando falle */ }
    }
    if (nube.uid && p.id) {
      const { doc, updateDoc, deleteField } = nube.fs;
      await updateDoc(doc(nube.db, 'usuarios', nube.uid), { ['dispositivosPush.' + p.id]: deleteField() }).catch(() => {});
    }
    avisar();
  }

  // Al abrir la app: si las notificaciones están activas, revisa que el token siga igual
  // (Firebase lo cambia a veces) y lo vuelve a guardar en la cuenta con la que se entró.
  async function renovarPush() {
    if (estadoPush() !== 'activas') return;
    try {
      const token = await obtenerToken();
      await guardarToken(token);
    } catch (e) { /* sin conexión: se intenta la próxima vez */ }
  }

  /** Muestra una notificación de prueba en este dispositivo (sin pasar por internet). */
  async function probarNotificacion() {
    const reg = await navigator.serviceWorker.ready;
    await reg.showNotification('Mis tareas', {
      body: 'Así se verán tus avisos de pagos y entregas.', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'prueba',
    });
  }

  // ---------------------------------------------------------------------------
  // Pasar a la cuenta los datos que estaban guardados solo en este dispositivo
  // (modo local o la conexión anterior con la Hoja de Google).
  // ---------------------------------------------------------------------------

  let migracion = null; // { forzar } mientras espera a tener conexión
  let migrando = false;

  function hayDatosLocales() {
    const d = datosLocales();
    return d.tareas.length + d.pagos.length;
  }

  function migrarLocal(forzar) {
    if (!nube.uid) return Promise.resolve();
    if (!forzar && leer(LS.migrado + nube.uid, false)) return Promise.resolve();
    if (!forzar && !hayDatosLocales() && !(leer(LS.cfg, {}).apiUrl)) {
      escribir(LS.migrado + nube.uid, true);
      return Promise.resolve();
    }
    migracion = { forzar };
    return revisarMigracionPendiente();
  }

  // Se migra cuando ya llegaron los datos de la nube (con conexión), para comparar.
  async function revisarMigracionPendiente() {
    if (!migracion || migrando || !estado.cargado || estado.sinConexion || !nube.uid) return;
    migrando = true;
    const uid = nube.uid;
    try {
      const locales = await reunirDatosAntiguos();
      const pares = [];
      ['tarea', 'pago'].forEach((tipo) => {
        const remotos = new Map(lista(tipo).map((x) => [String(x.id), x]));
        (tipo === 'tarea' ? locales.tareas : locales.pagos).forEach((item) => {
          if (!item || !item.id) return;
          const r = remotos.get(String(item.id));
          // Solo sube lo que no está en la cuenta o lo que es más reciente.
          if (!r || String(item.actualizado || '') > String(r.actualizado || '')) pares.push([tipo, item]);
        });
      });
      if (pares.length) await escribirLote(pares);
      escribir(LS.migrado + uid, true);
      const forzada = migracion.forzar;
      migracion = null;
      const nT = pares.filter((p) => p[0] === 'tarea').length;
      const nP = pares.length - nT;
      if (pares.length) {
        const partes = [];
        if (nT) partes.push(nT + (nT === 1 ? ' tarea' : ' tareas'));
        if (nP) partes.push(nP + (nP === 1 ? ' pago' : ' pagos'));
        mensaje('Listo: pasamos a tu cuenta ' + partes.join(' y ') + ' de este dispositivo');
      } else if (forzada) {
        mensaje('Todo lo de este dispositivo ya estaba en tu cuenta');
      }
    } catch (e) {
      estado.error = 'No se pudieron pasar los datos de este dispositivo: ' + (e && e.message ? e.message : e) + '. Se intentará de nuevo.';
      avisar();
    } finally {
      migrando = false;
    }
  }

  // Datos guardados en este navegador + lo último de la Hoja de Google si estaba conectada antes.
  async function reunirDatosAntiguos() {
    const d = datosLocales();
    const cola = leer(LS.cola, []);
    const cfg = leer(LS.cfg, {});
    if (!cfg.apiUrl || !cfg.token) return d;
    try {
      const control = new AbortController();
      const t = setTimeout(() => control.abort(), 15000);
      const r = await fetch(cfg.apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ token: cfg.token, action: 'sync', ops: Array.isArray(cola) ? cola : [] }),
        redirect: 'follow',
        signal: control.signal,
      });
      clearTimeout(t);
      const j = await r.json();
      if (!j.ok) return d;
      const unir = (remotos, locales) => {
        const m = new Map();
        (remotos || []).concat(locales).forEach((x) => {
          if (!x || !x.id) return;
          const p = m.get(String(x.id));
          if (!p || String(x.actualizado || '') >= String(p.actualizado || '')) m.set(String(x.id), x);
        });
        return Array.from(m.values());
      };
      return { tareas: unir(j.tareas, d.tareas), pagos: unir(j.pagos, d.pagos) };
    } catch (e) {
      return d; // la Hoja ya no responde: usamos lo guardado en el dispositivo
    }
  }

  // ---------------------------------------------------------------------------

  // El teléfono avisa al instante si pierde o recupera la señal; Firestore confirma después.
  window.addEventListener('online', () => {
    if (/conexión|network|offline/i.test(estado.error || '')) estado.error = null;
    if (nube.uid) recalcularRed(); else { estado.sinConexion = false; avisar(); }
    if (configurado && !nube.app) iniciarNube(); // Firebase no cargó sin señal: se intenta otra vez
  });
  window.addEventListener('offline', () => { estado.sinConexion = true; avisar(); });

  window.Store = {
    estado, upsert, upsertVarios, eliminar, guardarCfg, guardarCategorias, guardarQuincenas, guardarTarjetas, guardarPersonasPago, nuevoId, reemplazarTodo, entrar, salir,
    configurado: () => configurado,
    conectado: () => !!nube.uid,
    datosEnDispositivo: hayDatosLocales,
    pasarDatosDelDispositivo: () => migrarLocal(true),
    estadoPush, activarPush, desactivarPush, probarNotificacion,
    alCambiar(fn) { oyentes.add(fn); return () => oyentes.delete(fn); },
    alMensaje(fn) { oyentesMensaje.add(fn); return () => oyentesMensaje.delete(fn); },
  };

  if (configurado) iniciarNube();
})();
