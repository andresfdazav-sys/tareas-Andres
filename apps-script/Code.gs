/**
 * Mis tareas — servidor en Google Apps Script.
 *
 * Hace tres cosas:
 *  1. Guarda las tareas y los pagos en esta Hoja de Google (pestañas "Tareas" y "Pagos").
 *  2. Sirve de API para la app web (doPost), así el teléfono y el PC ven lo mismo.
 *  3. Cada mañana envía un correo con los pagos que vencen en 3 días, mañana y hoy
 *     (y las tareas laborales con aviso), y opcionalmente crea eventos en Google Calendar.
 *
 * Primera vez: ejecuta la función `instalar` (menú de arriba ▸ instalar ▸ Ejecutar).
 * La guía completa está en GUIA.md del repositorio.
 */

// ===================== AJUSTES (puedes cambiarlos) =====================
var CONFIG = {
  // Correo que recibe los recordatorios. Vacío = tu propia cuenta de Google.
  CORREO: '',
  // Hora del correo diario (0–23), en la zona horaria de abajo.
  HORA_AVISO: 8,
  ZONA: 'America/Bogota',
  // true = crea eventos de día completo en tu Google Calendar para cada pago.
  CALENDARIO_PAGOS: false,
  // true = también crea eventos para las fechas de entrega de las tareas laborales.
  CALENDARIO_TAREAS: false,
  // Opcional: enlace a tu app (GitHub Pages) para incluirlo en el correo.
  URL_APP: '',
};
// =======================================================================

var COLUMNAS = {
  tarea: ['id', 'titulo', 'tema', 'inicio', 'entrega', 'prioridad', 'estado', 'avisar', 'notas', 'hechaEl', 'calEventId', 'actualizado', 'subtareas', 'seguimientos'],
  pago: ['id', 'serie', 'concepto', 'monto', 'fecha', 'dia', 'recurrente', 'pagado', 'pagadoEl', 'avisos', 'calEventId', 'actualizado'],
};
var HOJAS = { tarea: 'Tareas', pago: 'Pagos' };
var CAMPOS_FECHA = ['inicio', 'entrega', 'hechaEl', 'fecha', 'pagadoEl'];
var CAMPOS_BOOL = ['avisar', 'recurrente', 'pagado'];
var CAMPOS_NUM = ['monto', 'dia'];
// Listas guardadas como texto JSON en una celda: subactividades y seguimientos.
var CAMPOS_JSON = ['subtareas', 'seguimientos'];

// ---------------------------------------------------------------------------
// Instalación
// ---------------------------------------------------------------------------

/** Ejecuta esta función una vez. Prepara la hoja, la clave secreta y el aviso diario. */
function instalar() {
  var props = PropertiesService.getScriptProperties();
  var libro = obtenerLibro_();
  props.setProperty('LIBRO_ID', libro.getId());
  prepararHoja_(libro, 'tarea');
  prepararHoja_(libro, 'pago');

  var token = props.getProperty('TOKEN');
  if (!token) {
    token = Utilities.getUuid().replace(/-/g, '');
    props.setProperty('TOKEN', token);
  }

  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'enviarRecordatorios') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('enviarRecordatorios').timeBased().everyDays(1)
    .atHour(CONFIG.HORA_AVISO).inTimezone(CONFIG.ZONA).create();

  Logger.log('Listo. Hoja: ' + libro.getUrl());
  Logger.log('Aviso diario programado cerca de las ' + CONFIG.HORA_AVISO + ':00 (' + CONFIG.ZONA + ').');
  Logger.log('TU CLAVE SECRETA (cópiala en Ajustes de la app): ' + token);
}

/** Muestra de nuevo la clave secreta en el registro de ejecución. */
function verClave() {
  Logger.log('Clave secreta: ' + PropertiesService.getScriptProperties().getProperty('TOKEN'));
}

/** Crea una clave nueva (la anterior deja de funcionar en todos los dispositivos). */
function cambiarClave() {
  var token = Utilities.getUuid().replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty('TOKEN', token);
  Logger.log('Nueva clave secreta: ' + token);
}

/** Envía ahora mismo el correo de prueba (aunque no haya nada que avisar). */
function probarCorreo() {
  enviarRecordatorios(true);
}

function obtenerLibro_() {
  var id = PropertiesService.getScriptProperties().getProperty('LIBRO_ID');
  if (id) {
    try { return SpreadsheetApp.openById(id); } catch (e) { /* se borró: creamos otra */ }
  }
  var activo = null;
  try { activo = SpreadsheetApp.getActiveSpreadsheet(); } catch (e) { /* script independiente */ }
  return activo || SpreadsheetApp.create('Mis tareas (datos)');
}

function prepararHoja_(libro, tipo) {
  var hoja = libro.getSheetByName(HOJAS[tipo]);
  if (!hoja) hoja = libro.insertSheet(HOJAS[tipo]);
  var cols = COLUMNAS[tipo];
  hoja.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold');
  hoja.setFrozenRows(1);
  // Texto plano para que Sheets no convierta fechas ni ids.
  hoja.getRange(1, 1, hoja.getMaxRows(), cols.length).setNumberFormat('@');
  var iMonto = cols.indexOf('monto');
  if (iMonto >= 0) hoja.getRange(2, iMonto + 1, hoja.getMaxRows() - 1, 1).setNumberFormat('#,##0');
  return hoja;
}

// ---------------------------------------------------------------------------
// API para la app web
// ---------------------------------------------------------------------------

function doGet() {
  return ContentService.createTextOutput('La API de Mis tareas está funcionando. Abre la app y pega esta URL en Ajustes.');
}

function doPost(e) {
  var respuesta;
  try {
    var cuerpo = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var token = PropertiesService.getScriptProperties().getProperty('TOKEN');
    if (!token) throw new Error('Falta ejecutar la función instalar en Apps Script.');
    if (!iguales_(String(cuerpo.token || ''), token)) throw new Error('Clave secreta incorrecta.');

    if (cuerpo.action === 'ping') {
      respuesta = { ok: true, mensaje: 'Conectado' };
    } else if (cuerpo.action === 'sync') {
      var lock = LockService.getScriptLock();
      lock.waitLock(20000);
      try {
        respuesta = sincronizar_(Array.isArray(cuerpo.ops) ? cuerpo.ops : []);
      } finally {
        lock.releaseLock();
      }
    } else {
      throw new Error('Acción desconocida.');
    }
  } catch (err) {
    respuesta = { ok: false, error: String(err && err.message ? err.message : err) };
  }
  return ContentService.createTextOutput(JSON.stringify(respuesta)).setMimeType(ContentService.MimeType.JSON);
}

function iguales_(a, b) {
  if (a.length !== b.length) return false;
  var r = 0;
  for (var i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

/** Aplica los cambios que mandó la app y devuelve todos los datos. */
function sincronizar_(ops) {
  var libro = obtenerLibro_();
  var datos = { tarea: leerTodo_(libro, 'tarea'), pago: leerTodo_(libro, 'pago') };
  var cambiado = { tarea: false, pago: false };

  ops.forEach(function (op) {
    var tipo = op.tipo === 'tarea' ? 'tarea' : op.tipo === 'pago' ? 'pago' : null;
    if (!tipo) return;
    var lista = datos[tipo];
    if (op.action === 'upsert' && op.item && op.item.id) {
      var i = indicePorId_(lista, op.item.id);
      if (i >= 0) {
        // Gana el cambio más reciente (por si dos dispositivos editaron sin conexión).
        if (lista[i].actualizado && op.item.actualizado && String(lista[i].actualizado) > String(op.item.actualizado)) return;
        lista[i] = mezclar_(lista[i], op.item, tipo);
      } else {
        lista.push(mezclar_({}, op.item, tipo));
      }
      cambiado[tipo] = true;
    } else if (op.action === 'delete' && op.id) {
      var j = indicePorId_(lista, op.id);
      if (j >= 0) {
        borrarEvento_(lista[j].calEventId);
        lista.splice(j, 1);
        cambiado[tipo] = true;
      }
    }
  });

  if (cambiado.pago && CONFIG.CALENDARIO_PAGOS) sincronizarCalendario_(datos.pago, 'pago');
  if (cambiado.tarea && CONFIG.CALENDARIO_TAREAS) sincronizarCalendario_(datos.tarea, 'tarea');
  if (cambiado.tarea) escribirTodo_(libro, 'tarea', datos.tarea);
  if (cambiado.pago) escribirTodo_(libro, 'pago', datos.pago);

  return { ok: true, tareas: datos.tarea, pagos: datos.pago };
}

function indicePorId_(lista, id) {
  for (var i = 0; i < lista.length; i++) if (String(lista[i].id) === String(id)) return i;
  return -1;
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

function leerTodo_(libro, tipo) {
  var hoja = libro.getSheetByName(HOJAS[tipo]) || prepararHoja_(libro, tipo);
  var valores = hoja.getDataRange().getValues();
  if (valores.length < 2) return [];
  var cab = valores[0].map(String);
  return valores.slice(1).filter(function (f) { return f[0] !== '' && f[0] != null; }).map(function (f) {
    var o = {};
    COLUMNAS[tipo].forEach(function (c) {
      var i = cab.indexOf(c);
      o[c] = i >= 0 ? f[i] : '';
    });
    return normalizar_(o);
  });
}

function escribirTodo_(libro, tipo, lista) {
  var hoja = libro.getSheetByName(HOJAS[tipo]) || prepararHoja_(libro, tipo);
  var cols = COLUMNAS[tipo];
  // Reescribe los títulos por si la hoja es de una versión anterior (columnas nuevas).
  hoja.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold');
  var ultima = hoja.getLastRow();
  if (ultima > 1) hoja.getRange(2, 1, ultima - 1, Math.max(cols.length, hoja.getLastColumn())).clearContent();
  if (!lista.length) return;
  var filas = lista.map(function (o) {
    return cols.map(function (c) {
      if (CAMPOS_JSON.indexOf(c) >= 0) { var l = leerLista_(o[c]); return l.length ? JSON.stringify(l) : ''; }
      return o[c] === undefined ? '' : o[c];
    });
  });
  var rango = hoja.getRange(2, 1, filas.length, cols.length);
  rango.setNumberFormat('@');
  var iMonto = cols.indexOf('monto');
  if (iMonto >= 0) hoja.getRange(2, iMonto + 1, filas.length, 1).setNumberFormat('#,##0');
  rango.setValues(filas);
}

// ---------------------------------------------------------------------------
// Recordatorios diarios por correo
// ---------------------------------------------------------------------------

/**
 * Lo ejecuta el activador cada mañana. Manda un solo correo con todo lo que vence.
 * @param {boolean=} forzar Envía el correo aunque no haya nada (para probar).
 */
function enviarRecordatorios(forzar) {
  forzar = forzar === true;
  var libro = obtenerLibro_();
  var pagos = leerTodo_(libro, 'pago');
  var tareas = leerTodo_(libro, 'tarea');
  var hoy = Utilities.formatDate(new Date(), CONFIG.ZONA, 'yyyy-MM-dd');
  var avisos = calcularAvisos(pagos, tareas, hoy);

  if (CONFIG.CALENDARIO_PAGOS || CONFIG.CALENDARIO_TAREAS) {
    if (CONFIG.CALENDARIO_PAGOS) sincronizarCalendario_(pagos, 'pago');
    if (CONFIG.CALENDARIO_TAREAS) sincronizarCalendario_(tareas, 'tarea');
    escribirTodo_(libro, 'pago', pagos);
    escribirTodo_(libro, 'tarea', tareas);
  }

  if (!avisos.total && !forzar) return;
  var correo = CONFIG.CORREO || Session.getEffectiveUser().getEmail();
  var msj = armarCorreo(avisos, hoy, CONFIG.URL_APP);
  MailApp.sendEmail({ to: correo, subject: msj.asunto, htmlBody: msj.html, body: msj.texto, name: 'Mis tareas' });
}

/**
 * Decide qué avisar hoy. Función pura (sin servicios de Google) para poder probarla.
 * Pagos: según sus avisos ("3,1,0") y los vencidos sin pagar.
 * Tareas: las que tienen "Avisarme antes" a 3 días, 1 día, el mismo día y las vencidas.
 */
function calcularAvisos(pagos, tareas, hoy) {
  var grupos = { vencidos: [], hoy: [], manana: [], tres: [] };
  var clave = { 0: 'hoy', 1: 'manana', 3: 'tres' };

  pagos.forEach(function (p) {
    if (p.pagado === true || !p.fecha) return;
    var d = diasEntre_(hoy, p.fecha);
    var activos = String(p.avisos === undefined || p.avisos === null ? '3,1,0' : p.avisos).split(',');
    if (d < 0) grupos.vencidos.push({ tipo: 'pago', d: d, item: p });
    else if (clave[d] && activos.indexOf(String(d)) >= 0) grupos[clave[d]].push({ tipo: 'pago', d: d, item: p });
  });
  tareas.forEach(function (t) {
    if (t.estado === 'hecha' || t.avisar === false || !t.entrega) return;
    var d = diasEntre_(hoy, t.entrega);
    if (d < 0) grupos.vencidos.push({ tipo: 'tarea', d: d, item: t });
    else if (clave[d]) grupos[clave[d]].push({ tipo: 'tarea', d: d, item: t });
  });
  Object.keys(grupos).forEach(function (k) { grupos[k].sort(function (a, b) { return a.d - b.d; }); });
  grupos.total = grupos.vencidos.length + grupos.hoy.length + grupos.manana.length + grupos.tres.length;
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
  var nPagos = 0, nTareas = 0, totalHoy = 0;
  ['vencidos', 'hoy', 'manana', 'tres'].forEach(function (k) {
    av[k].forEach(function (a) {
      if (a.tipo === 'pago') { nPagos++; if (a.d <= 0) totalHoy += Number(a.item.monto) || 0; } else nTareas++;
    });
  });

  var partes = [];
  if (nPagos) partes.push(nPagos + (nPagos === 1 ? ' pago' : ' pagos'));
  if (nTareas) partes.push(nTareas + (nTareas === 1 ? ' tarea' : ' tareas'));
  var asunto = av.hoy.length && av.hoy[0].tipo === 'pago' && av.hoy.length === 1 && !av.vencidos.length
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

  ['vencidos', 'hoy', 'manana', 'tres'].forEach(function (k) {
    if (!av[k].length) return;
    html += '<h3 style="margin:18px 0 8px;font-size:13px;text-transform:uppercase;letter-spacing:.06em;color:' + colores[k] + '">' + esc_(titulos[k]) + '</h3>';
    texto += '\n' + titulos[k].toUpperCase() + '\n';
    av[k].forEach(function (a) {
      var it = a.item, linea, detalle;
      if (a.tipo === 'pago') {
        linea = it.concepto + ' · ' + dinero_(it.monto);
        detalle = 'Pago · ' + fechaLarga_(it.fecha) + (it.recurrente ? ' · mensual' : '') + (a.d < 0 ? ' · hace ' + (-a.d) + (a.d === -1 ? ' día' : ' días') : '');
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

  if (!av.total) { html += '<p>No tienes pagos ni entregas próximas. ¡Todo al día!</p>'; texto += '\nNo tienes pagos ni entregas próximas.\n'; }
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
// Google Calendar (opcional)
// ---------------------------------------------------------------------------

function sincronizarCalendario_(lista, tipo) {
  var cal = CalendarApp.getDefaultCalendar();
  lista.forEach(function (it) {
    var fecha = tipo === 'pago' ? it.fecha : it.entrega;
    if (!fecha) return;
    var listo = tipo === 'pago' ? it.pagado === true : it.estado === 'hecha';
    var titulo = tipo === 'pago'
      ? (listo ? 'Pagado: ' : 'Pago: ') + it.concepto + ' (' + dinero_(it.monto) + ')'
      : (listo ? 'Hecha: ' : 'Entrega: ') + it.titulo + (it.tema ? ' · ' + it.tema : '');
    var p = fecha.split('-').map(Number);
    var dia = new Date(p[0], p[1] - 1, p[2]);
    try {
      var ev = it.calEventId ? cal.getEventById(it.calEventId) : null;
      if (!ev) {
        if (listo) return; // no creamos eventos para cosas ya hechas
        ev = cal.createAllDayEvent(titulo, dia, { description: 'Creado por Mis tareas' });
        it.calEventId = ev.getId();
        return;
      }
      if (ev.getTitle() !== titulo) ev.setTitle(titulo);
      var actual = Utilities.formatDate(ev.getAllDayStartDate(), CONFIG.ZONA, 'yyyy-MM-dd');
      if (actual !== fecha) ev.setAllDayDate(dia);
    } catch (e) {
      Logger.log('Calendario: no se pudo actualizar "' + titulo + '": ' + e);
    }
  });
}

function borrarEvento_(id) {
  if (!id || !(CONFIG.CALENDARIO_PAGOS || CONFIG.CALENDARIO_TAREAS)) return;
  try {
    var ev = CalendarApp.getDefaultCalendar().getEventById(id);
    if (ev) ev.deleteEvent();
  } catch (e) { /* ya no existe */ }
}

// Para las pruebas automáticas en Node (no afecta a Apps Script).
if (typeof module !== 'undefined') module.exports = { calcularAvisos: calcularAvisos, armarCorreo: armarCorreo };
