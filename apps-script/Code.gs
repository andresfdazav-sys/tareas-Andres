/**
 * Mis tareas — avisos diarios por correo y notificaciones en el celular (Google Apps Script).
 *
 * La app guarda los datos en Firebase (Firestore). Este script, cada mañana:
 *  1. Lee de Firestore los pagos y tareas de cada persona que usa la app.
 *  2. Le envía un correo con lo que vence en 3 días, mañana, hoy y lo vencido,
 *     y una notificación a cada celular/PC donde activó las notificaciones en la app.
 *  3. (Opcional) Copia todo a esta Hoja de Google, como respaldo fácil de ver.
 *  4. (Opcional) Crea eventos en tu Google Calendar.
 *
 * Primera vez: pega también appsscript.json y ejecuta `instalar` (paso 7 de la guía).
 * Para copiar a la Hoja en cualquier momento: menú "Mis tareas ▸ Copiar ahora" en la Hoja.
 * La guía completa está en GUIA.md del repositorio (paso 7).
 */

// ===================== AJUSTES (puedes cambiarlos) =====================
var CONFIG = {
  // ID del proyecto de Firebase (Configuración del proyecto ▸ General ▸ "ID del proyecto").
  FIREBASE_PROYECTO: 'tareas-andres-9262d',
  // Correo que recibe los recordatorios. Vacío = el correo con el que entras a la app.
  CORREO: '',
  // Hora del correo diario (0–23), en la zona horaria de abajo.
  HORA_AVISO: 8,
  ZONA: 'America/Bogota',
  // true = copia tus tareas y pagos a esta Hoja de Google (pestañas "Tareas", "Pagos" y "Estado").
  COPIA_EN_HOJA: true,
  // Cada cuántas horas se copia a la Hoja (1, 2, 4, 6, 8 o 12). La app guarda en Firebase al instante;
  // la Hoja es una copia que se pone al día con esta frecuencia. Cada copia lee todos tus datos y el plan
  // gratis de Firebase da 50.000 lecturas al día: no bajes de 2 horas si tienes muchas cuotas. Si lo cambias, ejecuta `instalar` otra vez.
  COPIA_CADA_HORAS: 2,
  // true = crea eventos de día completo en tu Google Calendar para cada pago.
  CALENDARIO_PAGOS: false,
  // true = también crea eventos para las fechas de entrega de las tareas laborales.
  CALENDARIO_TAREAS: false,
  // true = además del correo, envía una notificación a los dispositivos donde la activaste
  // (app ▸ Ajustes ▸ Notificaciones). Usa Firebase Cloud Messaging, gratis. Guía: paso 8.
  NOTIFICACIONES: true,
  // Opcional: enlace a tu app (GitHub Pages) para incluirlo en el correo y al tocar la notificación.
  URL_APP: '',
};
// =======================================================================

var COLUMNAS = {
  tarea: ['id', 'titulo', 'tema', 'inicio', 'entrega', 'prioridad', 'estado', 'avisar', 'notas', 'hechaEl', 'actualizado', 'subtareas', 'seguimientos'],
  pago: ['id', 'serie', 'concepto', 'monto', 'fecha', 'dia', 'recurrente', 'pagado', 'pagadoEl', 'avisos', 'actualizado', 'categoria', 'fechaCargo', 'diaCargo', 'variable', 'montoBase', 'tipo', 'plan', 'planNombre', 'contraparte', 'cuota', 'cuotas', 'planTotal', 'planTipo', 'paraPersona', 'vinculo', 'tasaEA', 'saldoInt', 'fianza', 'capital', 'interes', 'fianzaCuota', 'capPag0', 'intPag0', 'fiaPag0', 'referencia'],
};
var HOJAS = { tarea: 'Tareas', pago: 'Pagos' };
var COLECCIONES = { tarea: 'tareas', pago: 'pagos' };
var CAMPOS_FECHA = ['inicio', 'entrega', 'hechaEl', 'fecha', 'pagadoEl', 'fechaCargo'];
var CAMPOS_BOOL = ['avisar', 'recurrente', 'pagado'];
var CAMPOS_NUM = ['monto', 'dia'];
// Listas: subactividades y seguimientos (en la Hoja van como texto JSON en una celda).
var CAMPOS_JSON = ['subtareas', 'seguimientos'];

// ---------------------------------------------------------------------------
// Instalación y pruebas (se ejecutan a mano desde el editor)
// ---------------------------------------------------------------------------

/** Ejecuta esta función una vez: revisa la conexión con Firebase y programa el aviso diario. */
function instalar() {
  revisarConfig_();
  var usuarios = leerUsuarios_();
  Logger.log('Conexión con Firebase correcta. Cuentas que ya usan la app: ' + usuarios.length +
    (usuarios.length ? ' (' + usuarios.map(function (u) { return u.correo; }).join(', ') + ')' : ' — entra a la app con Google al menos una vez.'));

  ScriptApp.getProjectTriggers().forEach(function (t) {
    var f = t.getHandlerFunction();
    if (f === 'enviarRecordatorios' || f === 'copiarAHojaAhora' || f === 'copiaProgramada') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('enviarRecordatorios').timeBased().everyDays(1)
    .atHour(CONFIG.HORA_AVISO).inTimezone(CONFIG.ZONA).create();
  Logger.log('Aviso diario programado entre las ' + CONFIG.HORA_AVISO + ':00 y las ' + (CONFIG.HORA_AVISO + 1) + ':00 (' + CONFIG.ZONA + ').');

  if (CONFIG.COPIA_EN_HOJA) {
    var horas = [1, 2, 4, 6, 8, 12].indexOf(Number(CONFIG.COPIA_CADA_HORAS)) >= 0 ? Number(CONFIG.COPIA_CADA_HORAS) : 2;
    ScriptApp.newTrigger('copiaProgramada').timeBased().everyHours(horas).create();
    Logger.log('Copia a la Hoja programada cada ' + horas + (horas === 1 ? ' hora.' : ' horas.'));
    var libro = obtenerLibro_();
    PropertiesService.getScriptProperties().setProperty('LIBRO_ID', libro.getId());
    copiarAHojaAhora();
    Logger.log('Copia en la Hoja: ' + libro.getUrl());
  }
  Logger.log('Listo. Para probar el correo ejecuta la función probarCorreo.');
}

/** Envía ahora mismo el correo (aunque no haya nada que avisar), para probar. */
function probarCorreo() {
  enviarRecordatorios(true);
}

/** Envía ahora mismo una notificación de prueba a tus dispositivos con las notificaciones activadas. */
function probarNotificacion() {
  revisarConfig_();
  var u = usuarioPrincipal_(leerUsuarios_());
  if (!u) { Logger.log('Aún nadie ha entrado a la app con Google.'); return; }
  var n = Object.keys(u.dispositivos).length;
  if (!n) { Logger.log('No hay dispositivos con notificaciones. En la app: Ajustes ▸ Notificaciones ▸ Activar notificaciones.'); return; }
  var ok = enviarPush_(u, { titulo: 'Mis tareas', cuerpo: 'Prueba: así te llegarán los avisos de las 8 a. m.', tag: 'prueba' });
  Logger.log('Notificación de prueba enviada a ' + ok + ' de ' + n + (n === 1 ? ' dispositivo.' : ' dispositivos.'));
}

/** Copia ahora mismo tus tareas y pagos de Firebase a esta Hoja de Google. */
function copiarAHojaAhora() {
  var libro = obtenerLibro_();
  PropertiesService.getScriptProperties().setProperty('LIBRO_ID', libro.getId());
  try {
    revisarConfig_();
    var u = usuarioPrincipal_(leerUsuarios_());
    if (!u) throw new Error('Aún nadie ha entrado a la app con Google con esta misma cuenta: no hay nada que copiar.');
    var tareas = leerColeccion_(u.id, 'tarea'), pagos = leerColeccion_(u.id, 'pago');
    escribirTodo_(libro, 'tarea', tareas);
    escribirTodo_(libro, 'pago', pagos);
    anotarEstado_(libro, true, tareas.length + ' tareas y ' + pagos.length + ' pagos de ' + u.correo);
    Logger.log('Copiado a ' + libro.getUrl());
  } catch (e) {
    anotarEstado_(libro, false, String(e && e.message || e));
    throw e;
  }
}

/** La ejecuta el activador cada COPIA_CADA_HORAS horas. */
function copiaProgramada() {
  if (CONFIG.COPIA_EN_HOJA) copiarAHojaAhora();
}

/** Menú "Mis tareas" en la Hoja, para copiar sin abrir Apps Script. */
function onOpen() {
  try {
    SpreadsheetApp.getUi().createMenu('Mis tareas')
      .addItem('Copiar ahora desde la app', 'copiarDesdeMenu')
      .addItem('Enviar correo de prueba', 'probarCorreo')
      .addToUi();
  } catch (e) { /* script independiente: sin menú */ }
}

function copiarDesdeMenu() {
  try {
    copiarAHojaAhora();
    SpreadsheetApp.getActive().toast('Listo: la Hoja ya tiene lo último de la app.', 'Mis tareas', 5);
  } catch (e) {
    SpreadsheetApp.getUi().alert('No se pudo copiar', String(e && e.message || e), SpreadsheetApp.getUi().ButtonSet.OK);
  }
}

/** Pestaña "Estado": cuándo fue la última copia y si hubo error, para verlo sin abrir Apps Script. */
function anotarEstado_(libro, ok, detalle) {
  try {
    var hoja = libro.getSheetByName('Estado') || libro.insertSheet('Estado');
    var ahora = Utilities.formatDate(new Date(), CONFIG.ZONA, 'yyyy-MM-dd HH:mm');
    var filas = [['Última revisión', ahora], ['Resultado', ok ? 'Copia correcta' : 'ERROR'], ['Detalle', detalle]];
    if (ok) filas.push(['Última copia correcta', ahora]);
    hoja.getRange(1, 1, filas.length, 2).setValues(filas);
    hoja.getRange(1, 1, 4, 1).setFontWeight('bold');
    hoja.getRange(2, 2).setFontColor(ok ? '#1B6E3A' : '#B3261E').setFontWeight('bold');
  } catch (e) { Logger.log('No se pudo escribir la pestaña Estado: ' + e); }
}

function revisarConfig_() {
  if (!CONFIG.FIREBASE_PROYECTO || /PEGA/i.test(CONFIG.FIREBASE_PROYECTO)) {
    throw new Error('Falta el ID de tu proyecto de Firebase: escríbelo arriba en CONFIG.FIREBASE_PROYECTO (paso 7 de la guía).');
  }
}

// ---------------------------------------------------------------------------
// Lectura de Firestore (API REST, con tu propia cuenta de Google)
// ---------------------------------------------------------------------------

var usarProyectoDeCuota_ = true;

function pedirFirestore_(ruta, params) {
  var url = 'https://firestore.googleapis.com/v1/projects/' + encodeURIComponent(CONFIG.FIREBASE_PROYECTO) +
    '/databases/(default)/documents/' + ruta;
  var q = Object.keys(params || {}).filter(function (k) { return params[k]; })
    .map(function (k) { return k + '=' + encodeURIComponent(params[k]); }).join('&');
  if (q) url += '?' + q;
  for (var intento = 0; intento < 2; intento++) {
    var cab = { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() };
    if (usarProyectoDeCuota_) cab['X-Goog-User-Project'] = CONFIG.FIREBASE_PROYECTO;
    var r = UrlFetchApp.fetch(url, { headers: cab, muteHttpExceptions: true });
    var codigo = r.getResponseCode();
    if (codigo === 200) return JSON.parse(r.getContentText() || '{}');
    if (codigo === 403 && usarProyectoDeCuota_) { usarProyectoDeCuota_ = false; continue; }
    var texto = r.getContentText();
    if (codigo === 404) throw new Error('No se encontró el proyecto o la base de datos de Firebase "' + CONFIG.FIREBASE_PROYECTO + '". Revisa el ID y que hayas creado Firestore (pasos 1 y 4 de la guía).');
    if (codigo === 403 && /SCOPE|scope/.test(texto)) throw new Error('Falta el permiso para leer Firebase: pega también el archivo appsscript.json (paso 7.2 y 7.3 de la guía) y vuelve a ejecutar instalar.');
    if (codigo === 403) throw new Error('Firebase no dio permiso. Usa en Apps Script la misma cuenta de Google con la que creaste el proyecto de Firebase. Detalle: ' + texto.slice(0, 300));
    throw new Error('Firestore respondió ' + codigo + ': ' + texto.slice(0, 300));
  }
}

/** Lista todos los documentos de una colección (de 300 en 300). */
function listar_(ruta) {
  var docs = [], token = '';
  do {
    var j = pedirFirestore_(ruta, { pageSize: 300, pageToken: token });
    docs = docs.concat(j.documents || []);
    token = j.nextPageToken || '';
  } while (token);
  return docs;
}

/** Personas que han entrado a la app: [{ id, correo, nombre }]. */
function leerUsuarios_() {
  return listar_('usuarios').map(function (d) {
    var o = desdeFirestore_({ mapValue: { fields: d.fields || {} } });
    var disp = {};
    if (o.dispositivosPush && typeof o.dispositivosPush === 'object') {
      Object.keys(o.dispositivosPush).forEach(function (k) {
        var x = o.dispositivosPush[k];
        if (x && x.token) disp[k] = { token: String(x.token), nombre: String(x.nombre || k) };
      });
    }
    return { id: d.name.split('/').pop(), correo: String(o.correo || ''), nombre: String(o.nombre || ''), diasQuincena: Array.isArray(o.diasQuincena) ? o.diasQuincena : null, dispositivos: disp };
  });
}

/** Tareas o pagos de una persona, con el mismo formato que usaba la Hoja. */
function leerColeccion_(uid, tipo) {
  return listar_('usuarios/' + encodeURIComponent(uid) + '/' + COLECCIONES[tipo]).map(function (d) {
    var o = desdeFirestore_({ mapValue: { fields: d.fields || {} } });
    if (!o.id) o.id = d.name.split('/').pop();
    return conExtras_(o, tipo);
  });
}

/** Convierte un valor del formato de Firestore a un valor normal de JavaScript. */
function desdeFirestore_(v) {
  if (!v || typeof v !== 'object') return '';
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return '';
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(desdeFirestore_);
  if ('mapValue' in v) {
    var o = {}, f = v.mapValue.fields || {};
    Object.keys(f).forEach(function (k) { o[k] = desdeFirestore_(f[k]); });
    return o;
  }
  return '';
}

/** La cuenta del dueño de este script (o la única que haya). */
function usuarioPrincipal_(usuarios) {
  var yo = '';
  try { yo = String(Session.getEffectiveUser().getEmail() || '').toLowerCase(); } catch (e) { /* sin permiso */ }
  for (var i = 0; i < usuarios.length; i++) if (usuarios[i].correo.toLowerCase() === yo) return usuarios[i];
  return usuarios.length === 1 ? usuarios[0] : null;
}

// ---------------------------------------------------------------------------
// Recordatorios diarios por correo
// ---------------------------------------------------------------------------

/**
 * Lo ejecuta el activador cada mañana. Manda un solo correo por persona con todo lo que vence.
 * @param {boolean=} forzar Envía el correo aunque no haya nada (para probar).
 */
function enviarRecordatorios(forzar) {
  forzar = forzar === true;
  revisarConfig_();
  var usuarios = leerUsuarios_();
  if (!usuarios.length) { Logger.log('Aún nadie ha entrado a la app con Google.'); return; }
  var principal = usuarioPrincipal_(usuarios);
  var hoy = Utilities.formatDate(new Date(), CONFIG.ZONA, 'yyyy-MM-dd');

  usuarios.forEach(function (u) {
    var pagos = leerColeccion_(u.id, 'pago');
    var tareas = leerColeccion_(u.id, 'tarea');

    if (principal && u.id === principal.id) {
      if (CONFIG.COPIA_EN_HOJA) {
        try {
          var libro = obtenerLibro_();
          escribirTodo_(libro, 'tarea', tareas);
          escribirTodo_(libro, 'pago', pagos);
          anotarEstado_(libro, true, tareas.length + ' tareas y ' + pagos.length + ' pagos de ' + u.correo);
        } catch (e) {
          Logger.log('No se pudo copiar a la Hoja: ' + e);
          try { anotarEstado_(obtenerLibro_(), false, String(e && e.message || e)); } catch (e2) { /* sin Hoja */ }
        }
      }
      if (CONFIG.CALENDARIO_PAGOS) sincronizarCalendario_(pagos, 'pago');
      if (CONFIG.CALENDARIO_TAREAS) sincronizarCalendario_(tareas, 'tarea');
    }

    // Los pagos mensuales del próximo mes cuentan para los avisos aunque la app aún no los haya creado.
    var avisos = calcularAvisos(pagos.concat(recFaltantes(pagos, hoy)), tareas, hoy, u.diasQuincena);
    if (CONFIG.NOTIFICACIONES && avisos.total && Object.keys(u.dispositivos).length) {
      try { enviarPush_(u, armarPush(avisos, hoy)); } catch (e) { Logger.log('No se pudo enviar la notificación: ' + e); }
    }
    var destino = CONFIG.CORREO || u.correo;
    if (!destino || (!avisos.total && !forzar)) return;
    var msj = armarCorreo(avisos, hoy, CONFIG.URL_APP);
    MailApp.sendEmail({ to: destino, subject: msj.asunto, htmlBody: msj.html, body: msj.texto, name: 'Mis tareas' });
    Logger.log('Correo enviado a ' + destino + ' (' + avisos.total + ' avisos).');
  });
}

/**
 * Decide qué avisar hoy. Función pura (sin servicios de Google) para poder probarla.
 * Pagos: según sus avisos ("3,1,0") y los vencidos sin pagar.
 * Tareas: las que tienen "Avisarme antes" a 3 días, 1 día, el mismo día y las vencidas.
 * Quincena: el día que llega, los pagos pendientes que vencen antes de la siguiente (con los atrasados).
 */
function calcularAvisos(pagos, tareas, hoy, diasQuincena) {
  var grupos = { vencidos: [], hoy: [], manana: [], tres: [] };
  var clave = { 0: 'hoy', 1: 'manana', 3: 'tres' };

  pagos.forEach(function (p) {
    if (p.pagado === true || !p.fecha) return;
    var d = diasEntre_(hoy, p.fecha);
    var activos = String(p.avisos === undefined || p.avisos === null ? '3,1,0' : p.avisos).split(',');
    var tipo = p.tipo === 'cobro' ? 'cobro' : 'pago'; // cobro = cuota de un préstamo que hiciste
    if (d < 0) grupos.vencidos.push({ tipo: tipo, d: d, item: p });
    else if (clave[d] && activos.indexOf(String(d)) >= 0) grupos[clave[d]].push({ tipo: tipo, d: d, item: p });
  });
  tareas.forEach(function (t) {
    if (t.estado === 'hecha' || t.avisar === false || !t.entrega) return;
    var d = diasEntre_(hoy, t.entrega);
    if (d < 0) grupos.vencidos.push({ tipo: 'tarea', d: d, item: t });
    else if (clave[d]) grupos[clave[d]].push({ tipo: 'tarea', d: d, item: t });
  });
  // Lo que se le paga a una misma entidad (varias cuotas de Falabella, por ejemplo) es un solo aviso.
  ['vencidos', 'hoy', 'manana', 'tres'].forEach(function (k) { grupos[k] = agruparAvisos_(grupos[k]); });
  Object.keys(grupos).forEach(function (k) { grupos[k].sort(function (a, b) { return a.d - b.d; }); });
  grupos.total = grupos.vencidos.length + grupos.hoy.length + grupos.manana.length + grupos.tres.length;
  grupos.quincena = null;
  if (esQuincena(hoy, diasQuincena)) {
    var hasta = quincenaSiguiente(hoy, diasQuincena);
    var lq = pagos.filter(function (p) { return p.pagado !== true && p.tipo !== 'cobro' && p.fecha && String(p.fecha).slice(0, 10) < hasta; })
      .sort(function (a, b) { return String(a.fecha).localeCompare(String(b.fecha)); });
    grupos.quincena = { hasta: hasta, pagos: entAgrupar(lq).map(pagoDeGrupo_), total: lq.reduce(function (s, p) { return s + (Number(p.monto) || 0); }, 0) };
    grupos.total += 1;
  }
  return grupos;
}

function diasEntre_(desde, hasta) {
  var a = desde.split('-').map(Number), b = String(hasta).slice(0, 10).split('-').map(Number);
  return Math.round((Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2])) / 86400000);
}

var MESES_ = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
function fechaLarga_(iso) { var p = iso.split('-').map(Number); return p[2] + ' de ' + MESES_[p[1] - 1]; }
function dinero_(n) { return '$ ' + String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
function esc_(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

/** Arma el asunto y el cuerpo del correo. Función pura. */
function armarCorreo(av, hoy, urlApp) {
  var nPagos = 0, nTareas = 0, nCobros = 0, totalHoy = 0;
  ['vencidos', 'hoy', 'manana', 'tres'].forEach(function (k) {
    av[k].forEach(function (a) {
      if (a.tipo === 'pago') { nPagos++; if (a.d <= 0) totalHoy += Number(a.item.monto) || 0; } else if (a.tipo === 'cobro') nCobros++; else nTareas++;
    });
  });

  var partes = [];
  if (nPagos) partes.push(nPagos + (nPagos === 1 ? ' pago' : ' pagos'));
  if (nTareas) partes.push(nTareas + (nTareas === 1 ? ' tarea' : ' tareas'));
  if (nCobros) partes.push(nCobros + (nCobros === 1 ? ' cobro' : ' cobros'));
  var asunto = av.quincena
    ? 'Hoy llega tu quincena: ' + (av.quincena.pagos.length ? av.quincena.pagos.length + (av.quincena.pagos.length === 1 ? ' pago' : ' pagos') + ' por ' + dinero_(av.quincena.total) + ' antes del ' + fechaLarga_(av.quincena.hasta) : 'sin pagos pendientes hasta el ' + fechaLarga_(av.quincena.hasta))
    : av.hoy.length && av.hoy[0].tipo === 'pago' && av.hoy.length === 1 && !av.vencidos.length
    ? 'Hoy vence: ' + av.hoy[0].item.concepto + ' (' + dinero_(av.hoy[0].item.monto) + ')'
    : partes.length ? 'Mis tareas: ' + partes.join(' y ') + ' por atender' : 'Mis tareas: nada pendiente por ahora';

  var colores = { vencidos: '#B3261E', hoy: '#B3261E', manana: '#A04A00', tres: '#1F4FC7' };
  var titulos = {
    vencidos: 'Vencidos', hoy: 'Vence hoy, ' + fechaLarga_(hoy),
    manana: 'Mañana', tres: 'En 3 días',
  };
  var html = '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;color:#141A24">' +
    '<h2 style="margin:0 0 4px;font-size:20px">Tus avisos de hoy</h2>' +
    '<p style="margin:0 0 16px;color:#5B6270">' + esc_(fechaLarga_(hoy)) + '</p>';
  var texto = 'Tus avisos de hoy (' + fechaLarga_(hoy) + ')\n';
  if (av.quincena) {
    var q = av.quincena;
    html += '<div style="background:#E3F3E8;border-radius:12px;padding:12px 14px;margin-bottom:8px">' +
      '<div style="font-size:13px;font-weight:bold;color:#1B6E3A">HOY LLEGA TU QUINCENA</div>' +
      '<div style="font-size:15px;margin-top:4px">' + (q.pagos.length ? 'Antes de la siguiente (' + esc_(fechaLarga_(q.hasta)) + ') tienes que pagar <b>' + dinero_(q.total) + '</b>:' : 'No tienes pagos pendientes antes del ' + esc_(fechaLarga_(q.hasta)) + '.') + '</div>' +
      (q.pagos.length ? '<ul style="margin:8px 0 0;padding-left:18px;font-size:14px">' + q.pagos.map(function (p) {
        return '<li>' + esc_(p.concepto) + ' · ' + dinero_(p.monto) + ' · límite ' + esc_(fechaLarga_(String(p.fecha).slice(0, 10))) + '</li>';
      }).join('') + '</ul>' : '') + '</div>';
    texto += '\nHOY LLEGA TU QUINCENA\n' + (q.pagos.length ? 'Antes del ' + fechaLarga_(q.hasta) + ' tienes que pagar ' + dinero_(q.total) + ':\n' + q.pagos.map(function (p) {
      return '- ' + p.concepto + ' · ' + dinero_(p.monto) + ' · límite ' + fechaLarga_(String(p.fecha).slice(0, 10)) + '\n';
    }).join('') : 'No tienes pagos pendientes antes del ' + fechaLarga_(q.hasta) + '.\n');
  }

  ['vencidos', 'hoy', 'manana', 'tres'].forEach(function (k) {
    if (!av[k].length) return;
    html += '<h3 style="margin:18px 0 8px;font-size:13px;text-transform:uppercase;letter-spacing:.06em;color:' + colores[k] + '">' + esc_(titulos[k]) + '</h3>';
    texto += '\n' + titulos[k].toUpperCase() + '\n';
    av[k].forEach(function (a) {
      var it = a.item, linea, detalle;
      if (a.tipo === 'cobro') {
        linea = 'Te paga ' + it.contraparte + ' · ' + dinero_(it.monto);
        detalle = 'Préstamo' + (it.planNombre && it.planNombre !== it.contraparte ? ' · ' + it.planNombre : '') + ' · cuota ' + it.cuota + ' de ' + it.cuotas + ' · ' + fechaLarga_(String(it.fecha).slice(0, 10)) + (a.d < 0 ? ' · atrasada ' + (-a.d) + (a.d === -1 ? ' día' : ' días') : '');
      } else if (a.tipo === 'pago') {
        linea = it.concepto + ' · ' + (it.variable === true && !Number(it.monto) ? 'valor por confirmar' : (it.variable === true ? '≈ ' : '') + dinero_(it.monto));
        detalle = 'Pago' + (it.categoria ? ' · ' + it.categoria : '') + ' · límite ' + fechaLarga_(it.fecha) + (it.recurrente ? ' · mensual' : '') + (it.referencia ? ' · ref. ' + it.referencia : '') + (a.d < 0 ? ' · hace ' + (-a.d) + (a.d === -1 ? ' día' : ' días') : '');
      } else {
        linea = it.titulo;
        var subs = leerLista_(it.subtareas), faltan = subs.filter(function (x) { return !x.hecha; }).length;
        detalle = 'Laboral' + (it.tema ? ' · ' + it.tema : '') + ' · entrega ' + fechaLarga_(it.entrega) + (a.d < 0 ? ' · vencida hace ' + (-a.d) + (a.d === -1 ? ' día' : ' días') : '') +
          (subs.length ? ' · ' + (subs.length - faltan) + '/' + subs.length + ' subactividades' : '');
      }
      html += '<div style="border:1px solid #E8EAEE;border-left:5px solid ' + colores[k] + ';border-radius:10px;padding:10px 12px;margin-bottom:8px">' +
        '<div style="font-size:15px;font-weight:bold">' + esc_(linea) + '</div>' +
        '<div style="font-size:13px;color:#5B6270;margin-top:2px">' + esc_(detalle) + '</div></div>';
      texto += '- ' + linea + ' (' + detalle + ')\n';
    });
  });

  if (!av.total || (av.total === 1 && av.quincena)) { html += '<p>No tienes pagos ni entregas próximas. ¡Todo al día!</p>'; texto += '\nNo tienes pagos ni entregas próximas.\n'; }
  if (totalHoy) {
    html += '<p style="margin-top:14px;font-size:15px"><b>Para pagar hoy (incluye vencidos): ' + dinero_(totalHoy) + '</b></p>';
    texto += '\nPara pagar hoy (incluye vencidos): ' + dinero_(totalHoy) + '\n';
  }
  if (urlApp) {
    html += '<p style="margin-top:18px"><a href="' + esc_(urlApp) + '" style="background:#1F4FC7;color:#fff;padding:10px 16px;border-radius:10px;text-decoration:none;font-weight:bold">Abrir Mis tareas</a></p>';
    texto += '\nAbrir la app: ' + urlApp + '\n';
  }
  html += '<p style="margin-top:20px;font-size:12px;color:#5B6270">Recibes este correo porque activaste los avisos en Mis tareas. Para dejar de recibirlos, borra el activador "enviarRecordatorios" en Apps Script.</p></div>';
  return { asunto: asunto, html: html, texto: texto };
}

// ---------------------------------------------------------------------------
// Notificaciones en el celular (Firebase Cloud Messaging, API HTTP v1)
// ---------------------------------------------------------------------------

/** Texto corto de la notificación: el mismo asunto del correo y hasta 4 renglones. Función pura. */
function armarPush(av, hoy) {
  var titulo = armarCorreo(av, hoy, '').asunto;
  var cuando = { vencidos: 'vencido', hoy: 'hoy', manana: 'mañana', tres: 'en 3 días' };
  var lineas = [];
  ['vencidos', 'hoy', 'manana', 'tres'].forEach(function (k) {
    av[k].forEach(function (a) {
      var it = a.item;
      var c = k === 'vencidos' ? (a.tipo === 'tarea' ? 'vencida' : a.tipo === 'cobro' ? 'atrasado' : 'vencido') : cuando[k];
      if (a.tipo === 'cobro') lineas.push('Te paga ' + it.contraparte + ' · ' + dinero_(it.monto) + ' (' + c + ')');
      else if (a.tipo === 'pago') lineas.push(it.concepto + ' · ' + dinero_(it.monto) + ' (' + c + ')');
      else lineas.push('Entrega: ' + it.titulo + ' (' + c + ')');
    });
  });
  var cuerpo = lineas.slice(0, 4).join('\n') + (lineas.length > 4 ? '\ny ' + (lineas.length - 4) + ' más' : '');
  if (!cuerpo && av.quincena) cuerpo = av.quincena.pagos.length ? 'Toca para ver qué pagar antes del ' + fechaLarga_(av.quincena.hasta) + '.' : 'Estás al día.';
  return { titulo: titulo, cuerpo: cuerpo || 'Toca para ver tus avisos.', tag: 'avisos-' + hoy };
}

/** Envía la notificación a cada dispositivo de la persona. Devuelve a cuántos llegó. */
function enviarPush_(u, msj) {
  var ok = 0;
  Object.keys(u.dispositivos).forEach(function (id) {
    var disp = u.dispositivos[id];
    var cuerpo = { message: {
      token: disp.token,
      data: { titulo: String(msj.titulo), cuerpo: String(msj.cuerpo), tag: String(msj.tag || 'avisos'), url: String(CONFIG.URL_APP || '') },
      webpush: { headers: { Urgency: 'high', TTL: '86400' } },
    } };
    var r = llamarGoogle_('https://fcm.googleapis.com/v1/projects/' + encodeURIComponent(CONFIG.FIREBASE_PROYECTO) + '/messages:send', 'post', cuerpo);
    var codigo = r.getResponseCode(), texto = r.getContentText();
    if (codigo === 200) { ok++; return; }
    if (codigo === 404 || /UNREGISTERED|registration token is not a valid/i.test(texto)) {
      // El dispositivo desinstaló la app o desactivó las notificaciones: se olvida.
      Logger.log('Dispositivo sin notificaciones (' + disp.nombre + '): se quita de la lista.');
      borrarDispositivo_(u.id, id);
      return;
    }
    if (codigo === 403 && /SERVICE_DISABLED|has not been used|is disabled/i.test(texto)) {
      throw new Error('Falta activar la API "Firebase Cloud Messaging API" en tu proyecto (paso 8.6 de la guía). Detalle: ' + texto.slice(0, 200));
    }
    if (codigo === 401 || codigo === 403) {
      throw new Error('Google no dio permiso para enviar notificaciones. Ejecuta "instalar" otra vez y acepta los permisos, con la cuenta dueña del proyecto de Firebase (paso 8.7). Detalle: ' + texto.slice(0, 200));
    }
    Logger.log('Notificación a ' + disp.nombre + ' falló (' + codigo + '): ' + texto.slice(0, 300));
  });
  return ok;
}

/** Quita un dispositivo de usuarios/{uid}.dispositivosPush. */
function borrarDispositivo_(uid, idDisp) {
  var url = 'https://firestore.googleapis.com/v1/projects/' + encodeURIComponent(CONFIG.FIREBASE_PROYECTO) +
    '/databases/(default)/documents/usuarios/' + encodeURIComponent(uid) +
    '?updateMask.fieldPaths=' + encodeURIComponent('dispositivosPush.`' + idDisp + '`');
  var r = llamarGoogle_(url, 'patch', { fields: {} });
  if (r.getResponseCode() !== 200) Logger.log('No se pudo quitar el dispositivo: ' + r.getContentText().slice(0, 200));
}

/** Llamada a una API de Google con tu cuenta (mismo truco de proyecto de cuota que Firestore). */
function llamarGoogle_(url, metodo, cuerpo) {
  var r;
  for (var intento = 0; intento < 2; intento++) {
    var cab = { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() };
    if (usarProyectoDeCuota_) cab['X-Goog-User-Project'] = CONFIG.FIREBASE_PROYECTO;
    r = UrlFetchApp.fetch(url, { method: metodo, contentType: 'application/json', payload: JSON.stringify(cuerpo), headers: cab, muteHttpExceptions: true });
    if (r.getResponseCode() === 403 && usarProyectoDeCuota_ && /USER_PROJECT_DENIED|serviceusage/i.test(r.getContentText())) { usarProyectoDeCuota_ = false; continue; }
    return r;
  }
  return r;
}

// ---------------------------------------------------------------------------
// Google Calendar (opcional)
// ---------------------------------------------------------------------------

/** Crea o actualiza un evento por cada pago/tarea. Recuerda los eventos en las propiedades del script. */
function sincronizarCalendario_(lista, tipo) {
  var props = PropertiesService.getScriptProperties();
  var prefijo = 'CAL:' + tipo + ':';
  var cal = CalendarApp.getDefaultCalendar();
  var vistos = {};
  lista.forEach(function (it) {
    vistos[prefijo + it.id] = true;
    var fecha = tipo === 'pago' ? it.fecha : it.entrega;
    if (!fecha) return;
    var listo = tipo === 'pago' ? it.pagado === true : it.estado === 'hecha';
    var titulo = tipo === 'pago'
      ? (listo ? 'Pagado: ' : 'Pago: ') + it.concepto + ' (' + dinero_(it.monto) + ')'
      : (listo ? 'Hecha: ' : 'Entrega: ') + it.titulo + (it.tema ? ' · ' + it.tema : '');
    var p = fecha.split('-').map(Number);
    var dia = new Date(p[0], p[1] - 1, p[2]);
    try {
      var idEv = props.getProperty(prefijo + it.id);
      var ev = idEv ? cal.getEventById(idEv) : null;
      if (!ev) {
        if (listo) return; // no creamos eventos para cosas ya hechas
        ev = cal.createAllDayEvent(titulo, dia, { description: 'Creado por Mis tareas' });
        props.setProperty(prefijo + it.id, ev.getId());
        return;
      }
      if (ev.getTitle() !== titulo) ev.setTitle(titulo);
      var actual = Utilities.formatDate(ev.getAllDayStartDate(), CONFIG.ZONA, 'yyyy-MM-dd');
      if (actual !== fecha) ev.setAllDayDate(dia);
    } catch (e) {
      Logger.log('Calendario: no se pudo actualizar "' + titulo + '": ' + e);
    }
  });
  // Borra los eventos de lo que ya se eliminó en la app.
  Object.keys(props.getProperties()).forEach(function (k) {
    if (k.indexOf(prefijo) !== 0 || vistos[k]) return;
    try { var ev = cal.getEventById(props.getProperty(k)); if (ev) ev.deleteEvent(); } catch (e) { /* ya no existe */ }
    props.deleteProperty(k);
  });
}

// ---------------------------------------------------------------------------
// Copia en la Hoja de Google
// ---------------------------------------------------------------------------

function obtenerLibro_() {
  var id = PropertiesService.getScriptProperties().getProperty('LIBRO_ID');
  if (id) {
    try { return SpreadsheetApp.openById(id); } catch (e) { /* se borró: creamos otra */ }
  }
  var activo = null;
  try { activo = SpreadsheetApp.getActiveSpreadsheet(); } catch (e) { /* script independiente */ }
  return activo || SpreadsheetApp.create('Mis tareas (datos)');
}

/** Una hoja nueva trae solo 26 columnas (A–Z); Pagos usa más, así que se agregan las que falten. */
function asegurarColumnas_(hoja, n) {
  var max = hoja.getMaxColumns();
  if (max < n) hoja.insertColumnsAfter(max, n - max);
}

function prepararHoja_(libro, tipo) {
  var hoja = libro.getSheetByName(HOJAS[tipo]);
  if (!hoja) hoja = libro.insertSheet(HOJAS[tipo]);
  var cols = COLUMNAS[tipo];
  asegurarColumnas_(hoja, cols.length);
  hoja.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold');
  hoja.setFrozenRows(1);
  // Texto plano para que Sheets no convierta fechas ni ids.
  hoja.getRange(1, 1, hoja.getMaxRows(), cols.length).setNumberFormat('@');
  var iMonto = cols.indexOf('monto');
  if (iMonto >= 0) hoja.getRange(2, iMonto + 1, hoja.getMaxRows() - 1, 1).setNumberFormat('#,##0');
  return hoja;
}

/** Columnas conocidas normalizadas + los campos nuevos que la app haya agregado (para no perder datos en la Hoja). */
function conExtras_(o, tipo) {
  var r = mezclar_({}, o, tipo);
  Object.keys(o).forEach(function (k) {
    if (COLUMNAS[tipo].indexOf(k) < 0) r[k] = o[k] === null || o[k] === undefined ? '' : o[k];
  });
  return r;
}

/** Columnas de la Hoja: las de siempre y, al final, cualquier campo nuevo que traigan los datos. */
function columnasDe_(tipo, lista) {
  var cols = COLUMNAS[tipo].slice(), extra = {};
  lista.forEach(function (o) { Object.keys(o).forEach(function (k) { if (cols.indexOf(k) < 0) extra[k] = true; }); });
  return cols.concat(Object.keys(extra).sort());
}

function celda_(v) {
  if (v === undefined || v === null) return '';
  if (Array.isArray(v)) return v.length ? JSON.stringify(v) : '';
  if (typeof v === 'object') return JSON.stringify(v);
  return v;
}

function mezclar_(previo, nuevo, tipo) {
  var r = {};
  COLUMNAS[tipo].forEach(function (c) {
    r[c] = Object.prototype.hasOwnProperty.call(nuevo, c) ? nuevo[c] : previo[c];
  });
  return normalizar_(r);
}

function normalizar_(o) {
  Object.keys(o).forEach(function (k) {
    var v = o[k];
    if (v === undefined || v === null) v = '';
    if (v instanceof Date) v = Utilities.formatDate(v, CONFIG.ZONA, 'yyyy-MM-dd');
    if (CAMPOS_JSON.indexOf(k) >= 0) v = leerLista_(v);
    else if (CAMPOS_BOOL.indexOf(k) >= 0) v = v === true || String(v).toUpperCase() === 'TRUE' || v === 1 || v === '1';
    else if (CAMPOS_NUM.indexOf(k) >= 0) v = v === '' ? '' : Number(String(v).replace(/[^\d.-]/g, '')) || 0;
    else if (CAMPOS_FECHA.indexOf(k) >= 0) v = String(v).slice(0, 10);
    else v = String(v);
    o[k] = v;
  });
  return o;
}

function leerLista_(v) {
  if (Array.isArray(v)) return v;
  if (!v) return [];
  try { var l = JSON.parse(String(v)); return Array.isArray(l) ? l : []; } catch (e) { return []; }
}

function escribirTodo_(libro, tipo, lista) {
  var cols = columnasDe_(tipo, lista);
  var hoja = libro.getSheetByName(HOJAS[tipo]) || prepararHoja_(libro, tipo);
  asegurarColumnas_(hoja, cols.length);
  // Reescribe los títulos por si la hoja es de una versión anterior (columnas nuevas).
  hoja.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold');
  var ultima = hoja.getLastRow();
  if (ultima > 1) hoja.getRange(2, 1, ultima - 1, Math.max(cols.length, hoja.getLastColumn())).clearContent();
  if (!lista.length) return;
  if (hoja.getMaxRows() < lista.length + 1) hoja.insertRowsAfter(hoja.getMaxRows(), lista.length + 1 - hoja.getMaxRows());
  var filas = lista.map(function (o) {
    return cols.map(function (c) {
      if (CAMPOS_JSON.indexOf(c) >= 0) { var l = leerLista_(o[c]); return l.length ? JSON.stringify(l) : ''; }
      return celda_(o[c]);
    });
  });
  var rango = hoja.getRange(2, 1, filas.length, cols.length);
  rango.setNumberFormat('@');
  var iMonto = cols.indexOf('monto');
  if (iMonto >= 0) hoja.getRange(2, iMonto + 1, filas.length, 1).setNumberFormat('#,##0');
  rango.setValues(filas);
}

// ---------------------------------------------------------------------------
// Pagos recurrentes (misma lógica que js/recurrentes.js; la prueba compara que sea igual)
// ---------------------------------------------------------------------------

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


// ---------------------------------------------------------------------------
// Quincenas y festivos de Colombia (copia de js/quincenas.js; las pruebas revisan que den igual)
// ---------------------------------------------------------------------------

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

// Para las pruebas automáticas en Node (no afecta a Apps Script).
// ---------------------------------------------------------------------------
// Pagos agrupados por entidad (misma lógica que js/entidades.js; la prueba compara que sea igual)
// ---------------------------------------------------------------------------

// --- inicio: entidades ---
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
// --- fin: entidades ---

// Junta en una sola línea los pagos de una misma entidad (Falabella, Nequi, una tarjeta…).
function pagoDeGrupo_(g) {
  if (g.l.length === 1) return g.l[0];
  var n = g.nombre.charAt(0).toUpperCase() + g.nombre.slice(1);
  return { concepto: n, monto: g.monto, fecha: g.fecha, categoria: g.l.length + ' conceptos', grupo: g.l, pagado: false };
}
function agruparAvisos_(lista) {
  var otros = lista.filter(function (a) { return a.tipo !== 'pago'; });
  var pagos = lista.filter(function (a) { return a.tipo === 'pago'; })
    .sort(function (a, b) { return String(a.item.fecha).localeCompare(String(b.item.fecha)); });
  var d = {};
  pagos.forEach(function (a) { d[a.item.id || a.item.concepto] = a.d; });
  return entAgrupar(pagos.map(function (a) { return a.item; })).map(function (g) {
    return { tipo: 'pago', d: d[g.l[0].id || g.l[0].concepto], item: pagoDeGrupo_(g) };
  }).concat(otros);
}

if (typeof module !== 'undefined') module.exports = { calcularAvisos: calcularAvisos, armarCorreo: armarCorreo, armarPush: armarPush, desdeFirestore_: desdeFirestore_, mezclar_: mezclar_, conExtras_: conExtras_, columnasDe_: columnasDe_, celda_: celda_, escribirTodo_: escribirTodo_, fechaQuincena: fechaQuincena, festivosColombia: festivosColombia, recFaltantes: recFaltantes, entAgrupar: entAgrupar };
