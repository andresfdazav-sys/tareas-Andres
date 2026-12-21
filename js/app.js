// Interfaz de "Mis tareas": rutas, vistas y acciones.
(function () {
  'use strict';

  const S = window.Store;
  const R = window.Recurrentes;
  // Fecha límite original del pago (si se postergó a otra quincena, `fecha` es la nueva).
  const fechaBase = (p) => String(p.postergadoDe || p.fecha || '');
  const E = window.Entidades;
  const st = S.estado;
  const $vista = document.getElementById('vista');
  const escritorio = window.matchMedia('(min-width: 900px)');

  const ui = {
    laboralFiltro: 'pendiente',
    busqueda: '',
    buscando: false,
    temaFiltro: '',
    prioFiltro: '', // '' = todas las prioridades
    pagosBuscando: false,
    pagosBusqueda: '',
    pagosEstado: '', // '' = sin filtro; 'pendiente' | 'pagado' | 'cobro'
    verAvisos: false,
    entAbiertas: {}, // grupos por entidad abiertos (clave → true)
    pagosMes: null,
    pagosCat: '', // '' = todas las categorías
    calMes: null,
    calDia: null,
    tjMes: null, // mes del extracto que se mira en una tarjeta
    tjPre: '',
    grRango: 6, // meses que muestran las gráficas
    grMes: null, // mes elegido en la gráfica de pagos (AAAA-MM)
    grCatTodo: false, // categorías de todo el periodo en vez del mes elegido
    grDeuda: null, // punto elegido en la gráfica de deudas
    gruposAbiertos: new Set(), // grupos de compras que dejaste abiertos // tarjeta ya elegida al agregar una compra desde la tarjeta
  };

  // ---------- utilidades ----------
  const h = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  const ICONOS = {
    hoy: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
    laboral: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    pagos: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>',
    calendario: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/>',
    ajustes: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    campana: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    buscar: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    mas: '<path d="M12 5v14M5 12h14"/>',
    izq: '<path d="m15 18-6-6 6-6"/>',
    der: '<path d="m9 18 6-6-6-6"/>',
    arriba: '<path d="m18 15-6-6-6 6"/>',
    abajo: '<path d="m6 9 6 6 6-6"/>',
    check: '<path d="m5 12 5 5L20 7"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    sync: '<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5M3 21v-5h5"/>',
  };
  const icono = (n, tam, extra) => '<svg width="' + (tam || 24) + '" height="' + (tam || 24) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (extra || 2) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONOS[n] + '</svg>';

  const PRIORIDAD = { alta: 'Prioridad alta', media: 'Prioridad media', baja: 'Prioridad baja' };
  const ESTADO = { pendiente: 'Pendiente', en_curso: 'En curso', hecha: 'Hecha' };
  const ORDEN_PRIO = { alta: 0, media: 1, baja: 2 };

  const tareas = () => st.datos.tareas;
  // En la colección de pagos también viven las cuotas de los préstamos que Andrés hizo (tipo 'cobro'):
  // no son pagos suyos, así que pagos() los deja por fuera y cobros() los devuelve.
  const todos = () => st.datos.pagos;
  const pagos = () => todos().filter((p) => p.tipo !== 'cobro');
  const cobros = () => todos().filter((p) => p.tipo === 'cobro');
  const cobrosPendientes = () => cobros().filter((p) => !p.pagado);
  const tareasAbiertas = () => tareas().filter((t) => t.estado !== 'hecha');
  const pagosPendientes = () => pagos().filter((p) => !p.pagado);

  // Categorías de pagos: se configuran en Ajustes (se guardan en la cuenta).
  // "Otros" siempre existe y va de última; los pagos sin categoría cuentan como "Otros".
  // Quincenas: días configurados en Ajustes (15 y 30 si no se han tocado).
  const diasQ = () => Q.diasValidos(st.diasQuincena);
  // Pagos pendientes que se cubren con la quincena que llega en "fechaQ" (vencen antes de la siguiente).
  function pagosDeQuincena(fechaQ, incluirVencidos) {
    const hasta = Q.quincenaSiguiente(fechaQ, diasQ());
    return pagosPendientes().filter((p) => p.fecha < hasta && (incluirVencidos || p.fecha >= fechaQ)).sort(porFecha('fecha'));
  }
  const sumaMontos = (l) => l.reduce((s, p) => s + Number(p.monto || 0), 0);

  function tarjetaQuincena() {
    const hoy = F.hoyIso();
    const llegaHoy = Q.esQuincena(hoy, diasQ());
    const fechaQ = llegaHoy ? hoy : Q.quincenaSiguiente(hoy, diasQ());
    const l = pagosDeQuincena(fechaQ, llegaHoy);
    const lq = lineasPagos(l); // lo de una misma entidad va en una sola línea
    const hasta = Q.quincenaSiguiente(fechaQ, diasQ());
    return '<section class="quincena' + (llegaHoy ? ' hoy' : '') + '">' +
      '<p class="q-titulo">' + (llegaHoy ? 'Hoy llega tu quincena' : 'Próxima quincena: ' + h(F.larga(fechaQ).toLowerCase())) + '</p>' +
      (l.length
        ? '<p class="q-total">' + F.dinero(sumaMontos(l)) + '</p><p class="q-sub">' + lq.length + (lq.length === 1 ? ' pago vence' : ' pagos vencen') + ' antes de la siguiente (' + h(F.corta(hasta)) + ')' + (llegaHoy ? ', con los atrasados' : '') + '</p>' +
          '<ul>' + lq.slice(0, 5).map((x) => '<li><span class="crece">' + h(x.texto) + ' · ' + h(F.corta(x.fecha)) + '</span><strong>' + F.dinero(x.monto) + '</strong></li>').join('') +
          (lq.length > 5 ? '<li class="meta">y ' + (lq.length - 5) + ' más</li>' : '') + '</ul>'
        : '<p class="q-sub">No tienes pagos que venzan antes del ' + h(F.corta(hasta)) + '.</p>') +
      '</section>';
  }

  const CATEGORIAS_BASE = ['Vivienda', 'Servicios', 'Transporte', 'Deudas'];
  const catDe = (p) => String((p && p.categoria) || '').trim() || 'Otros';
  function categoriasPropias() {
    return (Array.isArray(st.categorias) ? st.categorias : CATEGORIAS_BASE).filter((c) => c && c !== 'Otros');
  }
  function categorias() { return categoriasPropias().concat(['Otros']); }
  const limpiarNombreCat = (txt) => String(txt || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  const mismaCat = (a, b) => a.toLocaleLowerCase('es') === b.toLocaleLowerCase('es');

  // Cambia la categoría de todos los pagos que tenían "de" (al renombrar o borrar).
  function moverPagosDeCategoria(de, a) {
    pagos().filter((p) => catDe(p) === de).forEach((p) => S.upsert('pago', Object.assign({}, p, { categoria: a })));
  }
  function agregarCategoria() {
    const i = document.getElementById('cat-nueva');
    const nombre = limpiarNombreCat(i.value);
    const err = document.getElementById('cat-error');
    if (!nombre) { i.focus(); return; }
    const existe = categorias().find((c) => mismaCat(c, nombre));
    if (existe) { err.textContent = 'Ya existe la categoría ' + existe + '.'; i.focus(); return; }
    err.textContent = '';
    i.value = '';
    S.guardarCategorias(categoriasPropias().concat([nombre]));
    toast('Categoría ' + nombre + ' agregada');
  }
  function renombrarCategoria(viejo, txt) {
    const nuevo = limpiarNombreCat(txt);
    if (!nuevo || nuevo === viejo) { refrescarCategorias(); return; }
    if (mismaCat(nuevo, 'Otros') || categoriasPropias().some((c) => c !== viejo && mismaCat(c, nuevo))) {
      toast('Ya existe una categoría llamada ' + nuevo); refrescarCategorias(); return;
    }
    S.guardarCategorias(categoriasPropias().map((c) => (c === viejo ? nuevo : c)));
    moverPagosDeCategoria(viejo, nuevo);
    if (ui.pagosCat === viejo) ui.pagosCat = nuevo;
    toast(viejo + ' ahora se llama ' + nuevo);
  }
  function borrarCategoria(nombre) {
    const n = pagos().filter((p) => catDe(p) === nombre).length;
    S.guardarCategorias(categoriasPropias().filter((c) => c !== nombre));
    moverPagosDeCategoria(nombre, 'Otros');
    if (ui.pagosCat === nombre) ui.pagosCat = '';
    toast('Categoría ' + nombre + ' borrada' + (n ? ': ' + n + (n === 1 ? ' pago pasó' : ' pagos pasaron') + ' a Otros' : ''));
  }
  function moverCategoria(nombre, paso) {
    const l = categoriasPropias();
    const i = l.indexOf(nombre), j = i + paso;
    if (i < 0 || j < 0 || j >= l.length) return;
    [l[i], l[j]] = [l[j], l[i]];
    S.guardarCategorias(l);
  }
  const porFecha = (campo) => (a, b) => String(a[campo] || '9999').localeCompare(String(b[campo] || '9999'));

  function toast(msg, accion) {
    const el = document.getElementById('toast');
    el.innerHTML = '<span>' + h(msg) + '</span>' + (accion ? '<button type="button">' + h(accion.texto) + '</button>' : '');
    el.classList.add('visible');
    if (accion) el.querySelector('button').onclick = () => { accion.fn(); el.classList.remove('visible'); };
    clearTimeout(toast.t);
    toast.t = setTimeout(() => el.classList.remove('visible'), accion ? 6000 : 3000);
  }

  // ---------- acciones de datos ----------
  // Marca un pago como pagado sin avisar. Devuelve lo necesario para deshacer.
  function aplicarPagado(id, montoReal) {
    const p0 = todos().find((x) => x.id === id);
    if (!p0) return null;
    const antes = Object.assign({}, p0);
    // En los pagos de valor variable se guarda lo que realmente se pagó.
    const p = montoReal ? Object.assign({}, p0, { monto: montoReal }) : p0;
    const actualizado = Object.assign({}, p, { pagado: true, pagadoEl: F.hoyIso() });
    S.upsert('pago', actualizado);
    let siguiente = null;
    if (p.recurrente && R.esMensual(p)) {
      // Crea el mes siguiente (si aún no existe, no lo borraste y no pasa de "hasta").
      const grupo = deLaSerie(p);
      const fecha = R.sumarMeses(fechaBase(p), 1, p.dia || F.aFecha(fechaBase(p)).getDate());
      const mes = fecha.slice(0, 7);
      const omitidos = R.omitidos(grupo);
      if (!grupo.some((x) => fechaBase(x).slice(0, 7) === mes) && !omitidos.includes(mes) && !(p.hasta && mes > p.hasta.slice(0, 7))) {
        siguiente = Object.assign(R.siguiente(p, fecha, omitidos), { categoria: catDe(p) });
        S.upsert('pago', siguiente);
      }
    }
    if (p.rodante) {
      siguiente = siguienteRodante(actualizado);
      if (siguiente && !todos().some((x) => x.id === siguiente.id)) S.upsert('pago', siguiente); else siguiente = null;
    }
    return { p, antes, siguiente };
  }
  const deshacerPagado = (r) => { S.upsert('pago', r.antes); if (r.siguiente) S.eliminar('pago', r.siguiente.id); };

  function marcarPagado(id, montoReal) {
    const r = aplicarPagado(id, montoReal);
    if (!r) return;
    const { p, antes, siguiente } = r;
    if (p.tipo === 'cobro') {
      toast('Cuota ' + p.cuota + ' de ' + p.cuotas + ' recibida de ' + p.contraparte, { texto: 'Deshacer', fn: () => S.upsert('pago', antes) });
      return;
    }
    toast(siguiente ? p.concepto + ' pagado. Próximo: ' + F.corta(siguiente.fecha) : p.concepto + ' pagado', {
      texto: 'Deshacer',
      fn: () => deshacerPagado(r),
    });
  }

  // Pagar todo lo de una entidad de una vez (p. ej. Falabella: todas sus cuotas y cargos).
  function marcarPagadoGrupo(ids, nombre) {
    const hechos = ids.map((id) => aplicarPagado(id)).filter(Boolean);
    if (!hechos.length) return;
    const total = hechos.reduce((s, r) => s + Number(r.p.monto || 0), 0);
    toast(nombre + ' pagado: ' + F.dinero(total) + ' (' + hechos.length + ' conceptos)', {
      texto: 'Deshacer',
      fn: () => hechos.forEach(deshacerPagado),
    });
  }

  // ---------- postergar a la quincena siguiente ----------
  // El pago pasa al día de la quincena que sigue después de su fecha (o de hoy, si ya venció).
  // Queda anotada la fecha límite original (`postergadoDe`), para mostrarla y para que el mes del
  // pago mensual no cambie. Se puede postergar otra vez; "Deshacer" lo deja como estaba.
  function quincenaParaPostergar(p) {
    const hoy = F.hoyIso();
    // Un pago sin fecha (o con una fecha rara) se cuenta desde hoy: nunca debe romper la vista.
    const f = /^\d{4}-\d{2}-\d{2}/.test(String(p.fecha || '')) ? String(p.fecha).slice(0, 10) : '';
    try { return Q.quincenaSiguiente(f > hoy ? f : hoy, diasQ()) || ''; } catch (e) { return ''; }
  }
  function aplicarPostergar(id) {
    const p0 = todos().find((x) => x.id === id);
    if (!p0 || p0.pagado || p0.tipo === 'cobro') return null;
    const nueva = quincenaParaPostergar(p0);
    if (!nueva) return null;
    const antes = Object.assign({}, p0);
    S.upsert('pago', Object.assign({}, p0, { fecha: nueva, postergadoDe: fechaBase(p0).slice(0, 10) }));
    return { antes, nueva };
  }
  function postergar(ids, nombre) {
    const hechos = ids.map(aplicarPostergar).filter(Boolean);
    if (!hechos.length) return;
    const fechas = Array.from(new Set(hechos.map((r) => r.nueva))).sort();
    const a = fechas.length === 1 ? 'la quincena del ' + F.corta(fechas[0]) : 'la siguiente quincena';
    toast(nombre + (hechos.length > 1 ? ' (' + hechos.length + ' conceptos)' : '') + ' pasa a ' + a, {
      texto: 'Deshacer',
      fn: () => hechos.forEach((r) => S.upsert('pago', r.antes)),
    });
  }
  // Vuelve a su fecha límite original (desde el formulario del pago).
  function quitarPostergado(id) {
    const p0 = todos().find((x) => x.id === id);
    if (!p0 || !p0.postergadoDe) return;
    const n = Object.assign({}, p0, { fecha: p0.postergadoDe });
    delete n.postergadoDe;
    S.upsert('pago', n);
    toast((p0.plan ? p0.planNombre : p0.concepto) + ' vuelve al ' + F.corta(p0.postergadoDe), { texto: 'Deshacer', fn: () => S.upsert('pago', p0) });
  }

  // Borra un pago. Si es de un pago mensual, ese mes queda anotado para que no se vuelva a crear solo.
  function borrarPago(id) {
    const p = todos().find((x) => x.id === id);
    if (!p) return;
    const resto = R.esMensual(p) ? deLaSerie(p).filter((x) => x.id !== id) : [];
    const plantilla = resto.reduce((a, b) => (!a || fechaBase(b) > fechaBase(a) ? b : a), null);
    const anotar = plantilla && (p.recurrente || plantilla.recurrente);
    // Primero se anota el mes borrado; si no, al borrar se volvería a crear solo.
    if (anotar) S.upsert('pago', Object.assign({}, plantilla, { omitidos: Array.from(new Set(R.omitidos(deLaSerie(p)).concat([fechaBase(p).slice(0, 7)]))).sort() }));
    S.eliminar('pago', id);
    if (anotar) {
      toast('Pago de ' + F.MESES[F.aFecha(fechaBase(p)).getMonth()] + ' eliminado. Los demás meses siguen igual.');
    } else toast('Pago eliminado');
  }

  const deLaSerie = (p) => { const serie = p.serie || p.id; return pagos().filter((x) => (x.serie || x.id) === serie); };

  // Pagos recurrentes automáticos: crea los meses que faltan (hasta un mes adelante).
  // Solo con los datos ya sincronizados, para no crear un mes que otro dispositivo ya creó o borró.
  function crearRecurrentes() {
    if (S.conectado() && (!st.cargado || st.sinConexion || st.pendientes || st.error)) return false;
    const nuevos = R.faltantes(todos(), F.hoyIso()).filter((n) => !todos().some((x) => x.id === n.id));
    if (!nuevos.length) return false;
    S.upsertVarios('pago', nuevos);
    const nombres = Array.from(new Set(nuevos.map((n) => n.concepto)));
    toast(nuevos.length === 1
      ? 'Se creó ' + nuevos[0].concepto + ' de ' + F.MESES[F.aFecha(nuevos[0].fecha).getMonth()]
      : 'Se crearon ' + nuevos.length + ' pagos mensuales: ' + nombres.slice(0, 3).join(', ') + (nombres.length > 3 ? '…' : ''));
    return true;
  }

  // Ventana para escribir el valor real de un pago variable antes de marcarlo pagado.
  function pedirValorReal(p) {
    let dlg = document.getElementById('dlg-valor');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'dlg-valor';
      dlg.className = 'dialogo';
      document.body.appendChild(dlg);
      dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    }
    const txt = Number(p.monto) ? Number(p.monto).toLocaleString('es-CO').replace(/,/g, '.') : '';
    dlg.innerHTML = '<form method="dialog" class="formulario">' +
      '<h2>¿Cuánto pagaste?</h2><p class="ayuda">' + h(p.concepto) + (Number(p.monto) ? ' · el estimado era ' + F.dinero(p.monto) : '') + '</p>' +
      (p.referencia ? lineaReferencia(p.referencia) : '') +
      '<div class="monto-fila"><span class="moneda">$</span><input id="dlg-monto" inputmode="numeric" autocomplete="off" value="' + h(txt) + '" aria-label="Valor pagado"><span class="cop">COP</span></div>' +
      '<p class="error-form" role="alert"></p>' +
      '<div class="pie-form"><button type="button" class="btn secundario" value="cancelar">Cancelar</button><button type="submit" class="btn">Marcar pagado</button></div></form>';
    const inp = dlg.querySelector('#dlg-monto');
    inp.addEventListener('input', () => { const n = F.leerMonto(inp.value); inp.value = n ? n.toLocaleString('es-CO').replace(/,/g, '.') : ''; });
    dlg.querySelector('button[value=cancelar]').onclick = () => dlg.close();
    const cp = dlg.querySelector('[data-accion=copiar-ref]');
    if (cp) cp.onclick = () => copiarReferencia(p.referencia);
    dlg.querySelector('form').onsubmit = (e) => {
      const n = F.leerMonto(inp.value);
      if (!n) { e.preventDefault(); dlg.querySelector('.error-form').textContent = 'Escribe el valor que pagaste.'; inp.focus(); return; }
      dlg.close();
      marcarPagado(p.id, n);
    };
    dlg.showModal();
    inp.select();
  }

  async function copiarReferencia(ref) {
    try { await navigator.clipboard.writeText(ref); toast('Referencia copiada'); }
    catch (e) { toast('Referencia: ' + ref); }
  }

  function cambiarEstadoTarea(id, estado) {
    const t = tareas().find((x) => x.id === id);
    if (!t || t.estado === estado) return;
    S.upsert('tarea', Object.assign({}, t, { estado, hechaEl: estado === 'hecha' ? F.hoyIso() : '' }));
    toast('"' + t.titulo + '" ahora está en ' + ESTADO[estado]);
  }

  // ---------- piezas reutilizables ----------
  function pill(fecha, hecho, textoHecho) {
    const u = F.urgencia(fecha, hecho);
    const txt = hecho ? textoHecho : F.etiquetaPlazo(fecha);
    const fuerte = !hecho && F.diasHasta(fecha) < 0;
    return '<span class="pill u-' + u + (fuerte ? ' fuerte' : '') + '">' + h(txt) + '</span>';
  }

  // ---------- subactividades y seguimientos ----------
  const listaDe = (v) => (Array.isArray(v) ? v : []);
  function avanceSub(t) {
    const l = listaDe(t.subtareas);
    return { total: l.length, hechas: l.filter((x) => x.hecha).length };
  }
  function ultimoSeguimiento(t) {
    return listaDe(t.seguimientos).slice().sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)))[0] || null;
  }
  function chipAvance(t) {
    const a = avanceSub(t);
    if (!a.total) return '';
    return '<span class="chip avance' + (a.hechas === a.total ? ' completo' : '') + '" title="Subactividades hechas">' +
      icono('check', 12, 3) + a.hechas + '/' + a.total + ' hechas</span>';
  }
  function textoSeguimiento(t) {
    const n = listaDe(t.seguimientos).length;
    if (!n) return '';
    const u = ultimoSeguimiento(t);
    return n + (n === 1 ? ' seguimiento' : ' seguimientos') + ' · último ' + F.corta(u.fecha);
  }

  function tarjetaTarea(t, compacta) {
    const hecha = t.estado === 'hecha';
    const u = F.urgencia(t.entrega, hecha);
    const vencida = !hecha && F.diasHasta(t.entrega) < 0;
    const chips = [];
    if (t.tema) chips.push('<span class="chip tema">' + h(t.tema) + '</span>');
    if (!hecha) chips.push('<span class="chip prio-' + h(t.prioridad) + '">' + h(PRIORIDAD[t.prioridad] || '') + '</span>');
    chips.push('<span class="chip">' + h(ESTADO[t.estado] || '') + '</span>');
    const avance = chipAvance(t);
    if (avance) chips.push(avance);
    const seg = textoSeguimiento(t);
    return '<article class="tarjeta u-' + u + (vencida ? ' vencida' : '') + '">' +
      '<span class="barra" aria-hidden="true"></span>' +
      '<div class="cuerpo">' +
        '<div class="fila-titulo"><button type="button" class="titulo" data-accion="editar-tarea" data-id="' + h(t.id) + '">' + h(t.titulo) + '</button>' +
        pill(t.entrega, hecha, 'Hecha') + '</div>' +
        (compacta ? '<p class="meta">Laboral' + (t.tema ? ' · ' + h(t.tema) : '') + (avance ? ' · ' + avanceSub(t).hechas + '/' + avanceSub(t).total + ' subactividades' : '') + '</p>'
          : '<div class="chips">' + chips.join('') + '</div>' +
            '<p class="meta">' + (t.inicio ? 'Inicio ' + F.corta(t.inicio) + ' · ' : '') + 'Entrega ' + F.corta(t.entrega) + '</p>' +
            (seg ? '<p class="meta seg-meta">' + h(seg) + '</p>' : '')) +
      '</div></article>';
  }

  function botonPagado(p) {
    return '<button type="button" class="btn-pagado" data-accion="pagado" data-id="' + h(p.id) + '">' + (p.tipo === 'cobro' ? 'Recibido' : 'Pagado') + '</button>';
  }
  // "Pagado" y, debajo, "Postergar" (pasa el pago a la quincena siguiente). Los cobros no se postergan.
  function botonPostergar(ids, nombre, fechaQ) {
    if (!fechaQ) return '';
    return '<button type="button" class="btn-postergar" data-accion="postergar" data-valor="' + h(ids) + '" data-nombre="' + h(nombre) + '" aria-label="Postergar ' + h(nombre) + ' a la quincena del ' + h(F.corta(fechaQ)) + '">' + icono('der', 13, 2.4) + 'Postergar</button>';
  }
  function accionesPago(p) {
    if (p.tipo === 'cobro') return botonPagado(p);
    return '<div class="acciones-pago">' + botonPagado(p) + botonPostergar(p.id, p.plan ? p.planNombre : p.concepto, quincenaParaPostergar(p)) + '</div>';
  }
  // Aviso corto de que el pago se movió: "postergado, vencía el 30 nov".
  const notaPostergado = (p) => (p.postergadoDe ? 'Postergado · vencía ' + F.corta(p.postergadoDe) : '');

  // Valor de un pago: "≈ $" si es variable; "Valor por confirmar" si es variable y aún no tiene valor.
  function montoPago(p) {
    if (p.variable && !Number(p.monto)) return '<span class="por-confirmar">Valor por confirmar</span>';
    return (p.variable ? '<span class="aprox" title="Valor estimado">≈ </span>' : '') + F.dinero(p.monto);
  }
  // Referencia de pago (contrato, cuenta, NIC…) con botón para copiarla y pegarla en el banco.
  function lineaReferencia(ref) {
    return '<p class="referencia"><span class="ref-txt">Ref. <strong>' + h(ref) + '</strong></span>' +
      '<button type="button" class="btn-copiar" data-accion="copiar-ref" data-valor="' + h(ref) + '">Copiar</button></p>';
  }

  function tarjetaPago(p, compacta) {
    const u = F.urgencia(p.fecha, p.pagado);
    const d = F.diasHasta(p.fecha);
    let cuando = F.corta(p.fecha);
    if (d === 0) cuando = 'Hoy · ' + cuando;
    else if (d === 1) cuando = 'Mañana · ' + cuando;
    else if (d < 0) cuando = 'Vencido · ' + cuando;
    if (p.recurrente) cuando += ' · Mensual';
    if (p.fechaCargo) cuando += ' · cargo ' + F.corta(p.fechaCargo);
    if (p.plan) cuando += ' · cuota ' + p.cuota + ' de ' + p.cuotas;
    const post = notaPostergado(p);
    const cobro = p.tipo === 'cobro';
    const accion = p.plan ? 'data-accion="ver-plan" data-id="' + h(p.plan) + '"' : 'data-accion="editar-pago" data-id="' + h(p.id) + '"';
    const titulo = cobro ? 'Te paga ' + p.contraparte : (p.plan ? p.planNombre : p.concepto);
    const chip = cobro ? 'Préstamo' : (p.plan && p.contraparte ? p.contraparte : catDe(p));
    return '<article class="tarjeta u-' + u + (cobro ? ' cobro' : '') + '">' +
      '<span class="barra" aria-hidden="true"></span>' +
      '<div class="cuerpo fila">' +
        '<div class="crece">' +
          '<button type="button" class="titulo" ' + accion + '>' + h(titulo) + '</button>' +
          (compacta ? '<p class="meta">' + (cobro ? 'Préstamo' : 'Pago · ' + h(chip)) + (p.plan ? ' · cuota ' + p.cuota + '/' + p.cuotas : '') + ' · ' + (p.variable && !Number(p.monto) ? 'valor por confirmar' : F.dinero(p.monto)) + (p.referencia && !cobro ? ' · Ref. ' + h(p.referencia) : '') + '</p>'
            : '<p class="monto">' + montoPago(p) + '<span class="chip cat">' + h(chip) + '</span></p><p class="cuando u-' + u + '">' + h(cuando) + '</p>') +
          (p.referencia && !cobro ? lineaReferencia(p.referencia) : '') +
          (post ? '<p class="postergado">' + icono('der', 12, 2.4) + h(post) + '</p>' : '') +
        '</div>' + accionesPago(p) +
      '</div></article>';
  }

  // ---------- pagos agrupados por entidad ----------
  // Las cuotas y cargos de una misma entidad (Falabella, Nequi, Addi, una tarjeta…) se muestran
  // como un solo pago con sus conceptos adentro. Recibos y plataformas siguen sueltos (js/entidades.js).
  function nombreEntidad(g) {
    const tj = tjConfig().find((t) => E.clave(t.nombre) === g.clave);
    const n = tj ? String(tj.nombre).trim() : g.nombre;
    return n.charAt(0).toUpperCase() + n.slice(1);
  }
  const conceptoDe = (p) => (p.tjAjuste ? 'Otros cargos del extracto' : (p.plan ? p.planNombre : p.concepto));
  const idsGrupo = (g) => g.l.map((p) => p.id).join(',');

  function cuandoPago(fecha) {
    const d = F.diasHasta(fecha);
    const c = F.corta(fecha);
    return d === 0 ? 'Hoy · ' + c : d === 1 ? 'Mañana · ' + c : d < 0 ? 'Vencido · ' + c : c;
  }

  function tarjetaGrupo(g, compacta) {
    const u = F.urgencia(g.fecha, false);
    const nombre = nombreEntidad(g);
    const n = g.l.length + ' conceptos';
    const ultima = g.l.reduce((m, p) => (String(p.fecha) > m ? String(p.fecha).slice(0, 10) : m), g.fecha);
    const cuando = cuandoPago(g.fecha) + (ultima !== g.fecha ? ' a ' + F.corta(ultima) : '');
    const abierto = !!ui.entAbiertas[g.clave];
    const nPost = g.l.filter((p) => p.postergadoDe).length;
    const post = nPost === g.l.length ? 'Postergado' : nPost ? nPost + ' postergado' + (nPost > 1 ? 's' : '') : '';
    const conceptos = abierto ? '<ul class="conceptos">' + g.l.map((p) =>
      '<li><div class="crece"><button type="button" class="titulo" ' + (p.plan ? 'data-accion="ver-plan" data-id="' + h(p.plan) + '"' : 'data-accion="editar-pago" data-id="' + h(p.id) + '"') + '>' + h(conceptoDe(p)) + '</button>' +
      '<p class="meta">' + h(F.corta(p.fecha) + (p.plan ? ' · cuota ' + p.cuota + ' de ' + p.cuotas : '') + (p.postergadoDe ? ' · postergado, vencía ' + F.corta(p.postergadoDe) : '')) + '</p></div>' +
      '<strong class="monto-concepto">' + F.dinero(p.monto) + '</strong>' + botonPagado(p) + '</li>').join('') + '</ul>' : '';
    return '<article class="tarjeta grupo-ent u-' + u + '">' +
      '<span class="barra" aria-hidden="true"></span>' +
      '<div class="cuerpo">' +
        '<div class="fila">' +
          '<div class="crece">' +
            '<button type="button" class="titulo" data-accion="ver-grupo" data-valor="' + h(g.clave) + '" aria-expanded="' + abierto + '">' + h(nombre) +
              ' <span class="flecha" aria-hidden="true">' + icono(abierto ? 'arriba' : 'abajo', 14, 2.4) + '</span></button>' +
            (compacta ? '<p class="meta">Pago · ' + h(n) + ' · ' + F.dinero(g.monto) + '</p>'
              : '<p class="monto">' + F.dinero(g.monto) + '<span class="chip cat">' + h(n) + '</span></p><p class="cuando u-' + u + '">' + h(cuando) + '</p>') +
            (post ? '<p class="postergado">' + icono('der', 12, 2.4) + h(post) + '</p>' : '') +
          '</div>' +
          '<div class="acciones-pago"><button type="button" class="btn-pagado" data-accion="pagado-grupo" data-valor="' + h(idsGrupo(g)) + '" data-nombre="' + h(nombre) + '">Pagar todo</button>' +
            botonPostergar(idsGrupo(g), nombre, quincenaParaPostergar({ fecha: g.fecha })) + '</div>' +
        '</div>' + conceptos +
      '</div></article>';
  }

  // Tarjetas de una lista de pagos, juntando los de una misma entidad.
  function tarjetasPagos(lista, compacta) {
    return E.agrupar(lista).map((g) => (g.l.length > 1 ? tarjetaGrupo(g, compacta) : tarjetaPago(g.l[0], compacta))).join('');
  }
  // Para listas cortas (avisos, quincena): cada entidad es una línea con su total.
  function lineasPagos(lista) {
    return E.agrupar(lista).map((g) => (g.l.length > 1
      ? { grupo: true, texto: nombreEntidad(g) + ' (' + g.l.length + ' conceptos)', monto: g.monto, fecha: g.fecha, item: g.l[0] }
      : { grupo: false, texto: g.l[0].tipo === 'cobro' ? 'Te paga ' + g.l[0].contraparte : g.l[0].concepto, monto: Number(g.l[0].monto) || 0, fecha: g.l[0].fecha, item: g.l[0] }));
  }

  function filaPagado(p) {
    return '<article class="tarjeta pagado"><span class="ok-circulo">' + icono('check', 16, 2.6) + '</span>' +
      '<div class="crece"><button type="button" class="titulo apagado" ' + (p.plan ? 'data-accion="ver-plan" data-id="' + h(p.plan) + '"' : 'data-accion="editar-pago" data-id="' + h(p.id) + '"') + '>' + h(p.plan ? p.planNombre + ' · cuota ' + p.cuota + ' de ' + p.cuotas : p.concepto) + '</button>' +
      '<p class="meta">' + h(p.plan && p.contraparte ? p.contraparte : catDe(p)) + ' · Pagado el ' + (p.pagadoEl ? F.corta(p.pagadoEl) : F.corta(p.fecha)) + '</p></div>' +
      '<p class="monto-apagado">' + F.dinero(p.monto) + '</p></article>';
  }

  function vacio(texto) { return '<p class="vacio">' + h(texto) + '</p>'; }
  function seccion(titulo, contenido) { return '<p class="seccion">' + h(titulo) + '</p>' + contenido; }

  function fab(href, etiqueta) {
    return '<a class="fab" href="' + href + '" aria-label="' + h(etiqueta) + '">' + icono('mas', 26, 2.4) + '</a>';
  }

  function avisosPendientes() {
    const lista = [];
    // Lo de una misma entidad (p. ej. varias cuotas de Falabella) es un solo aviso.
    lineasPagos(pagosPendientes().filter((p) => F.diasHasta(p.fecha) <= 3).sort(porFecha('fecha')))
      .forEach((x) => lista.push({ tipo: 'pago', d: F.diasHasta(x.fecha), item: x.item, linea: x }));
    tareasAbiertas().forEach((t) => { const d = F.diasHasta(t.entrega); if (t.avisar !== false && d <= 3) lista.push({ tipo: 'tarea', d, item: t }); });
    cobrosPendientes().forEach((p) => { const d = F.diasHasta(p.fecha); if (d <= 3) lista.push({ tipo: 'pago', d, item: p }); });
    return lista.sort((a, b) => a.d - b.d);
  }

  function resumenMes(a, m) {
    const pref = a + '-' + String(m + 1).padStart(2, '0');
    const delMes = pagos().filter((p) => String(p.fecha).slice(0, 7) === pref);
    const total = delMes.reduce((s, p) => s + Number(p.monto || 0), 0);
    const pagados = delMes.filter((p) => p.pagado);
    const pagado = pagados.reduce((s, p) => s + Number(p.monto || 0), 0);
    return { delMes, total, pagado, falta: total - pagado, nPagados: pagados.length };
  }

  // ---------- vista: Hoy ----------
  function vistaHoy() {
    const hoy = F.hoyIso();
    const hoyD = new Date();
    const nombrePila = st.cfg.nombre || (st.usuario && st.usuario.nombre ? st.usuario.nombre.split(' ')[0] : '');
    const nombre = nombrePila ? ', ' + nombrePila : '';
    const venceHoy = tareasAbiertas().filter((t) => F.diasHasta(t.entrega) <= 0).length + E.agrupar(pagosPendientes().filter((p) => F.diasHasta(p.fecha) <= 0)).length;
    const semana = tareasAbiertas().filter((t) => { const d = F.diasHasta(t.entrega); return d >= 0 && d <= 7; }).length +
      E.agrupar(pagosPendientes().filter((p) => { const d = F.diasHasta(p.fecha); return d >= 0 && d <= 7; })).length;
    const mesPref = hoy.slice(0, 7);
    const hechas = tareas().filter((t) => t.estado === 'hecha' && String(t.hechaEl || t.actualizado || '').slice(0, 7) === mesPref).length;
    const r = resumenMes(hoyD.getFullYear(), hoyD.getMonth());
    const pct = r.total ? Math.round((r.pagado / r.total) * 100) : 0;
    const avisos = avisosPendientes();
    const mesNombre = F.MESES[hoyD.getMonth()];

    const qHoy = Q.esQuincena(hoy, diasQ()) ? pagosDeQuincena(hoy, true) : null;
    const panelAvisos = ui.verAvisos ? '<section class="panel-avisos" aria-label="Avisos">' +
      '<h2>Avisos de los próximos 3 días</h2>' +
      (qHoy ? '<p><span class="punto u-ok"></span>Hoy llega tu quincena: ' + qHoy.length + (qHoy.length === 1 ? ' pago' : ' pagos') + ' por ' + F.dinero(sumaMontos(qHoy)) + ' antes de la siguiente</p>' : '') +
      (avisos.length ? avisos.map((a) => '<p><span class="punto u-' + F.urgencia(a.linea ? a.linea.fecha : a.tipo === 'pago' ? a.item.fecha : a.item.entrega) + '"></span>' +
        h(a.linea ? a.linea.texto + ' · ' + F.dinero(a.linea.monto) : a.tipo === 'pago' ? (a.item.tipo === 'cobro' ? 'Te paga ' + a.item.contraparte : a.item.concepto) + ' · ' + F.dinero(a.item.monto) : a.item.titulo) + ' — ' +
        h(F.etiquetaPlazo(a.linea ? a.linea.fecha : a.tipo === 'pago' ? a.item.fecha : a.item.entrega)) + '</p>').join('') : '<p>No tienes avisos pendientes.</p>') +
      '<p class="nota">También te llegan por correo a las 8:00 a. m. si activaste el aviso diario (paso 7 de la guía).</p></section>' : '';

    const kpis = '<div class="kpis">' +
      '<div class="kpi"><p>Vence hoy</p><strong class="t-urgente">' + venceHoy + '</strong></div>' +
      '<div class="kpi"><p>Esta semana</p><strong class="t-pronto">' + semana + '</strong></div>' +
      '<div class="kpi"><p>' + (escritorio.matches ? 'Tareas hechas en ' + mesNombre : 'Hechas') + '</p><strong class="t-ok">' + hechas + '</strong></div>' +
      (escritorio.matches ? tarjetaResumen(r, pct, mesNombre, true) : '') +
      '</div>';

    if (escritorio.matches) {
      const lab = tareasAbiertas().sort(porFecha('entrega')).slice(0, 6);
      const pag = E.agrupar(pagosPendientes().sort(porFecha('fecha'))).slice(0, 6);
      return '<div class="pagina">' +
        '<header class="cab-escritorio"><div><p class="sub">' + h(F.larga(hoy)) + ' de ' + hoyD.getFullYear() + '</p><h1>Hola' + h(nombre) + '</h1></div>' +
        '<div class="acciones">' + botonAvisos(avisos.length + (qHoy ? 1 : 0)) +
        '<a class="btn secundario" href="#/tarea/nueva">+ Nueva tarea</a><a class="btn" href="#/pago/nuevo">+ Nuevo pago</a></div></header>' +
        panelAvisos + kpis + tarjetaQuincena() +
        '<div class="dos-columnas">' +
          '<section class="caja"><div class="caja-cab"><h2>Laboral · próximas entregas</h2><a href="#/laboral">Ver tablero</a></div>' +
            '<div class="lista">' + (lab.length ? lab.map((t) => tarjetaTarea(t, false)).join('') : vacio('No hay entregas pendientes.')) + '</div></section>' +
          '<section class="caja"><div class="caja-cab"><h2>Pagos · próximos</h2><a href="#/pagos">Ver todos</a></div>' +
            '<div class="lista">' + (pag.length ? pag.map((g) => (g.l.length > 1 ? tarjetaGrupo(g, false) : tarjetaPago(g.l[0], false))).join('') : vacio('No hay pagos pendientes.')) + '</div></section>' +
        '</div></div>';
    }

    const items = tareasAbiertas().filter((t) => F.diasHasta(t.entrega) <= 1).map((t) => ({ f: t.entrega, html: tarjetaTarea(t, true) }))
      .concat(E.agrupar(pagosPendientes().concat(cobrosPendientes()).filter((p) => F.diasHasta(p.fecha) <= 1).sort(porFecha('fecha')))
        .map((g) => ({ f: g.fecha, html: g.l.length > 1 ? tarjetaGrupo(g, true) : tarjetaPago(g.l[0], true) })))
      .sort((a, b) => a.f.localeCompare(b.f));

    return '<div class="pagina movil">' +
      '<header class="cab"><div><p class="sub">' + h(F.larga(hoy)) + '</p><h1>Hola' + h(nombre) + '</h1></div>' +
      '<div class="acciones">' + botonAvisos(avisos.length + (qHoy ? 1 : 0)) +
      '<a class="btn-icono" href="#/ajustes" aria-label="Ajustes">' + icono('ajustes', 20) + '</a></div></header>' +
      panelAvisos + kpis + tarjetaQuincena() + tarjetaResumen(r, pct, mesNombre, false) +
      '<section class="bloque"><div class="caja-cab sin-borde"><h2>Para hoy</h2><a href="#/laboral">Ver todo</a></div>' +
      '<div class="lista">' + (items.length ? items.map((i) => i.html).join('') : vacio('Nada vence hoy ni mañana. ¡Buen día!')) + '</div></section>' +
      '</div>';
  }

  function botonAvisos(n) {
    return '<button type="button" class="btn-icono" data-accion="avisos" aria-label="Avisos' + (n ? ' (' + n + ')' : '') + '" aria-expanded="' + ui.verAvisos + '">' +
      icono('campana', 20) + (n ? '<span class="globo"></span>' : '') + '</button>';
  }

  function tarjetaResumen(r, pct, mesNombre, compacta) {
    const n = r.delMes.length;
    return '<section class="resumen' + (compacta ? ' compacta' : '') + '">' +
      '<div class="resumen-cab"><p>Pagos de ' + h(mesNombre) + '</p>' + (compacta ? '' : '<p>' + r.nPagados + ' de ' + n + ' pagados</p>') + '</div>' +
      '<p class="resumen-total">' + F.dinero(r.total) + '</p>' +
      '<div class="barra-progreso" role="progressbar" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100" aria-label="Pagado del mes"><div style="width:' + pct + '%"></div></div>' +
      '<p class="resumen-pie">' + (compacta ? r.nPagados + ' de ' + n + ' pagados · ' : '') + (r.falta > 0 ? 'Faltan ' + F.dinero(r.falta) + ' por pagar' : (n ? 'Todo pagado' : 'Sin pagos este mes')) + '</p>' +
      '</section>';
  }

  // ---------- vista: Laboral ----------
  // Texto para buscar sin importar mayúsculas ni tildes ("credito" encuentra "Crédito").
  const normal = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  // Cada palabra escrita debe aparecer en algún lado (el orden no importa).
  function coincide(texto, q) {
    const t = normal(texto);
    return normal(q).split(/\s+/).filter(Boolean).every((w) => t.includes(w));
  }
  function filtrarBusqueda(lista) {
    const q = ui.busqueda.trim();
    let r = lista;
    if (q) r = r.filter((t) => coincide(t.titulo + ' ' + (t.tema || '') + ' ' + (t.notas || '') + ' ' + listaDe(t.subtareas).map((x) => x.texto).join(' ') + ' ' + listaDe(t.seguimientos).map((x) => x.texto).join(' '), q));
    if (ui.temaFiltro) r = r.filter((t) => (t.tema || '') === ui.temaFiltro);
    if (ui.prioFiltro) r = r.filter((t) => (t.prioridad || 'media') === ui.prioFiltro);
    return r;
  }
  const hayFiltroLaboral = () => !!(ui.busqueda.trim() || ui.temaFiltro || ui.prioFiltro);
  function selectsLaboral() {
    const opcionesTema = '<option value="">Tema: todos</option>' + temas().map((t) => '<option' + (t === ui.temaFiltro ? ' selected' : '') + ' value="' + h(t) + '">' + h(t) + '</option>').join('');
    const opcionesPrio = '<option value="">Prioridad: todas</option>' + Object.keys(PRIORIDAD).map((k) => '<option value="' + k + '"' + (k === ui.prioFiltro ? ' selected' : '') + '>' + h(PRIORIDAD[k]) + '</option>').join('');
    return '<label class="oculto" for="tema-filtro">Filtrar por tema</label><select id="tema-filtro" class="campo select">' + opcionesTema + '</select>' +
      '<label class="oculto" for="prio-filtro">Filtrar por prioridad</label><select id="prio-filtro" class="campo select">' + opcionesPrio + '</select>';
  }
  function pieFiltroLaboral(n) {
    if (!hayFiltroLaboral()) return '';
    return '<div class="pie-busqueda"><span class="meta">' + n + (n === 1 ? ' tarea encontrada' : ' tareas encontradas') + '</span>' +
      '<button type="button" class="enlace" data-accion="limpiar-laboral">Quitar filtros</button>' +
      '<button type="button" class="btn secundario chico" data-accion="excel-tareas">Exportar a Excel</button></div>';
  }
  function temas() {
    return Array.from(new Set(tareas().map((t) => t.tema).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'es'));
  }

  function vistaLaboral() {
    if (escritorio.matches) return vistaKanban();
    const todas = filtrarBusqueda(tareas());
    const cuenta = (e) => todas.filter((t) => t.estado === e).length;
    const chips = [['pendiente', 'Pendientes · ' + cuenta('pendiente')], ['en_curso', 'En curso · ' + cuenta('en_curso')], ['hecha', 'Hechas'], ['tema', 'Por tema']]
      .map(([k, txt]) => '<button type="button" class="filtro' + (ui.laboralFiltro === k ? ' activo' : '') + '" data-accion="filtro" data-valor="' + k + '" aria-pressed="' + (ui.laboralFiltro === k) + '">' + h(txt) + '</button>').join('');

    let cuerpo = '';
    const ordenar = (a, b) => porFecha('entrega')(a, b) || (ORDEN_PRIO[a.prioridad] - ORDEN_PRIO[b.prioridad]);
    if (ui.laboralFiltro === 'hecha') {
      const l = todas.filter((t) => t.estado === 'hecha').sort((a, b) => String(b.hechaEl || b.entrega).localeCompare(String(a.hechaEl || a.entrega)));
      cuerpo = l.length ? l.map((t) => tarjetaTarea(t)).join('') : vacio('Aún no has terminado tareas.');
    } else if (ui.laboralFiltro === 'tema') {
      const abiertas = todas.filter((t) => t.estado !== 'hecha');
      const grupos = {};
      abiertas.forEach((t) => { const k = t.tema || 'Sin tema'; (grupos[k] = grupos[k] || []).push(t); });
      const claves = Object.keys(grupos).sort((a, b) => a.localeCompare(b, 'es'));
      cuerpo = claves.length ? claves.map((k) => seccion(k + ' · ' + grupos[k].length, grupos[k].sort(ordenar).map((t) => tarjetaTarea(t)).join(''))).join('') : vacio('No hay tareas abiertas.');
    } else {
      const l = todas.filter((t) => t.estado === ui.laboralFiltro).sort(ordenar);
      const g1 = l.filter((t) => F.diasHasta(t.entrega) <= 0);
      const g2 = l.filter((t) => { const d = F.diasHasta(t.entrega); return d >= 1 && d <= 3; });
      const g3 = l.filter((t) => F.diasHasta(t.entrega) > 3);
      cuerpo = (g1.length ? seccion('Vencidas y hoy', g1.map((t) => tarjetaTarea(t)).join('')) : '') +
        (g2.length ? seccion('Próximos días', g2.map((t) => tarjetaTarea(t)).join('')) : '') +
        (g3.length ? seccion('Más adelante', g3.map((t) => tarjetaTarea(t)).join('')) : '');
      if (!l.length) cuerpo = vacio(ui.laboralFiltro === 'pendiente' ? 'No tienes tareas pendientes. Toca + para crear una.' : 'No hay tareas en curso.');
    }

    return '<div class="pagina movil">' +
      '<header class="cab columna"><div class="cab-fila"><h1>Laboral</h1>' +
      '<button type="button" class="btn-icono' + (hayFiltroLaboral() ? ' con-filtro' : '') + '" data-accion="buscar" aria-label="Buscar y filtrar" aria-expanded="' + ui.buscando + '">' + icono('buscar', 20) + '</button></div>' +
      (ui.buscando ? '<label class="oculto" for="buscar">Buscar tarea o cliente</label><input id="buscar" class="campo" type="search" placeholder="Buscar tarea, cliente o nota" value="' + h(ui.busqueda) + '">' +
        '<div class="selects-busqueda">' + selectsLaboral() + '</div>' + pieFiltroLaboral(todas.length) : '') +
      '<div class="filtros">' + chips + '</div></header>' +
      '<div class="lista">' + cuerpo + '</div>' + fab('#/tarea/nueva', 'Nueva tarea') + '</div>';
  }

  function vistaKanban() {
    const todas = filtrarBusqueda(tareas());
    const cols = [['pendiente', 'Pendiente'], ['en_curso', 'En curso'], ['hecha', 'Hecha']];
    const tarjetaK = (t) => {
      const hecha = t.estado === 'hecha';
      const u = F.urgencia(t.entrega, hecha);
      const meta = hecha ? (t.tema ? h(t.tema) + ' · ' : '') + 'Entregada ' + F.corta(t.hechaEl || t.entrega)
        : (t.tema ? h(t.tema) + ' · ' : '') + h(PRIORIDAD[t.prioridad] || '') + ' · Entrega ' + F.corta(t.entrega);
      return '<article class="tk u-' + u + (!hecha && F.diasHasta(t.entrega) < 0 ? ' vencida' : '') + '" draggable="true" data-id="' + h(t.id) + '">' +
        '<div class="fila-titulo"><button type="button" class="titulo" data-accion="editar-tarea" data-id="' + h(t.id) + '">' + h(t.titulo) + '</button>' + pill(t.entrega, hecha, 'Hecha') + '</div>' +
        '<p class="meta">' + meta + '</p>' +
        ((chipAvance(t) || textoSeguimiento(t)) ? '<div class="chips">' + chipAvance(t) + (textoSeguimiento(t) ? '<span class="meta">' + h(textoSeguimiento(t)) + '</span>' : '') + '</div>' : '') +
        '<div class="tk-barra" aria-hidden="true"></div></article>';
    };
    const columnas = cols.map(([k, nombre]) => {
      let l = todas.filter((t) => t.estado === k);
      l = k === 'hecha' ? l.sort((a, b) => String(b.hechaEl || '').localeCompare(String(a.hechaEl || ''))) : l.sort(porFecha('entrega'));
      return '<section class="columna-k" data-estado="' + k + '" aria-label="' + nombre + '"><h2>' + nombre + '<span>' + l.length + '</span></h2>' +
        '<div class="zona">' + (l.length ? l.map(tarjetaK).join('') : '<p class="vacio">Arrastra aquí</p>') + '</div></section>';
    }).join('');
    return '<div class="pagina">' +
      '<header class="cab-escritorio centro"><h1>Laboral</h1><div class="acciones">' +
      '<label class="oculto" for="buscar">Buscar tarea o cliente</label><input id="buscar" class="campo buscar" type="search" placeholder="Buscar tarea, cliente o nota" value="' + h(ui.busqueda) + '">' +
      selectsLaboral() +
      '<a class="btn" href="#/tarea/nueva">+ Nueva tarea</a></div></header>' +
      (hayFiltroLaboral() ? pieFiltroLaboral(todas.length) : '<p class="ayuda">Arrastra una tarjeta de una columna a otra para cambiar su estado.</p>') +
      '<div class="kanban">' + columnas + '</div></div>';
  }

  // ---------- búsqueda en Pagos ----------
  // Busca en todos los meses: pagos, cuotas y lo que te deben (préstamos que hiciste).
  const ESTADOS_PAGO = [['', 'Todos'], ['pendiente', 'Por pagar'], ['pagado', 'Pagados'], ['cobro', 'Te deben']];
  const modoResultadosPagos = () => ui.pagosBuscando && !!(ui.pagosBusqueda.trim() || ui.pagosEstado);
  function textoDePago(p) {
    const v = Math.round(Number(p.monto) || 0);
    return [p.concepto, p.planNombre, p.contraparte, p.paraPersona, p.notas, p.tipo === 'cobro' ? 'te paga préstamo cobro' : catDe(p),
      v, v.toLocaleString('es-CO').replace(/,/g, '.'), p.fecha ? F.corta(p.fecha) + ' ' + F.MESES[F.aFecha(p.fecha).getMonth()] : ''].filter(Boolean).join(' ');
  }
  function resultadosPagos() {
    const q = ui.pagosBusqueda.trim();
    const est = ui.pagosEstado;
    return todos().filter((p) => (!q || coincide(textoDePago(p), q)) &&
      (!est || (est === 'pendiente' ? !p.pagado && p.tipo !== 'cobro' : est === 'pagado' ? !!p.pagado && p.tipo !== 'cobro' : p.tipo === 'cobro')) &&
      (!ui.pagosCat || (p.tipo !== 'cobro' && catDe(p) === ui.pagosCat)))
      .sort((x, y) => String(x.fecha || '9999').localeCompare(String(y.fecha || '9999')));
  }
  function buscadorPagos(catsFiltro) {
    return '<label class="oculto" for="buscar-pagos">Buscar pagos</label><input id="buscar-pagos" class="campo" type="search" placeholder="Concepto, entidad, persona o valor" value="' + h(ui.pagosBusqueda) + '">' +
      '<div class="filtros" role="group" aria-label="Filtrar por estado">' +
      ESTADOS_PAGO.map(([k, txt]) => '<button type="button" class="filtro' + (ui.pagosEstado === k ? ' activo' : '') + '" data-accion="estado-pagos" data-valor="' + k + '" aria-pressed="' + (ui.pagosEstado === k) + '">' + h(txt) + '</button>').join('') + '</div>' +
      (catsFiltro.length ? '<label class="oculto" for="cat-buscar">Filtrar por categoría</label><select id="cat-buscar" class="campo select">' +
        '<option value="">Categoría: todas</option>' + catsFiltro.map((c) => '<option value="' + h(c) + '"' + (c === ui.pagosCat ? ' selected' : '') + '>' + h(c) + '</option>').join('') + '</select>' : '');
  }
  const MAX_RESULTADOS = 200;
  function vistaResultadosPagos() {
    const l = resultadosPagos();
    const cats = Array.from(new Set(categorias().concat(pagos().map(catDe)))).filter((c) => pagos().some((p) => catDe(p) === c));
    const total = sumaMontos(l);
    const pend = sumaMontos(l.filter((p) => !p.pagado));
    const grupos = [];
    l.slice(0, MAX_RESULTADOS).forEach((p) => {
      const k = String(p.fecha || '').slice(0, 7) || 'sin';
      const g = grupos.find((x) => x.k === k);
      if (g) g.l.push(p); else grupos.push({ k, l: [p] });
    });
    const tituloMes = (k) => (k === 'sin' ? 'Sin fecha' : textoMes(k));
    const cuerpo = grupos.map((g) => '<p class="seccion seccion-q"><span>' + h(tituloMes(g.k)) + ' · ' + g.l.length + '</span><span>' + F.dinero(sumaMontos(g.l)) + '</span></p>' +
      g.l.map((p) => (p.pagado ? filaPagado(p) : tarjetaPago(p))).join('')).join('');
    return '<div class="pagina' + (escritorio.matches ? ' angosta' : ' movil') + '">' +
      '<header class="cab columna"><div class="cab-fila"><h1>Pagos</h1>' +
      '<button type="button" class="btn-icono con-filtro" data-accion="buscar-pagos" aria-label="Cerrar búsqueda" aria-expanded="true">' + icono('x', 20) + '</button></div>' +
      buscadorPagos(cats) +
      '<div class="totales"><div><p>' + l.length + (l.length === 1 ? ' resultado' : ' resultados') + '</p><strong>' + F.dinero(total) + '</strong></div>' +
      '<div><p>' + (ui.pagosEstado === 'cobro' ? 'Por recibir' : 'Por pagar') + '</p><strong class="' + (pend > 0 ? 't-urgente' : 't-ok') + '">' + F.dinero(pend) + '</strong></div></div>' +
      '<div class="pie-busqueda"><span class="meta">En todos los meses</span><button type="button" class="enlace" data-accion="limpiar-pagos">Quitar filtros</button>' +
      (l.length ? '<button type="button" class="btn secundario chico" data-accion="excel-pagos">Exportar a Excel</button>' : '') + '</div>' +
      '</header>' +
      '<div class="lista">' + (l.length ? cuerpo : vacio('No hay pagos que coincidan con la búsqueda.')) +
      (l.length > MAX_RESULTADOS ? '<p class="ayuda">Se muestran los primeros ' + MAX_RESULTADOS + '. Exporta a Excel para verlos todos.</p>' : '') + '</div>' +
      (escritorio.matches ? '' : fab('#/pago/nuevo', 'Nuevo pago')) + '</div>';
  }

  // ---------- vista: Pagos ----------
  function vistaPagos() {
    if (modoResultadosPagos()) return vistaResultadosPagos();
    const hoyD = new Date();
    if (!ui.pagosMes) ui.pagosMes = { a: hoyD.getFullYear(), m: hoyD.getMonth() };
    const { a, m } = ui.pagosMes;
    const rTodo = resumenMes(a, m);
    const esMesActual = a === hoyD.getFullYear() && m === hoyD.getMonth();
    const atrasadosTodo = esMesActual ? pagosPendientes().filter((p) => p.fecha < F.iso(new Date(a, m, 1))).sort(porFecha('fecha')) : [];
    // Categorías que tienen pagos en este mes (o atrasados): son los filtros que se muestran.
    const usadas = rTodo.delMes.concat(atrasadosTodo).map(catDe);
    const catsMes = Array.from(new Set(categorias().concat(usadas))).filter((c) => usadas.includes(c));
    if (ui.pagosCat && !catsMes.includes(ui.pagosCat)) catsMes.push(ui.pagosCat);
    const cat = ui.pagosCat;
    const enCat = (p) => !cat || catDe(p) === cat;
    const delMesCat = rTodo.delMes.filter(enCat);
    const r = {
      delMes: delMesCat,
      total: delMesCat.reduce((s, p) => s + Number(p.monto || 0), 0),
      falta: delMesCat.filter((p) => !p.pagado).reduce((s, p) => s + Number(p.monto || 0), 0),
    };
    const pendientesMes = r.delMes.filter((p) => !p.pagado).sort(porFecha('fecha'));
    const atrasados = atrasadosTodo.filter(enCat);
    const urgentes = atrasados.concat(pendientesMes.filter((p) => F.diasHasta(p.fecha) <= 0));
    const proximos = pendientesMes.filter((p) => F.diasHasta(p.fecha) > 0);
    const pagadosL = r.delMes.filter((p) => p.pagado).sort((x, y) => String(y.pagadoEl || '').localeCompare(String(x.pagadoEl || '')));
    const porPagar = r.falta + atrasados.reduce((s, p) => s + Number(p.monto || 0), 0);
    const sigMes = esMesActual && (hoyD.getDate() >= 25 || !urgentes.length && !proximos.length)
      ? resumenMes(m === 11 ? a + 1 : a, (m + 1) % 12).delMes.filter((p) => !p.pagado && enCat(p)).sort(porFecha('fecha')) : [];

    return '<div class="pagina' + (escritorio.matches ? ' angosta' : ' movil') + '">' +
      '<header class="cab columna"><div class="cab-fila"><h1>Pagos</h1>' +
      '<button type="button" class="btn-icono buscar-pagos" data-accion="buscar-pagos" aria-label="Buscar y filtrar pagos" aria-expanded="' + ui.pagosBuscando + '">' + icono('buscar', 20) + '</button>' +
      '<div class="mes-nav"><button type="button" class="btn-icono plano" data-accion="mes-pagos" data-valor="-1" aria-label="Mes anterior">' + icono('izq', 20) + '</button>' +
      '<span>' + h(F.nombreMes(m)) + (a !== hoyD.getFullYear() ? ' ' + a : '') + '</span>' +
      '<button type="button" class="btn-icono plano" data-accion="mes-pagos" data-valor="1" aria-label="Mes siguiente">' + icono('der', 20) + '</button></div></div>' +
      pestanasPagos('mes') +
      (ui.pagosBuscando ? buscadorPagos([]) : '') +
      porPagarMes(porPagar, r, m, cat, atrasados.length) +
      // Los filtros por categoría solo aparecen al buscar o cuando hay uno puesto (para poder quitarlo).
      ((ui.pagosBuscando || cat) && catsMes.length > 1 ? '<div class="filtros" role="group" aria-label="Filtrar por categoría">' +
        [['', 'Todas']].concat(catsMes.map((c) => [c, c])).map(([k, txt]) => '<button type="button" class="filtro' + (cat === k ? ' activo' : '') + '" data-accion="filtro-cat" data-valor="' + h(k) + '" aria-pressed="' + (cat === k) + '">' + h(txt) + '</button>').join('') +
        '</div>' : '') +
      (escritorio.matches ? '<a class="btn" href="#/agregar">+ Agregar</a>' : '') + '</header>' +
      '<div class="lista">' +
        (urgentes.length ? seccion('Vencidos y de hoy', tarjetasPagos(urgentes)) : '') +
        gruposPorQuincena(proximos) +
        // Si el mes se está acabando (desde el 25) o ya no queda nada, también lo del mes que sigue.
        (sigMes.length ? seccion('Ya viene ' + F.MESES[(m + 1) % 12] + ' · ' + F.dinero(sumaMontos(sigMes)), tarjetasPagos(sigMes)) : '') +
        (!urgentes.length && !proximos.length && !sigMes.length ? vacio(r.delMes.length ? 'Todo pagado este mes.' : (cat ? 'No hay pagos de ' + cat + ' en este mes.' : 'No hay pagos en este mes. Toca + para agregar uno.')) : '') +
        (pagadosL.length ? '<details class="mini plegable"><summary>Ya pagados en ' + F.MESES[m] + ' · ' + pagadosL.length + ' · ' + F.dinero(sumaMontos(pagadosL)) + '</summary>' + pagadosL.map(filaPagado).join('') + '</details>' : '') +
        // El reparto por categoría queda plegado al final: tocar una fila filtra la lista.
        (!cat && catsMes.length > 1 ? '<details class="mini plegable"><summary>Por categoría</summary>' + resumenCategorias(rTodo.delMes, catsMes) + '</details>' : '') +
      '</div>' + (escritorio.matches ? '' : fab('#/agregar', 'Agregar')) + '</div>';
  }
  // Lo primero que se ve en Pagos: cuánto falta por pagar y cuánto va pagado del mes.
  function porPagarMes(porPagar, r, m, cat, nAtrasados) {
    const pagado = r.total - r.falta;
    const pct = r.total ? Math.round(pagado / r.total * 100) : 0;
    return '<section class="por-pagar"><p class="lbl">Por pagar' + (cat ? ' · ' + h(cat) : '') + '</p>' +
      '<p class="grande ' + (porPagar > 0 ? 't-urgente' : 't-ok') + '">' + F.dinero(porPagar) + '</p>' +
      '<span class="barra-cat" aria-hidden="true"><span style="width:' + pct + '%"></span></span>' +
      '<p class="meta">Pagado ' + F.dinero(pagado) + ' de ' + F.dinero(r.total) + ' en ' + h(F.MESES[m]) + (nAtrasados ? ' · incluye vencidos de antes' : '') + '</p></section>';
  }

  // Pagos próximos agrupados por la quincena con la que se pagan.
  function gruposPorQuincena(lista) {
    const grupos = [];
    lista.forEach((p) => {
      const q = Q.quincenaDe(p.fecha, diasQ());
      const g = grupos.find((x) => x.q === q);
      if (g) g.l.push(p); else grupos.push({ q, l: [p] });
    });
    return grupos.map((g) => '<p class="seccion seccion-q"><span>Con la quincena del ' + h(F.corta(g.q)) + '</span><span>' + F.dinero(sumaMontos(g.l)) + '</span></p>' +
      tarjetasPagos(g.l)).join('');
  }

  // Cuánto suma cada categoría en el mes y cuánto falta. Tocar una fila la filtra.
  function resumenCategorias(delMes, cats) {
    const filas = cats.map((c) => {
      const l = delMes.filter((p) => catDe(p) === c);
      const total = l.reduce((s, p) => s + Number(p.monto || 0), 0);
      const falta = l.filter((p) => !p.pagado).reduce((s, p) => s + Number(p.monto || 0), 0);
      return { c, total, falta };
    }).filter((x) => x.total > 0).sort((x, y) => y.total - x.total);
    if (!filas.length) return '';
    const max = filas[0].total;
    return '<section class="por-cat" aria-label="Pagos por categoría">' +
      filas.map((x) => '<button type="button" class="fila-cat" data-accion="filtro-cat" data-valor="' + h(x.c) + '">' +
        '<span class="fila-cat-cab"><span class="crece">' + h(x.c) + '</span><strong>' + F.dinero(x.total) + '</strong></span>' +
        '<span class="barra-cat" aria-hidden="true"><span style="width:' + Math.max(4, Math.round(x.total / max * 100)) + '%"></span></span>' +
        '<span class="meta">' + (x.falta > 0 ? 'Faltan ' + F.dinero(x.falta) : 'Todo pagado') + '</span></button>').join('') +
      '</section>';
  }

  // ---------- vista: Cuotas y préstamos ----------
  // Un "plan" es una compra a cuotas o un préstamo que hiciste: cada cuota es un documento en pagos
  // con plan (id), planNombre, contraparte (tarjeta o persona), cuota, cuotas y, en préstamos, tipo 'cobro'.
  // Fecha corta con el año, para el detalle de un crédito (sus cuotas cruzan varios años): "15 dic 2026".
  const cortaAnio = (iso) => F.corta(iso) + ' ' + String(iso).slice(0, 4);
  function cuotasDe(planId) { return todos().filter((p) => p.plan === planId).sort((a, b) => a.cuota - b.cuota); }
  // compra = compra a cuotas · deuda = préstamo que te hicieron · prestamo = préstamo que hiciste (cobro).
  const tipoPlan = (p) => (p.tipo === 'cobro' ? 'prestamo' : p.planTipo === 'deuda' ? 'deuda' : 'compra');
  function planes(tipo) {
    const mapa = {};
    todos().filter((p) => p.plan && tipoPlan(p) === tipo).forEach((p) => { (mapa[p.plan] = mapa[p.plan] || []).push(p); });
    return Object.keys(mapa).map((id) => infoPlan(id, mapa[id].sort((a, b) => a.cuota - b.cuota)));
  }
  function infoPlan(id, l) {
    const p0 = l[0];
    const pend = l.filter((x) => !x.pagado);
    if (p0.rodante) {
      const act = pend.slice().sort(porFecha('fecha'))[0] || null;
      const proj = act ? proyeccionRodante(act) : [];
      return {
        id, l, nombre: p0.planNombre, contraparte: p0.contraparte || '', tipo: tipoPlan(p0), rodante: true, proyeccion: proj,
        total: Number(p0.planTotal) || 0, cuotas: Number(p0.cuotas) || 1, pagadas: act ? Number(act.cuota) - 1 : Number(p0.cuotas) || 1,
        falta: proj.reduce((s2, q) => s2 + q.monto, 0), proxima: act, ultima: proj.length ? proj[proj.length - 1].fecha : l[l.length - 1].fecha,
        nota: p0.planNota || '', paraPersona: '', vinculo: '',
      };
    }
    return {
      id, l, nombre: p0.planNombre, contraparte: p0.contraparte || '', tipo: tipoPlan(p0),
      total: Number(p0.planTotal) || l.reduce((s, x) => s + Number(x.monto || 0), 0), cuotas: p0.cuotas || l.length,
      pagadas: l.filter((x) => x.pagado).length, falta: sumaMontos(pend), proxima: pend.sort(porFecha('fecha'))[0] || null,
      ultima: l[l.length - 1].fecha, nota: p0.planNota || '',
      // Préstamo sacado a tu nombre para otra persona: la deuda guarda para quién es y ambos planes se enlazan.
      paraPersona: p0.paraPersona || '', vinculo: p0.vinculo || '',
    };
  }
  // Fecha de la compra (las que vienen de la tarjeta la guardan; si no, la primera cuota).
  const fechaDeCompra = (x) => x.l[0].fechaCompra || '';
  // Nombre sin la fecha pegada al final (así se guardaban antes: "Apple.com/bill 1 mar").
  function nombreSinFecha(x) {
    const fc = fechaDeCompra(x);
    return fc && x.nombre ? x.nombre.replace(new RegExp('\\s+' + F.corta(fc).replace(' ', '\\s+') + '$', 'i'), '') : x.nombre;
  }
  const ordenCompra = (a, b) => (b.falta > 0) - (a.falta > 0) || String(fechaDeCompra(a) || (a.proxima ? a.proxima.fecha : '9')).localeCompare(String(fechaDeCompra(b) || (b.proxima ? b.proxima.fecha : '9')));
  const tasaMV = (ea) => Math.round((Math.pow(1 + ea / 100, 1 / 12) - 1) * 10000) / 100;
  const txtTasa = (ea) => String(tasaMV(ea)).replace('.', ',') + ' % M.V. · ' + String(Math.round(ea * 100) / 100).replace('.', ',') + ' % E.A.';
  // Fila corta de una compra: nombre y lo que falta (saldo) arriba; abajo en qué cuota va y la próxima.
  // Fecha de compra, valor y tasa quedan en el detalle (al tocarla).
  function filaCompra(x) {
    const act = x.proxima;
    const pct = x.cuotas ? Math.round(x.pagadas / x.cuotas * 100) : 0;
    const saldo = saldoCompra(x);
    const meta = act ? 'Cuota ' + act.cuota + ' de ' + x.cuotas + ' · ' + F.dinero(act.monto) + ' el ' + F.corta(act.fecha) : x.cuotas + ' de ' + x.cuotas + ' pagadas';
    return '<button type="button" class="fila-plan" data-accion="ver-plan" data-id="' + h(x.id) + '">' +
      '<span class="fila-cat-cab"><span class="crece">' + h(nombreSinFecha(x)) + '</span><strong>' + (act ? F.dinero(saldo) : 'Terminada') + '</strong></span>' +
      '<span class="barra-cat" aria-hidden="true"><span style="width:' + pct + '%"></span></span>' +
      '<span class="meta">' + h(meta) + '</span></button>';
  }
  // Lo que se debe de una compra, como en el extracto: el saldo después de la cuota que toca.
  const saldoCompra = (x) => x.rodante ? (x.proxima ? Math.max(0, (Number(x.proxima.saldoCap) || 0) - (Number(x.proxima.capital) || 0)) : 0) : x.falta;
  // Compras agrupadas por descripción (comercio). Un grupo de varias se abre para ver cada compra por fecha y cuotas.
  function listaAgrupada(lista, fila) {
    const grupos = [];
    const mapa = {};
    lista.forEach((x) => {
      if (x.tipo !== 'compra') { grupos.push({ sola: x }); return; }
      const k = (x.contraparte || '').toLowerCase() + '|' + String(nombreSinFecha(x) || '').trim().toLowerCase();
      if (!mapa[k]) { mapa[k] = { k, l: [] }; grupos.push(mapa[k]); }
      mapa[k].l.push(x);
    });
    return grupos.map((g) => {
      if (g.sola) return fila(g.sola);
      if (g.l.length === 1) return fila(g.l[0]);
      const l = g.l.slice().sort((a, b) => String(fechaDeCompra(a)).localeCompare(String(fechaDeCompra(b))));
      const saldo = l.reduce((s2, x) => s2 + saldoCompra(x), 0);
      const total = l.reduce((s2, x) => s2 + (x.total || 0), 0);
      const cuotaMes = l.reduce((s2, x) => s2 + (x.proxima ? Number(x.proxima.monto) || 0 : 0), 0);
      const prox = l.map((x) => x.proxima && x.proxima.fecha).filter(Boolean).sort()[0];
      const f1 = fechaDeCompra(l[0]), f2 = fechaDeCompra(l[l.length - 1]);
      const abierto = ui.gruposAbiertos.has(g.k);
      return '<details class="grupo-compras" data-grupo="' + h(g.k) + '"' + (abierto ? ' open' : '') + '><summary class="fila-plan">' +
        '<span class="fila-cat-cab"><span class="crece">' + h(nombreSinFecha(l[0])) + '</span><strong>' + F.dinero(saldo) + '</strong></span>' +
        '<span class="meta">' + h([l.length + ' compras', cuotaMes ? 'cuotas ' + F.dinero(cuotaMes) + (prox ? ' el ' + F.corta(prox) : '') : ''].filter(Boolean).join(' · ')) + '</span></summary>' +
        '<div class="por-cat">' + l.map(fila).join('') + '</div></details>';
    }).join('');
  }
  function filaPlan(x) {
    if (x.tipo === 'compra') return filaCompra(x);
    const pct = x.cuotas ? Math.round(x.pagadas / x.cuotas * 100) : 0;
    const prestamo = x.tipo === 'prestamo';
    const prox = x.proxima ? (prestamo ? 'Próximo cobro ' : 'Próxima cuota ') + F.corta(x.proxima.fecha) + ' · ' + F.dinero(x.proxima.monto) : (prestamo ? 'Te pagó todo' : 'Terminada');
    return '<button type="button" class="fila-plan" data-accion="ver-plan" data-id="' + h(x.id) + '">' +
      '<span class="fila-cat-cab"><span class="crece">' + h(prestamo || x.tipo === 'deuda' ? x.contraparte : x.nombre) + '</span><strong>' + x.pagadas + ' de ' + x.cuotas + '</strong></span>' +
      '<span class="barra-cat" aria-hidden="true"><span style="width:' + pct + '%"></span></span>' +
      '<span class="meta">' + (x.falta > 0 ? (x.l[0].saldoEntidad ? 'Saldo ' + F.dinero(x.l[0].saldoEntidad) : (prestamo ? 'Te debe ' : 'Faltan ') + F.dinero(x.falta)) + ' · ' : '') + h(prox) + (x.paraPersona ? ' · para ' + h(x.paraPersona) : '') + (x.vinculo && prestamo ? ' · sacado en ' + h(planVinculado(x).contraparte || 'una entidad') : '') + ((prestamo || x.tipo === 'deuda') && x.nombre !== x.contraparte && x.nombre && !/^Préstamo (de|en) /.test(x.nombre) ? ' · ' + h(x.nombre) : '') + '</span></button>';
  }
  // ---------- Pagos: pestañas "Mis pagos", "Para otros" y "Le presté" ----------
  function pestanasPagos(act) {
    return '<nav class="seg-pagos" aria-label="Secciones de Pagos">' +
      [['mes', 'Mis pagos', '#/pagos'], ['otros', 'Para otros', '#/para-otros'], ['cobros', 'Le presté', '#/me-deben']].map(([k, txt, href]) =>
        '<a href="' + href + '"' + (k === act ? ' class="activo" aria-current="page"' : '') + '>' + h(txt) + '</a>').join('') + '</nav>';
  }
  const porProxima = (a, b) => (b.falta > 0) - (a.falta > 0) || String(a.proxima ? a.proxima.fecha : '9').localeCompare(String(b.proxima ? b.proxima.fecha : '9'));
  // Dentro de una entidad, el préstamo se nombra por su descripción (la entidad ya está en el título).
  function filaEnEntidad(x) {
    if (x.tipo !== 'deuda') return filaPlan(x);
    const nombre = x.nombre && !/^Préstamo de /.test(x.nombre) ? x.nombre : 'Préstamo';
    return filaPlan(Object.assign({}, x, { contraparte: nombre }));
  }
  // Compras y préstamos que debes, juntos por entidad (Addi, cada tarjeta, cada banco o persona).
  function entidadesDeuda() {
    const clave = (n) => String(n || '').trim().toLowerCase();
    const mapa = {};
    const lista = [];
    const ent = (nombre, k) => { if (!mapa[k]) { mapa[k] = { nombre, l: [] }; lista.push(mapa[k]); } return mapa[k]; };
    nombresTarjetas().forEach((n) => { ent(n, clave(n)).tj = true; });
    planes('compra').concat(planes('deuda')).forEach((x) => ent(x.contraparte || 'Otras compras', clave(x.contraparte) || '~').l.push(x));
    lista.forEach((e) => {
      e.activos = e.l.filter((x) => x.falta > 0);
      e.terminados = e.l.filter((x) => x.falta <= 0);
      e.falta = e.activos.reduce((s2, x) => s2 + x.falta, 0);
    });
    return lista.sort((a, b) => (b.activos.length > 0) - (a.activos.length > 0) || b.falta - a.falta || a.nombre.localeCompare(b.nombre, 'es'));
  }
  function bloqueEntidad(e) {
    const activos = e.activos.slice().sort((a, b) => (a.tipo === 'compra' && b.tipo === 'compra' ? ordenCompra(a, b) : porProxima(a, b)));
    return '<section class="bloque entidad"><div class="caja-cab sin-borde"><h2>' + h(e.nombre) + '</h2>' +
      (e.falta > 0 ? '<span class="meta">Debes ' + F.dinero(e.falta) + '</span>' : '') + '</div>' +
      '<div class="por-cat">' + (e.tj ? filaTarjeta(infoTarjeta(e.nombre)) : '') +
      // En una tarjeta con muchas compras, la lista queda plegada para que la página no sea interminable.
      (activos.length && e.tj && activos.length > 3
        ? '<details class="mini plegable" data-grupo="' + h('ent|' + e.nombre.toLowerCase()) + '"' + (ui.gruposAbiertos.has('ent|' + e.nombre.toLowerCase()) ? ' open' : '') + '><summary>Compras y créditos · ' + activos.length + '</summary><div class="por-cat">' + listaAgrupada(activos, filaEnEntidad) + '</div></details>'
        : activos.length ? listaAgrupada(activos, filaEnEntidad) : (e.tj ? '' : vacio('Sin cuotas pendientes.'))) + '</div>' +
      (e.terminados.length ? '<details class="terminadas"><summary>Terminadas · ' + e.terminados.length + '</summary><div class="por-cat">' + e.terminados.map(filaEnEntidad).join('') + '</div></details>' : '') +
      '</section>';
  }
  function vistaCuotas() {
    const ents = entidadesDeuda();
    const mes = F.hoyIso().slice(0, 7);
    const deudaActiva = planes('deuda').some((x) => x.falta > 0);
    const activos = [].concat(...ents.map((e) => e.activos));
    const tuyo = activos.filter((x) => !x.paraPersona).reduce((s2, x) => s2 + x.falta, 0);
    const deOtros = activos.filter((x) => x.paraPersona).reduce((s2, x) => s2 + x.falta, 0);
    return '<div class="pagina' + (escritorio.matches ? ' angosta' : ' movil') + '">' +
      '<header class="cab columna"><div class="cab-fila"><h1>Deudas</h1></div><p class="meta">Tus créditos, compras a cuotas, cupos y tarjetas, por entidad.</p></header>' +
      '<div class="totales"><div><p>Debes (tuyo)</p><strong class="t-urgente">' + F.dinero(tuyo) + '</strong></div>' +
      '<div><p>A tu nombre para otros</p><strong>' + F.dinero(deOtros) + '</strong></div></div>' +
      '<div class="acciones-deudas"><a class="btn" href="#/plan/nuevo/compra">+ Compra o préstamo</a><a class="btn secundario" href="#/tarjeta/nueva">+ Cupo o tarjeta</a><a class="btn secundario" href="#/creditos/pegar">Pegar créditos</a></div>' +
      (ents.length ? ents.map(bloqueEntidad).join('') : vacio('No tienes deudas a cuotas. Agrega tus compras con tarjeta, tus créditos de Addi o los préstamos del banco.')) +
      (deudaActiva ? '<a class="vinculo" href="#/salir-deudas"><span class="crece"><strong>Plan para salir de los préstamos</strong><br><span class="meta">Qué préstamo abonar primero y cuándo quedas libre</span></span>' + icono('der', 18) + '</a>' : '') +
      (escritorio.matches ? '' : fab('#/plan/nuevo/compra', 'Nueva compra o préstamo a cuotas')) + '</div>';
  }
  // ---------- Agregar: una sola entrada con las 4 opciones ----------
  function vistaAgregar() {
    const op = (href, titulo, txt) => '<a class="vinculo opcion-agregar" href="' + href + '"><span class="crece"><strong>' + titulo + '</strong><br><span class="meta">' + txt + '</span></span>' + icono('der', 18) + '</a>';
    return '<div class="pagina' + (escritorio.matches ? ' angosta' : ' movil') + '">' +
      '<header class="cab-form"><a href="#/pagos" class="enlace" data-atras>Cancelar</a><h1>¿Qué quieres anotar?</h1><span class="relleno"></span></header>' +
      '<div class="bloque">' +
      op('#/pago/nuevo', 'Un pago mío', 'Arriendo, servicios, plataformas, mercado. Puede repetirse cada mes.') +
      op('#/plan/nuevo/compra', 'Una compra o crédito mío a cuotas', 'Con Addi, tarjeta, banco o Nequi. Lo pagas tú.') +
      op('#/creditos/pegar', 'Pegar créditos de una entidad', 'Copia la tabla de créditos del portal (libranza, fondo, banco) y se crean todos de una vez.') +
      op('#/plan/nuevo/otro', 'Un crédito o compra para otra persona', 'Está a tu nombre, tú pagas a la entidad y la persona te va pagando.') +
      op('#/plan/nuevo/prestamo', 'Le presté plata a alguien', 'De tu plata, y te paga en cuotas con las fechas que acuerden.') +
      '</div></div>';
  }
  // ---------- Pegar créditos de una entidad (libranza, portal del fondo, banco) ----------
  // Cada línea es un crédito, como se copia de la tabla del portal: obligación, descripción, fecha del préstamo,
  // valor inicial, saldo para cancelar, valor para ponerse al día (opcional), fecha de vencimiento, valor de la
  // próxima cuota, "cuotas pendientes de total", periodicidad y tasa. El orden de los valores es el de la tabla.
  const MES_TXT = { ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9, set: 9, oct: 10, nov: 11, dic: 12, jan: 1, apr: 4, aug: 8, dec: 12 };
  function leerCreditoLinea(linea) {
    let t = ' ' + String(linea || '').replace(/\t/g, ' ').replace(/\s+/g, ' ') + ' ';
    if (!t.trim()) return null;
    // Primas: "6 primas de 400,000" o "primas 6 x 400.000" (se cobran en junio y diciembre).
    let primas = 0, prima = 0;
    t = t.replace(/(?:\bprimas?\s*:?\s*(\d{1,2})|\b(\d{1,2})\s*primas?)\s*(?:de|x|por)?\s*\$?\s*(\d[\d.,]*)/i, (m, a, b, v) => {
      primas = Number(a || b); prima = Number(String(v).replace(/[.,]\d{2}$/, '').replace(/[.,]/g, '')); return ' ';
    });
    const fechas = [];
    t = t.replace(/\b([A-Za-zÁÉÍÓÚáéíóú]{3})[a-zé]*\.?\s+(\d{1,2})\s+de\s+(\d{4})\b/g, (m, mes, d, a) => {
      const n = MES_TXT[mes.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')];
      if (n) fechas.push(a + '-' + String(n).padStart(2, '0') + '-' + String(d).padStart(2, '0'));
      return ' ';
    });
    t = t.replace(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g, (m, d, mes, a) => { fechas.push(a + '-' + mes.padStart(2, '0') + '-' + d.padStart(2, '0')); return ' '; });
    let obligacion = '';
    t = t.replace(/\b(\d{1,3}\s?-\s?\d{5,})\b/, (m) => { obligacion = m.replace(/\s/g, ''); return ' '; });
    let pend = 0, total = 0;
    t = t.replace(/\b(\d{1,3})\s+de\s+(\d{1,3})\b/, (m, a, b) => { pend = Number(a); total = Number(b); return ' '; });
    const frecM = t.match(/\b(quincenal|mensual)\b/i);
    const frecuencia = frecM && /quincenal/i.test(frecM[1]) ? 'quincenas' : 'mensual';
    if (frecM) t = t.replace(frecM[0], ' ');
    // Tasa: el último número pequeño con decimales (14.4 o 14,4) o el último número menor que 100.
    const montos = [];
    let tasa = 0;
    const toks = t.match(/\$?\s?\d[\d.,]*/g) || [];
    toks.forEach((tok) => {
      const limpio = tok.replace(/[$\s]/g, '');
      if (/^\d{1,3}([.,]\d{3})+([.,]\d{2})?$/.test(limpio) || /^\d{4,}$/.test(limpio)) montos.push(Math.round(Number(limpio.replace(/[.,]\d{2}$/, '').replace(/[.,]/g, ''))));
      else if (/^\d{1,2}([.,]\d{1,3})?$/.test(limpio)) tasa = Number(limpio.replace(',', '.'));
      else if (/^0$/.test(limpio)) montos.push(0);
    });
    const desc = t.replace(/\$?\s?\d[\d.,]*/g, ' ').replace(/[|;]/g, ' ').replace(/\s+/g, ' ').trim();
    const m = montos;
    // inicial, saldo, al día, cuota (si hay 4) o inicial, saldo, cuota (si hay 3)
    const r = m.length >= 4 ? { inicial: m[0], saldo: m[1], alDia: m[2], cuota: m[3] } : m.length === 3 ? { inicial: m[0], saldo: m[1], alDia: 0, cuota: m[2] } : null;
    if (!r || !r.cuota || !pend) return { error: 'No entendí esta línea: falta el valor de la cuota o "cuotas pendientes de total".', linea: String(linea).trim() };
    const nombre = desc ? desc.toLowerCase().replace(/(^|\s|-)\S/g, (x) => x.toUpperCase()).replace(/\s*-\s*/g, ' - ') : 'Crédito';
    return Object.assign(r, {
      obligacion, nombre, fechaPrestamo: fechas[0] || '', proxima: fechas[1] || fechas[0] || '', pend, total: Math.max(total, pend), frecuencia, tasa,
      primas: primas && prima ? primas : 0, prima: primas ? prima : 0,
    });
  }
  function leerCreditos(texto) {
    return String(texto || '').split(/\r?\n/).filter((l) => l.trim() && !/total obligaciones|obligaci[oó]n\s+descripci/i.test(l)).map(leerCreditoLinea).filter(Boolean);
  }
  const yaExisteObligacion = (o) => !!o && pagos().some((p) => p.obligacion === o);
  const planDeObligacion = (o) => { const p = o && pagos().find((x) => x.obligacion === o && x.plan); return p ? p.plan : ''; };
  // Fechas de las primas: el 15 de junio y de diciembre, desde un mes después del desembolso.
  function fechasPrimas(desde, n) {
    const out = [];
    const d = F.aFecha(desde);
    let a = d.getFullYear(), m = d.getMonth() + 1;
    while (out.length < n) {
      const f = a + '-' + String(m).padStart(2, '0') + '-15';
      if ((m === 6 || m === 12) && f > desde) out.push(f);
      m++; if (m > 12) { m = 1; a++; }
    }
    return out;
  }
  // Arma las cuotas de un crédito pegado: cuotas normales (valor según la entidad, puede cambiar por
  // intereses: al pagar se pide el valor real) y primas. Las pagadas se cuentan desde la próxima cuota hacia atrás.
  function cuotasCredito(c, hoy) {
    const P = c.primas > 0 && c.total > c.primas ? c.primas : 0;
    const fp = P ? fechasPrimas(F.sumarDias(c.fechaPrestamo || hoy, 30), P) : [];
    const vencidas = fp.filter((f) => f < hoy).length;
    const vencidasSinPagar = c.prima ? Math.min(vencidas, Math.floor((c.alDia || 0) / c.prima)) : 0;
    const primasPagadas = vencidas - vencidasSinPagar;
    const R = c.total - P;
    const pendReg = Math.max(0, Math.min(R, c.pend - (P - primasPagadas)));
    const pagadasReg = R - pendReg;
    const proxima = c.proxima && c.proxima >= c.fechaPrestamo ? c.proxima : hoy;
    const l = [];
    for (let i = 1; i <= R; i++) {
      const fecha = c.frecuencia === 'quincenas' ? quincenaMas(proxima, i - 1 - pagadasReg) : F.sumarMeses(proxima, i - 1 - pagadasReg, F.aFecha(proxima).getDate());
      l.push({ fecha, monto: c.cuota, pagado: i <= pagadasReg, variable: true });
    }
    fp.forEach((fecha, k) => l.push({ fecha, monto: c.prima, pagado: k < primasPagadas, prima: true }));
    l.sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.prima ? -1 : 1));
    return { l, alDiaResto: Math.max(0, (c.alDia || 0) - vencidasSinPagar * (c.prima || 0)), primasVencidas: vencidasSinPagar };
  }
  function vistaPegarCreditos() {
    const ent = ui.credEntidad || '';
    return '<div class="pagina form">' + cabForm('Pegar créditos', '#/deudas') +
      '<form id="form-creditos" class="formulario" novalidate>' +
      '<p class="ayuda">Copia la tabla de créditos del portal de tu entidad (libranza, fondo, banco) y pégala aquí. Cada fila es un crédito. Se crean como préstamos que debes, con sus cuotas pendientes y fechas. Si pegas un crédito que ya está, se actualiza (valor de la cuota, saldo, pendientes).</p>' +
      '<p class="ayuda">¿Tiene primas? Agrega al final de su línea, por ejemplo: <strong>6 primas de 400,000</strong> (se cobran en junio y diciembre).</p>' +
      '<div class="campo-grupo"><label class="lbl" for="cr-entidad">Entidad</label><input id="cr-entidad" name="entidad" class="campo" required maxlength="60" list="cr-lista" value="' + h(ent) + '" placeholder="Ej.: Colsubsidio">' +
        '<datalist id="cr-lista">' + acreedoresUsados().map((t) => '<option value="' + h(t) + '">').join('') + '</datalist></div>' +
      '<div class="campo-grupo"><label class="lbl" for="cr-texto">Créditos</label><textarea id="cr-texto" name="texto" class="campo area" rows="6" placeholder="10-251075306  CREDITO LIBRE INVERSION  Sep 25 de 2025  8,500,000  4,083,367  1,000,000  Dic 31 de 2026  120,183  22 de 52  Quincenal  14.4">' + h(ui.credTexto || '') + '</textarea></div>' +
      interruptor('cr-aldia', 'alDia', true, 'Anotar lo que debo para ponerme al día', 'Si la tabla trae "valor para colocarse al día", se crea un pago pendiente para hoy con ese valor.') +
      '<div id="cr-vista" class="cr-vista" role="status"></div>' +
      '<p class="error-form" role="alert"></p>' +
      '<div class="pie-form"><button type="submit" class="btn grande" id="cr-guardar">Guardar créditos</button></div>' +
      '</form></div>';
  }
  function mostrarCreditos() {
    const f = document.getElementById('form-creditos');
    const out = document.getElementById('cr-vista');
    if (!f || !out) return;
    ui.credTexto = f.elements.texto.value; ui.credEntidad = f.elements.entidad.value;
    const l = leerCreditos(f.elements.texto.value);
    const buenos = l.filter((c) => !c.error);
    out.innerHTML = l.map((c) => c.error
      ? '<div class="cr-item malo"><p>' + h(c.error) + '</p><p class="meta">' + h(c.linea) + '</p></div>'
      : '<div class="cr-item' + (yaExisteObligacion(c.obligacion) ? ' repetido' : '') + '"><div class="fila-cat-cab"><strong class="crece">' + h(c.nombre) + '</strong><strong>' + F.dinero(c.cuota) + '</strong></div>' +
        '<p class="meta">' + [c.obligacion ? 'Obligación ' + c.obligacion : '', c.pend + ' de ' + c.total + ' cuotas pendientes', c.frecuencia === 'quincenas' ? 'quincenal' : 'mensual',
          c.proxima ? 'próxima ' + F.corta(c.proxima) + ' ' + c.proxima.slice(0, 4) : 'sin fecha', 'saldo ' + F.dinero(c.saldo), c.tasa ? 'tasa ' + String(c.tasa).replace('.', ',') + ' %' : ''].filter(Boolean).join(' · ') + '</p>' +
        (c.primas ? '<p class="meta">' + c.primas + (c.primas === 1 ? ' prima de ' : ' primas de ') + F.dinero(c.prima) + ' (15 de junio y 15 de diciembre)</p>' : '') +
        (c.alDia ? '<p class="meta t-pronto">Para ponerte al día: ' + F.dinero(c.alDia) + (c.primas && c.alDia >= c.prima && c.alDia % c.prima === 0 ? ' (la prima vencida)' : '') + '</p>' : '') +
        (yaExisteObligacion(c.obligacion) ? '<p class="meta">Ya está en la app: se actualiza con estos datos, sin duplicar.</p>' : '') + '</div>').join('') +
      (l.length ? '' : '');
    const btn = document.getElementById('cr-guardar');
    if (btn) btn.textContent = buenos.length ? 'Guardar ' + buenos.length + (buenos.length === 1 ? ' crédito' : ' créditos') : 'Guardar créditos';
  }
  function guardarCreditos(f, fd, err) {
    const entidad = String(fd.get('entidad') || '').trim();
    if (!entidad) { err.textContent = 'Escribe la entidad.'; f.entidad.focus(); return; }
    const l = leerCreditos(fd.get('texto')).filter((c) => !c.error);
    if (!l.length) { err.textContent = 'No hay créditos para guardar. Revisa que cada fila tenga el valor de la cuota y "cuotas pendientes de total".'; return; }
    const cat = categorias().includes('Deudas') ? 'Deudas' : 'Otros';
    const hoy = F.hoyIso();
    let nuevos = 0, act = 0;
    l.forEach((c) => {
      const previoId = planDeObligacion(c.obligacion);
      const previas = previoId ? cuotasDe(previoId) : [];
      const id = previoId || S.nuevoId();
      const nombre = previas.length ? previas[0].planNombre : c.nombre + (c.obligacion ? ' ·' + c.obligacion.slice(-4) : '');
      const nota = ['Obligación ' + (c.obligacion || '—'), 'saldo para cancelar ' + F.dinero(c.saldo) + ' (' + F.corta(hoy) + ' ' + hoy.slice(0, 4) + ')', c.tasa ? 'tasa ' + String(c.tasa).replace('.', ',') + ' %' : '',
        c.primas ? c.primas + (c.primas === 1 ? ' prima de ' : ' primas de ') + F.dinero(c.prima) : ''].filter(Boolean).join(' · ');
      const { l: cuotas, alDiaResto } = cuotasCredito(c, hoy);
      const n = cuotas.length;
      cuotas.forEach((q, k) => {
        const i = k + 1;
        let prev = previas.find((x) => x.cuota === i);
        // Manda lo que diga la entidad; de una cuota que ya estaba pagada se conserva el valor real y la fecha.
        const pagada = q.pagado;
        if (!(prev && prev.pagado && pagada)) prev = prev ? Object.assign({}, prev, { pagado: false }) : prev;
        S.upsert('pago', Object.assign({}, prev || {}, {
          id: id + '-' + i, plan: id, planNombre: nombre, contraparte: entidad, planTipo: 'deuda', cuota: i, cuotas: n, planTotal: c.inicial || 0,
          planFrecuencia: c.frecuencia, planNota: nota, obligacion: c.obligacion || '', categoria: (prev && prev.categoria) || cat, avisos: (prev && prev.avisos) || '3,1,0', recurrente: false,
          concepto: (q.prima ? 'Prima de ' : 'Préstamo de ') + entidad + ' (' + nombre + ') · ' + (q.prima ? 'cuota ' : 'cuota ') + i + ' de ' + n, fecha: pagada && prev && prev.pagado ? prev.fecha : q.fecha,
          dia: F.aFecha(q.fecha).getDate(), monto: prev && prev.pagado ? prev.monto : q.monto, variable: !!q.variable, prima: !!q.prima, saldoEntidad: c.saldo || 0, saldoAl: hoy,
          pagado: pagada, pagadoEl: pagada ? ((prev && prev.pagadoEl) || q.fecha) : '',
        }));
      });
      previas.filter((x) => x.cuota > n).forEach((x) => S.eliminar('pago', x.id));
      // Lo de "ponerme al día" que se anotó antes para este crédito (y no se ha pagado) se reemplaza.
      todos().filter((x) => !x.plan && !x.pagado && (x.alDiaDe === c.obligacion || (previas.length && x.concepto === entidad + ' · ponerme al día (' + nombre + ')'))).forEach((x) => S.eliminar('pago', x.id));
      if (fd.get('alDia') && alDiaResto > 0) {
        S.upsert('pago', { id: 'aldia-' + (c.obligacion || id), alDiaDe: c.obligacion || '', concepto: entidad + ' · ponerme al día (' + nombre + ')', monto: alDiaResto, fecha: hoy, categoria: cat, pagado: false, recurrente: false, avisos: '3,1,0' });
      }
      if (previas.length) act++; else nuevos++;
    });
    ui.credTexto = '';
    volverTras('#/deudas');
    toast([nuevos ? nuevos + (nuevos === 1 ? ' crédito nuevo' : ' créditos nuevos') : '', act ? act + (act === 1 ? ' actualizado' : ' actualizados') : ''].filter(Boolean).join(' y ') + ' de ' + entidad);
  }
  // ---------- Personas: lo que te deben ----------
  const clavePersona = (n) => String(n || '').trim().toLowerCase();
  // Días en que le pagan a otra persona (su quincena o su mes), para poner sus cuotas en esos días.
  // Un día = cada mes; dos = cada quincena. Si cae en fin de semana o festivo, el día hábil anterior.
  const personasPagoCfg = () => (Array.isArray(st.personasPago) ? st.personasPago : []);
  function diasPagoDe(nombre) {
    const c = personasPagoCfg().find((x) => clavePersona(x.nombre) === clavePersona(nombre));
    const d = c && Array.isArray(c.dias) ? c.dias.map(Number).filter((x) => x >= 1 && x <= 31) : [];
    return d.length ? d : null;
  }
  // El día de pago de la persona en esa fecha o el siguiente.
  function diaPagoDesde(iso, dias) { return Q.esQuincena(iso, dias) ? iso : Q.quincenaSiguiente(iso, dias); }
  function diaPagoMas(iso, pasos, dias) {
    let f = diaPagoDesde(iso, dias);
    for (let k = 0; k < pasos; k++) f = Q.quincenaSiguiente(f, dias);
    return f;
  }
  // Lo que te repone de un crédito a tu nombre vuelve a las mismas fechas en que pagas a la entidad (cuota por cuota).
  function cuotasAFechasEntidad(planId) {
    const l = cuotasDe(planId);
    const ent = l[0] && l[0].vinculo ? cuotasDe(l[0].vinculo) : [];
    if (!ent.length) return 0;
    let n = 0;
    l.filter((c) => !c.pagado).forEach((c) => {
      const e = ent.find((q) => q.cuota === c.cuota);
      if (!e || !e.fecha || e.fecha === c.fecha) return;
      S.upsert('pago', Object.assign({}, c, { fecha: e.fecha, dia: F.aFecha(e.fecha).getDate(), fechaPrevia: c.fecha, frecPrevia: c.planFrecuencia || '' }));
      n++;
    });
    l.filter((c) => c.planFrecuencia !== 'entidad').forEach((c) => S.upsert('pago', Object.assign({}, todos().find((x) => x.id === c.id) || c, { planFrecuencia: 'entidad' })));
    return n;
  }
  // Deshace el último cambio de fechas de un crédito (las cuotas sin marcar vuelven a la fecha que tenían).
  function deshacerFechas(planId) {
    const l = cuotasDe(planId).filter((c) => !c.pagado && c.fechaPrevia);
    const frec = (l.find((c) => c.frecPrevia) || {}).frecPrevia;
    l.forEach((c) => { const d = Object.assign({}, c, { fecha: c.fechaPrevia, dia: F.aFecha(c.fechaPrevia).getDate() }); delete d.fechaPrevia; delete d.frecPrevia; S.upsert('pago', d); });
    if (frec) cuotasDe(planId).forEach((c) => S.upsert('pago', Object.assign({}, c, { planFrecuencia: frec })));
    return l.length;
  }
  // Fecha escrita como 2027-01-08, 8/01/2027 o 8-1-2027.
  function leerFechaTexto(t) {
    // La primera fecha de la fila (la columna fecha va antes que pagadoEl y actualizado).
    const iso = String(t).match(/\b(\d{4})-(\d{1,2})-(\d{1,2})/), dmy = String(t).match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\b/);
    if (iso && (!dmy || iso.index < dmy.index)) return iso[1] + '-' + iso[2].padStart(2, '0') + '-' + iso[3].padStart(2, '0');
    return dmy ? dmy[3] + '-' + dmy[2].padStart(2, '0') + '-' + dmy[1].padStart(2, '0') : '';
  }
  // Recuperar fechas pegando filas de una copia (la Hoja de Google): cada fila con el id de la cuota y su fecha.
  function filasRestaurar(nombre, texto) {
    const mias = cobros().filter((c) => !c.pagado && clavePersona(c.contraparte) === clavePersona(nombre));
    const out = [];
    String(texto || '').split(/\r?\n/).forEach((linea) => {
      const partes = linea.split(/\t|;|,(?=\S)/).map((x) => x.trim());
      const c = mias.find((q) => partes.includes(q.id));
      const sinId = partes.filter((x) => x !== (c && c.id)).join(' ');
      const f = c ? leerFechaTexto(sinId) : '';
      if (c && f && f !== c.fecha && !out.some((o) => o.c.id === c.id)) out.push({ c, fecha: f });
    });
    return out;
  }
  function vistaRestaurar(nombre) {
    return '<div class="pagina form">' + cabForm('Recuperar fechas', '#/persona/' + encodeURIComponent(nombre)) +
      '<form id="form-restaurar" class="formulario" novalidate>' +
      '<p class="ayuda">Si tu Hoja de Google tiene una copia de antes del cambio: ábrela, ve a <strong>Archivo ▸ Historial de versiones</strong>, elige una versión de antes y, en la pestaña Pagos, copia las filas de los cobros a ' + h(nombre) + ' (desde la columna <strong>id</strong> hasta la columna <strong>fecha</strong>). Pégalas aquí.</p>' +
      '<div class="campo-grupo"><label class="lbl" for="rs-txt">Filas copiadas</label><textarea id="rs-txt" name="texto" class="campo area" rows="8" placeholder="abc123-2	Cobro a ' + h(nombre) + ' · cuota 2 de 6	100000	8/01/2027"></textarea></div>' +
      '<p class="calculo" id="rs-res" role="status">Pega las filas para ver qué cuotas cambian.</p>' +
      '<p class="error-form" role="alert"></p>' +
      '<div class="pie-form"><button type="submit" class="btn grande">Recuperar estas fechas</button></div>' +
      '<input type="hidden" name="persona" value="' + h(nombre) + '"></form></div>';
  }
  function mostrarRestaurar() {
    const f = document.getElementById('form-restaurar'), out = document.getElementById('rs-res');
    if (!f || !out) return;
    const l = filasRestaurar(f.elements.persona.value, f.elements.texto.value);
    out.innerHTML = l.length ? l.length + (l.length === 1 ? ' cuota cambia' : ' cuotas cambian') + ':<br>' + l.slice(0, 12).map((o) => h(o.c.planNombre || 'Cuota') + ' · cuota ' + o.c.cuota + ': ' + h(F.corta(o.c.fecha)) + ' → <strong>' + h(F.corta(o.fecha)) + '</strong>').join('<br>') + (l.length > 12 ? '<br>…' : '')
      : (f.elements.texto.value.trim() ? 'No encontré cuotas sin marcar de ' + h(f.elements.persona.value) + ' con otra fecha en lo que pegaste. Revisa que vaya la columna id.' : 'Pega las filas para ver qué cuotas cambian.');
  }
  function guardarRestaurar(f, fd, err) {
    const nombre = String(fd.get('persona') || '');
    const l = filasRestaurar(nombre, fd.get('texto'));
    if (!l.length) { err.textContent = 'No hay fechas para recuperar en lo que pegaste.'; return; }
    l.forEach((o) => S.upsert('pago', Object.assign({}, o.c, { fecha: o.fecha, dia: F.aFecha(o.fecha).getDate(), fechaPrevia: o.c.fecha })));
    volverTras('#/persona/' + encodeURIComponent(nombre));
    toast(l.length + (l.length === 1 ? ' fecha recuperada' : ' fechas recuperadas'));
  }
  function textoDiasPago(d) { return d.length === 1 ? 'cada mes, el ' + d[0] : 'cada quincena, el ' + d.slice(0, -1).join(', ') + ' y el ' + d[d.length - 1]; }
  // Cuotas que la persona te debe dar (sin marcar) que no caen en sus días de pago.
  function cuotasFueraDePago(nombre, planId) {
    const dias = diasPagoDe(nombre);
    if (!dias) return [];
    return cobros().filter((c) => !c.pagado && clavePersona(c.contraparte) === clavePersona(nombre) && (!planId || c.plan === planId) && c.fecha && !Q.esQuincena(c.fecha, dias));
  }
  // Pasa cada cuota sin marcar de un crédito al día de pago de la persona en su fecha o el siguiente.
  function moverCuotasADiasPago(nombre, planId) {
    const dias = diasPagoDe(nombre);
    const l = cuotasFueraDePago(nombre, planId);
    l.forEach((c) => { const f = diaPagoDesde(c.fecha, dias); S.upsert('pago', Object.assign({}, c, { fecha: f, dia: F.aFecha(f).getDate(), planFrecuencia: 'persona', fechaPrevia: c.fecha, frecPrevia: c.planFrecuencia || '' })); });
    // Al editar esos préstamos, las fechas siguen saliendo de sus días de pago.
    const movidas = new Set(l.map((c) => c.id));
    new Set(l.map((c) => c.plan)).forEach((pl) => cuotasDe(pl).filter((c) => !movidas.has(c.id) && c.planFrecuencia !== 'persona')
      .forEach((c) => S.upsert('pago', Object.assign({}, c, { planFrecuencia: 'persona' }))));
    return l.length;
  }
  // Nombre de un préstamo que hiciste, para mostrarlo a la persona.
  function conceptoCobro(x) {
    if (x.vinculo) {
      const d = cuotasDe(x.vinculo)[0];
      if (d) {
        const desc = d.planNombre && !/^Préstamo de /.test(d.planNombre) ? d.planNombre : 'Préstamo';
        return desc + (d.contraparte ? ' (' + d.contraparte + ')' : '');
      }
    }
    return x.nombre && x.nombre !== x.contraparte && !/^Préstamo en /.test(x.nombre) ? x.nombre : (x.nombre || 'Préstamo');
  }
  // Todo lo que una persona te debe: las cuotas que te repone de préstamos a tu nombre y las de tus préstamos.
  // Si un préstamo a tu nombre aún no tiene anotado lo que te repone, se cuentan las cuotas de la entidad.
  function deudaDePersona(nombre) {
    const k = clavePersona(nombre);
    const items = [];
    const pagados = [];
    planes('prestamo').filter((x) => clavePersona(x.contraparte) === k).forEach((x) => {
      const concepto = conceptoCobro(x);
      x.l.forEach((c) => (c.pagado ? pagados : items).push({ id: c.id, plan: x.id, concepto, cuota: c.cuota, cuotas: x.cuotas, monto: Number(c.monto) || 0, fecha: c.fecha, pagadoEl: c.pagadoEl, cobro: true }));
    });
    planes('compra').concat(planes('deuda')).filter((x) => clavePersona(x.paraPersona) === k && !(x.vinculo && cuotasDe(x.vinculo).length)).forEach((x) => {
      const concepto = (x.nombre && !/^Préstamo de /.test(x.nombre) ? x.nombre : 'Préstamo') + ' (' + x.contraparte + ')';
      x.l.filter((c) => !c.pagado).forEach((c) => items.push({ id: c.id, plan: x.id, concepto, cuota: c.cuota, cuotas: x.cuotas, monto: Number(c.monto) || 0, fecha: c.fecha, sinRepone: true }));
    });
    items.sort(porFecha('fecha'));
    pagados.sort((a, b) => String(b.pagadoEl || b.fecha).localeCompare(String(a.pagadoEl || a.fecha)));
    return { nombre, items, pagados, falta: sumaMontos(items), pagado: sumaMontos(pagados) };
  }
  function personasQueDeben() {
    const mapa = {};
    const add = (n) => { if (n && !mapa[clavePersona(n)]) mapa[clavePersona(n)] = n; };
    planes('prestamo').forEach((x) => add(x.contraparte));
    planes('compra').concat(planes('deuda')).forEach((x) => add(x.paraPersona));
    return Object.values(mapa);
  }
  // Lo que se muestra: lo vencido y lo de este mes. Si el mes se está acabando (desde el 25)
  // o ya no queda nada este mes, también lo del mes siguiente. Lo demás queda plegado.
  function finVentana(pend) {
    const hoy = new Date();
    const finMes = F.iso(new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0));
    const finSig = F.iso(new Date(hoy.getFullYear(), hoy.getMonth() + 2, 0));
    return hoy.getDate() >= 25 || !pend.some((c) => String(c.fecha) <= finMes) ? finSig : finMes;
  }
  function tituloVentana(fin) {
    if (fin.slice(0, 7) === F.hoyIso().slice(0, 7)) return 'Este mes';
    return 'Este mes y ' + F.MESES[Number(fin.slice(5, 7)) - 1];
  }
  function enlacePersona(d) {
    return '<a class="enlace-persona" href="#/persona/' + encodeURIComponent(d.nombre) + '">' + icono('der', 14, 2.4) + 'Ver todo y compartir con ' + h(d.nombre) + '</a>';
  }
  // Botón para marcar una cuota (Pagué / Me dio). Si ya está marcada, se toca para desmarcar.
  function marcaCuota(c, txt) {
    if (!c) return '';
    if (c.pagado) {
      const puede = !c.rodante;
      return '<button type="button" class="marca si" ' + (puede ? 'data-accion="desmarcar-cuota" data-id="' + h(c.id) + '"' : 'disabled') + ' aria-label="' + h(txt) + ' el ' + h(F.corta(c.pagadoEl || c.fecha)) + (puede ? '. Toca para desmarcar' : '') + '">' + icono('check', 13, 3) + h(txt) + '</button>';
    }
    return '<button type="button" class="marca no" data-accion="pagado" data-id="' + h(c.id) + '">' + h(txt) + '</button>';
  }
  // Lista corta de cuotas: lo de la ventana a la vista, lo de más adelante y lo ya hecho plegado.
  function listaCuotas(l, txt, verbo, cab, planId) {
    const orden = l.slice().sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)) || a.cuota - b.cuota);
    const pend = orden.filter((c) => !c.pagado), hechas = orden.filter((c) => c.pagado).reverse();
    const fin = finVentana(pend);
    const ya = pend.filter((c) => String(c.fecha) <= fin), luego = pend.filter((c) => String(c.fecha) > fin);
    const fila = (c) => '<li class="' + (c.pagado ? 'hecha' : 'u-' + F.urgencia(c.fecha)) + '">' +
      '<span class="crece"><strong>' + F.dinero(c.monto) + '</strong><span class="meta">Cuota ' + c.cuota + ' de ' + c.cuotas + ' · ' +
      (c.pagado ? verbo + ' el ' + F.corta(c.pagadoEl || c.fecha) : h(F.etiquetaPlazo(c.fecha)) + (F.diasHasta(c.fecha) > 3 ? '' : ' · ' + F.corta(c.fecha))) + '</span></span>' +
      marcaCuota(c, txt) + '</li>';
    return '<div class="lado">' +
      (cab ? '<button type="button" class="cab-lado" data-accion="ver-plan" data-id="' + h(planId) + '"><span class="crece">' + cab + '</span>' + icono('der', 16) + '</button>' : '') +
      (ya.length ? '<ol class="cuotas-dobles">' + ya.map(fila).join('') + '</ol>'
        : '<p class="meta nada">' + (pend.length ? 'Nada este mes. La siguiente es el ' + F.corta(pend[0].fecha) + '.' : (verbo === 'Pagada' ? 'Ya pagaste todo.' : 'Ya te pagó todo.')) + '</p>') +
      (luego.length || hechas.length ? '<div class="plegables">' +
        (luego.length ? '<details class="mini"><summary>Más adelante · ' + luego.length + ' · ' + F.dinero(sumaMontos(luego)) + '</summary><ol class="cuotas-dobles">' + luego.map(fila).join('') + '</ol></details>' : '') +
        (hechas.length ? '<details class="mini"><summary>' + icono('check', 12, 3) + ' ' + h(txt) + ' · ' + hechas.length + ' de ' + l.length + '</summary><ol class="cuotas-dobles">' + hechas.map(fila).join('') + '</ol></details>' : '') +
        '</div>' : '') +
      '</div>';
  }
  // Una columna de la tarjeta "Para otros": la próxima cuota de un lado (lo que pagas o lo que te dan),
  // con su botón. El detalle completo está al tocar la cabecera.
  function ladoProximo(l, quien, txt, planId, listo) {
    const pend = l.filter((c) => !c.pagado).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)) || a.cuota - b.cuota);
    const c = pend[0];
    const fin = finVentana(pend);
    const masMes = pend.slice(1).filter((q) => String(q.fecha) <= fin).length;
    return '<div class="lado-prox' + (c ? ' u-' + F.urgencia(c.fecha) : '') + '">' +
      '<button type="button" class="quien" data-accion="ver-plan" data-id="' + h(planId) + '">' + quien + icono('der', 13, 2.4) + '</button>' +
      (c ? '<strong class="monto-prox">' + F.dinero(c.monto) + '</strong>' +
        '<span class="meta cuando u-' + F.urgencia(c.fecha) + '">' + h(F.diasHasta(c.fecha) < 0 ? 'Vencida · ' + F.corta(c.fecha) : F.corta(c.fecha)) + ' · ' + c.cuota + '/' + c.cuotas + '</span>' +
        (masMes ? '<span class="meta">y ' + masMes + ' más este mes</span>' : '') + marcaCuota(c, txt)
        : '<span class="meta listo">' + icono('check', 12, 3) + ' ' + h(listo) + '</span>') +
      '</div>';
  }
  // Un crédito a tu nombre para otra persona: lo que pagas a la entidad y lo que te repone, lado a lado.
  function tarjetaParaOtro(x, persona) {
    const otro = x.vinculo ? planVinculado(x) : null;
    const nombre = x.nombre && !/^Préstamo de /.test(x.nombre) ? x.nombre : 'Préstamo';
    const pagado = sumaMontos(x.l.filter((c) => c.pagado));
    const conRepone = !!(otro && otro.id);
    const recibido = conRepone ? sumaMontos(otro.l.filter((c) => c.pagado)) : 0;
    const adelantado = conRepone ? pagado - recibido : 0;
    const falta = conRepone ? Math.max(0, otro.falta) : Math.max(0, x.falta);
    return '<article class="para-otro">' +
      '<div class="para-otro-cab"><span class="crece"><strong>' + h(nombre) + '</strong><span class="meta">' + h(x.contraparte || 'Entidad') + '</span></span>' +
        '<span class="falta"><span class="meta">' + (conRepone ? 'Te debe' : 'Falta pagar') + '</span><strong class="' + (conRepone ? 't-ok' : '') + '">' + F.dinero(falta) + '</strong></span></div>' +
      '<div class="dos-lados">' +
        ladoProximo(x.l, 'Pagas a ' + h(x.contraparte || 'la entidad'), 'Pagué', x.id, 'Ya pagaste todo') +
        (conRepone ? ladoProximo(otro.l, 'Te paga ' + h(persona), 'Me dio', otro.id, 'Ya te pagó todo')
          : '<div class="lado-prox repone"><span class="quien">¿Cómo te paga ' + h(persona) + '?</span>' +
            '<button type="button" class="btn secundario chico" data-accion="repone-igual" data-id="' + h(x.id) + '">Igual que la entidad</button>' +
            '<a class="btn secundario chico" href="#/plan/nuevo/prestamo/' + encodeURIComponent(x.id) + '">Otras fechas</a></div>') +
      '</div>' +
      (adelantado > 0 ? '<p class="nota-plata">Has puesto ' + F.dinero(adelantado) + ' más de lo que ' + h(persona) + ' te ha dado.</p>' : '') +
      '</article>';
  }
  // Pestaña "Para otros": créditos o compras a tu nombre que otra persona te repone, por persona.
  function vistaParaOtros() {
    const deudas = planes('compra').concat(planes('deuda')).filter((x) => x.paraPersona).sort(porProxima);
    const nombres = [];
    deudas.forEach((x) => { if (!nombres.some((n) => clavePersona(n) === clavePersona(x.paraPersona))) nombres.push(x.paraPersona); });
    const mes = F.hoyIso().slice(0, 7);
    const delMes = (l) => l.filter((c) => !c.pagado && fechaBase(c).slice(0, 7) <= mes);
    const bloques = nombres.map((n) => {
      const suyas = deudas.filter((x) => clavePersona(x.paraPersona) === clavePersona(n));
      const activas = suyas.filter((x) => x.falta > 0 || (x.vinculo && planVinculado(x).falta > 0));
      const terminadas = suyas.filter((x) => !activas.includes(x));
      const d = deudaDePersona(n);
      return { n, falta: d.falta, html: '<section class="bloque persona-otros">' +
        '<a class="cab-persona" href="#/persona/' + encodeURIComponent(n) + '"><span class="avatar" aria-hidden="true">' + h(n.trim().charAt(0).toUpperCase()) + '</span>' +
          '<span class="crece"><strong>' + h(n) + '</strong><span class="meta">' + (d.falta > 0 ? 'Te debe ' + F.dinero(d.falta) : 'Al día') + ' · ver todo y compartir</span></span>' + icono('der', 16) + '</a>' +
        (activas.length ? activas.map((x) => tarjetaParaOtro(x, n)).join('') : vacio('Ya está todo pagado.')) +
        (terminadas.length ? '<details class="terminadas"><summary>Terminados · ' + terminadas.length + '</summary><div class="por-cat">' + terminadas.map(filaPlan).join('') + '</div></details>' : '') +
        '</section>' };
    }).sort((a, b) => b.falta - a.falta);
    const pagasMes = sumaMontos([].concat(...deudas.map((x) => delMes(x.l))));
    const recibesMes = sumaMontos([].concat(...deudas.map((x) => (x.vinculo ? delMes(cuotasDe(x.vinculo)) : []))));
    const teDeben = bloques.reduce((s2, b) => s2 + b.falta, 0);
    return '<div class="pagina' + (escritorio.matches ? ' angosta' : ' movil') + '">' +
      '<header class="cab columna"><div class="cab-fila"><h1>Pagos</h1></div>' + pestanasPagos('otros') +
      (bloques.length ? '<section class="por-pagar"><p class="lbl">Te deben</p><p class="grande t-ok">' + F.dinero(teDeben) + '</p>' +
        '<p class="meta">' + (pagasMes ? 'Este mes pagas ' + F.dinero(pagasMes) + ' a las entidades' : 'Este mes ya pagaste a las entidades') + ' · ' + (recibesMes ? 'te deben dar ' + F.dinero(recibesMes) : 'ya te dieron lo del mes') + '</p></section>' : '') +
      (escritorio.matches ? '<a class="btn" href="#/plan/nuevo/otro">+ Crédito o compra para otra persona</a>' : '') +
      '</header>' +
      (bloques.length ? bloques.map((b) => b.html).join('') : vacio('Aquí van los créditos o compras a tu nombre que otra persona te va pagando. Toca + para agregar uno.')) +
      (escritorio.matches ? '' : fab('#/plan/nuevo/otro', 'Nuevo crédito para otra persona')) + '</div>';
  }
  // Pestaña "Le presté": préstamos de tu plata a otras personas, por persona.
  function vistaMeDeben() {
    const prestamos = planes('prestamo').filter((x) => !x.vinculo).sort(porProxima);
    const nombres = [];
    prestamos.forEach((x) => { if (!nombres.some((n) => clavePersona(n) === clavePersona(x.contraparte))) nombres.push(x.contraparte); });
    const mes = F.hoyIso().slice(0, 7);
    const tarjeta = (x) => {
      const recibido = sumaMontos(x.l.filter((c) => c.pagado));
      const titulo = x.nombre && x.nombre !== x.contraparte ? x.nombre : 'Préstamo';
      return '<div class="credito-otro"><div class="cab-credito"><strong>' + h(titulo) + '</strong>' +
        '<span class="saldos"><span>Prestaste <b>' + F.dinero(x.total) + '</b></span><span>Te dio <b>' + F.dinero(recibido) + '</b></span>' +
        '<span>Te debe <b class="t-ok">' + F.dinero(Math.max(0, x.falta)) + '</b></span></span></div>' +
        listaCuotas(x.l, 'Me dio', 'Te la dio', 'Cuotas · ' + x.pagadas + ' de ' + x.cuotas + ' <span class="meta">Toca para cambiar fechas o valores</span>', x.id) + '</div>';
    };
    const bloques = nombres.map((n) => {
      const suyos = prestamos.filter((x) => clavePersona(x.contraparte) === clavePersona(n));
      const act = suyos.filter((x) => x.falta > 0), ter = suyos.filter((x) => x.falta <= 0);
      const falta = act.reduce((s2, x) => s2 + x.falta, 0);
      return { falta, html: '<section class="bloque persona"><div class="caja-cab sin-borde"><h2>' + h(n) + '</h2>' + (falta > 0 ? '<span class="meta">Te debe ' + F.dinero(falta) + '</span>' : '') + '</div>' +
        (act.length ? act.map(tarjeta).join('') : vacio('Ya te pagó todo.')) +
        (ter.length ? '<details class="terminadas"><summary>Ya te pagó · ' + ter.length + '</summary><div class="por-cat">' + ter.map(filaPlan).join('') + '</div></details>' : '') +
        enlacePersona(deudaDePersona(n)) + '</section>' };
    }).sort((a, b) => b.falta - a.falta);
    const esteMes = sumaMontos([].concat(...prestamos.map((x) => x.l.filter((c) => !c.pagado && String(c.fecha).slice(0, 7) <= mes))));
    return '<div class="pagina' + (escritorio.matches ? ' angosta' : ' movil') + '">' +
      '<header class="cab columna"><div class="cab-fila"><h1>Pagos</h1></div>' + pestanasPagos('cobros') +
      '<div class="totales"><div><p>Te deben</p><strong class="t-ok">' + F.dinero(bloques.reduce((s2, b) => s2 + b.falta, 0)) + '</strong></div>' +
      '<div><p>Por recibir este mes</p><strong>' + F.dinero(esteMes) + '</strong></div></div>' +
      '<div class="acciones-deudas"><a class="btn" href="#/plan/nuevo/prestamo">+ Le presté a alguien</a></div>' +
      '</header>' +
      (bloques.length ? bloques.map((b) => b.html).join('') : vacio('Nadie te debe plata por ahora.')) +
      (escritorio.matches ? '' : fab('#/plan/nuevo/prestamo', 'Nuevo préstamo que hiciste')) + '</div>';
  }
  // Página de una persona: cuánto te debe, lo de este mes para marcar y el mensaje listo para enviarle.
  function ventanaPersona(d) {
    const fin = finVentana(d.items);
    return { fin, ya: d.items.filter((it) => it.fecha <= fin), luego: d.items.filter((it) => it.fecha > fin) };
  }
  function textoCompartir(d, v) {
    const pesos = (n) => F.dinero(n).replace(/ /g, ' ');
    const lineas = ['Hola ' + d.nombre.trim().split(/\s+/)[0] + ' 👋'];
    if (v.ya.length) {
      lineas.push('Te comparto lo de ' + tituloVentana(v.fin).toLowerCase() + ':', '');
      v.ya.forEach((it) => lineas.push('• ' + it.concepto + ', cuota ' + it.cuota + ' de ' + it.cuotas + ' (' + F.corta(it.fecha) + '): ' + pesos(it.monto)));
      lineas.push('', 'Total: ' + pesos(sumaMontos(v.ya)));
    }
    if (d.falta > sumaMontos(v.ya)) lineas.push('En total me debes ' + pesos(d.falta) + '.');
    lineas.push('¡Gracias!');
    return lineas.join('\n');
  }
  function vistaPersona(nombre) {
    const d = deudaDePersona(nombre);
    if (!d.items.length && !d.pagados.length) return vacioNoEncontrado('#/me-deben');
    const v = ventanaPersona(d);
    const total = d.falta + d.pagado;
    const pct = total ? Math.round(d.pagado / total * 100) : 100;
    const fila = (it) => {
      const c = it.cobro ? todos().find((p) => p.id === it.id) : null;
      return '<li class="u-' + F.urgencia(it.fecha) + '"><span class="crece"><strong>' + h(it.concepto) + '</strong>' +
        '<span class="meta">Cuota ' + it.cuota + ' de ' + it.cuotas + ' · ' + h(F.etiquetaPlazo(it.fecha)) + (F.diasHasta(it.fecha) > 3 ? '' : ' · ' + F.corta(it.fecha)) + (it.sinRepone ? ' · cuota de la entidad' : '') + '</span></span>' +
        '<span class="monto-fila">' + F.dinero(it.monto) + '</span>' + (c ? marcaCuota(c, 'Me dio') : '') + '</li>';
    };
    const texto = textoCompartir(d, v);
    return '<div class="pagina' + (escritorio.matches ? ' angosta' : ' movil') + '">' +
      '<header class="cab-form"><a href="#/me-deben" class="enlace" data-atras>Volver</a><h1>' + h(d.nombre) + '</h1><span class="relleno"></span></header>' +
      '<section class="hero-persona"><span class="avatar" aria-hidden="true">' + h(d.nombre.trim().charAt(0).toUpperCase()) + '</span>' +
        '<div class="crece"><p>Te debe</p><strong>' + F.dinero(d.falta) + '</strong>' +
        '<div class="barra-progreso" role="progressbar" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100" aria-label="Lo que ya te pagó"><div style="width:' + pct + '%"></div></div>' +
        '<p class="meta">Ya te pagó ' + F.dinero(d.pagado) + (total ? ' de ' + F.dinero(total) : '') + '</p></div></section>' +
      cajaDiasPago(d.nombre) +
      '<section class="bloque"><div class="caja-cab sin-borde"><h2>' + h(tituloVentana(v.fin)) + '</h2><strong>' + F.dinero(sumaMontos(v.ya)) + '</strong></div>' +
        (v.ya.length ? '<ol class="cuotas-dobles tarjeta-lista">' + v.ya.map(fila).join('') + '</ol>' : vacio(d.items.length ? 'Nada por cobrar este mes.' : d.nombre + ' ya te pagó todo.')) +
        (v.luego.length ? '<details class="mini"><summary>Más adelante · ' + v.luego.length + ' cuotas · ' + F.dinero(sumaMontos(v.luego)) + '</summary><ol class="cuotas-dobles tarjeta-lista">' + v.luego.map(fila).join('') + '</ol></details>' : '') +
      '</section>' +
      (d.items.length ? '<section class="compartir"><p class="lbl">Mensaje para ' + h(d.nombre) + '</p><div class="burbuja">' + h(texto).replace(/\n/g, '<br>') + '</div>' +
        '<div class="acciones-deudas"><button type="button" class="btn" data-accion="compartir-persona" data-valor="' + h(d.nombre) + '">' + icono('der', 16, 2.4) + ' Enviar</button>' +
        '<button type="button" class="btn secundario" data-accion="copiar-persona" data-valor="' + h(d.nombre) + '">Copiar</button></div></section>' : '') +
      (d.pagados.length ? '<details class="terminadas"><summary>Lo que ya te pagó · ' + d.pagados.length + '</summary><div class="por-cat">' +
        d.pagados.map((it) => '<div class="fila-plan"><span class="fila-cat-cab"><span class="crece">' + h(it.concepto) + ' · cuota ' + it.cuota + '</span><strong class="t-ok">' + F.dinero(it.monto) + '</strong></span><span class="meta">Te pagó el ' + h(F.corta(it.pagadoEl || it.fecha)) + '</span></div>').join('') + '</div></details>' : '') +
      '</div>';
  }
  // "¿Cuándo le pagan?": sus días de pago, y si hay cuotas por fuera de esos días, el botón para pasarlas.
  function cajaDiasPago(nombre) {
    const dias = diasPagoDe(nombre);
    const enlace = '#/persona/' + encodeURIComponent(nombre) + '/pago';
    // Cada crédito por separado: en los días de pago de la persona o en las fechas de la entidad.
    const creditos = dias ? planes('prestamo').filter((x) => clavePersona(x.contraparte) === clavePersona(nombre) && x.l.some((c) => !c.pagado)) : [];
    const filaCredito = (x) => {
      const pend = x.l.filter((c) => !c.pagado);
      const ent = x.vinculo ? cuotasDe(x.vinculo) : [];
      const entNombre = ent.length ? ent[0].contraparte || 'la entidad' : '';
      const enDias = pend.every((c) => Q.esQuincena(c.fecha, dias));
      const enEnt = ent.length && pend.every((c) => { const e = ent.find((q) => q.cuota === c.cuota); return e && e.fecha === c.fecha; });
      // Si las fechas coinciden con las dos, manda lo que se eligió la última vez.
      const elegido = enDias && (x.l.some((c) => c.planFrecuencia === 'persona') || !enEnt) ? 'dias' : enEnt ? 'ent' : '';
      const boton = (accion, txt, activo) => activo
        ? '<span class="btn chico elegido" aria-current="true">' + icono('check', 13, 3) + h(txt) + '</span>'
        : '<button type="button" class="btn secundario chico" data-accion="' + accion + '" data-id="' + h(x.id) + '" data-valor="' + h(nombre) + '">' + h(txt) + '</button>';
      return '<li><span class="crece"><strong>' + h(conceptoCobro(x)) + '</strong><span class="meta">Próxima: ' + h(F.corta(pend.sort(porFecha('fecha'))[0].fecha)) + '</span></span>' +
        '<span class="elegir-fechas">' + boton('plan-a-dias', 'Sus días de pago', elegido === 'dias') +
        (ent.length ? boton('plan-a-entidad', 'Fechas de ' + entNombre, elegido === 'ent') : '') +
        '<a class="btn secundario chico" href="#/plan/' + encodeURIComponent(x.id) + '/editar">Otras fechas</a>' +
        (pend.some((c) => c.fechaPrevia) ? '<button type="button" class="btn-postergar" data-accion="deshacer-fechas" data-id="' + h(x.id) + '">Deshacer el último cambio</button>' : '') +
        '</span></li>';
    };
    return '<section class="bloque dias-pago"><div class="caja-cab sin-borde"><h2>¿Cuándo le pagan?</h2><a class="enlace" href="' + enlace + '">' + (dias ? 'Cambiar' : 'Anotar') + '</a></div>' +
      (dias ? '<p class="meta">A ' + h(nombre) + ' le pagan ' + h(textoDiasPago(dias)) + '. Elige abajo qué créditos te paga en esos días.</p>'
        : '<p class="meta">Anota si a ' + h(nombre) + ' le pagan cada quincena o cada mes, y qué días. Así sus cuotas quedan en sus días de pago y no en los tuyos.</p>') +
      (creditos.length ? '<p class="lbl">¿En qué fechas te paga cada crédito?</p><ul class="lista-fechas-credito">' + creditos.map(filaCredito).join('') + '</ul>' +
        '<p class="meta">"Otras fechas" abre el crédito para poner cada mes, cada quincena o las fechas que quieras. <a href="#/persona/' + encodeURIComponent(nombre) + '/restaurar">Recuperar fechas de una copia</a></p>' : '') +
      '</section>';
  }
  // En Ajustes: los días de pago de las personas que te deben, cada una con su enlace para anotarlos.
  function seccionDiasPagoPersonas() {
    const nombres = personasQueDeben().sort((a, b) => a.localeCompare(b, 'es'));
    if (!nombres.length) return '';
    return '<section class="bloque"><h2 class="h-sub">Cuándo les pagan a otras personas</h2>' +
      '<p class="ayuda">Para que lo que te repone cada persona quede en su quincena o en su día de pago del mes, no en los tuyos.</p>' +
      '<div class="por-cat">' + nombres.map((n) => {
        const d = diasPagoDe(n);
        return '<a class="fila-plan enlace-fila" href="#/persona/' + encodeURIComponent(n) + '/pago"><span class="fila-cat-cab"><span class="crece">' + h(n) + '</span>' + icono('der', 14, 2.4) + '</span>' +
          '<span class="meta">' + (d ? 'Le pagan ' + h(textoDiasPago(d)) : 'Sin anotar · toca para anotar') + '</span></a>';
      }).join('') + '</div></section>';
  }
  // Formulario: cada cuánto y qué días le pagan a la persona.
  function vistaFormDiasPago(nombre) {
    const dias = diasPagoDe(nombre) || [];
    const mensual = dias.length === 1;
    const conCuotas = cobros().some((c) => !c.pagado && clavePersona(c.contraparte) === clavePersona(nombre));
    const radio = (v, txt, on) => '<label class="chip-radio"><input type="radio" name="frecPago" value="' + v + '"' + (on ? ' checked' : '') + '><span>' + txt + '</span></label>';
    return '<div class="pagina form">' + cabForm('Cuándo le pagan a ' + nombre, '#/persona/' + encodeURIComponent(nombre)) +
      '<form id="form-dias-pago" class="formulario" novalidate>' +
      '<fieldset class="campo-grupo cats-elegir"><legend class="lbl">¿Cada cuánto le pagan?</legend><div class="chips">' +
        radio('quincena', 'Cada quincena', !mensual) + radio('mes', 'Cada mes', mensual) + '</div></fieldset>' +
      '<div class="dos"><div class="campo-grupo"><label class="lbl" for="dp-1" id="dp-1-lbl">' + (mensual ? 'Día del mes' : 'Primera quincena') + '</label><input id="dp-1" name="d1" type="number" inputmode="numeric" min="1" max="31" class="campo" required value="' + h(dias[0] || '') + '" placeholder="Ej.: ' + (mensual ? '30' : '10') + '"></div>' +
      '<div class="campo-grupo" id="dp-2-grupo"' + (mensual ? ' hidden' : '') + '><label class="lbl" for="dp-2">Segunda quincena</label><input id="dp-2" name="d2" type="number" inputmode="numeric" min="1" max="31" class="campo" value="' + h(dias[1] || '') + '" placeholder="Ej.: 25"></div></div>' +
      '<p class="ayuda-campo">Si el día cae en sábado, domingo o festivo, se toma el día hábil anterior. Un 30 o 31 en un mes más corto es el último día.</p>' +
      (conCuotas ? '<p class="ayuda-campo">Guardar no mueve ninguna cuota. Después eliges en su página qué créditos te paga en estos días.</p>' : '') +
      '<p class="error-form" role="alert"></p>' +
      '<div class="pie-form"><button type="submit" class="btn grande">Guardar</button>' +
      (dias.length ? '<button type="button" class="btn secundario" data-accion="quitar-dias-pago" data-valor="' + h(nombre) + '">Quitar</button>' : '') + '</div>' +
      '<input type="hidden" name="persona" value="' + h(nombre) + '">' +
      '</form></div>';
  }
  function guardarDiasPago(f, fd, err) {
    const nombre = String(fd.get('persona') || '').trim();
    const mensual = fd.get('frecPago') === 'mes';
    const leer = (k) => { const v = String(fd.get(k) || '').trim(); return v ? Number(v) : 0; };
    const d1 = leer('d1'), d2 = mensual ? 0 : leer('d2');
    const ok = (n) => Number.isInteger(n) && n >= 1 && n <= 31;
    if (!ok(d1)) { err.textContent = 'Escribe un día entre 1 y 31.'; f.d1.focus(); return; }
    if (!mensual && !ok(d2)) { err.textContent = 'Escribe el día de la segunda quincena (entre 1 y 31), o elige "Cada mes".'; f.d2.focus(); return; }
    const dias = Array.from(new Set([d1, d2].filter(Boolean))).sort((a, b) => a - b);
    S.guardarPersonasPago(personasPagoCfg().filter((x) => clavePersona(x.nombre) !== clavePersona(nombre)).concat([{ nombre, dias }]));
    volverTras('#/persona/' + encodeURIComponent(nombre));
    toast('Guardado: le pagan ' + textoDiasPago(dias) + '. Elige qué créditos van en esos días.');
  }
  async function compartirPersona(nombre, copiar) {
    const d = deudaDePersona(nombre);
    const texto = textoCompartir(d, ventanaPersona(d));
    if (!copiar && navigator.share) {
      try { await navigator.share({ text: texto }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(texto); toast('Mensaje copiado. Pégalo en WhatsApp.'); }
    catch (e) { window.prompt('Copia el mensaje:', texto); }
  }

  const p0Tasa = (x) => Number(x.l[0].tasaEA) || 0;
  function planVinculado(x) {
    const l = x.vinculo ? cuotasDe(x.vinculo) : [];
    return l.length ? infoPlan(x.vinculo, l) : { contraparte: '' };
  }
  // Caja que conecta el préstamo del banco con lo que la persona te repone.
  function cajaVinculo(x) {
    const otro = x.vinculo ? planVinculado(x) : null;
    if (x.tipo !== 'prestamo' && x.paraPersona && !(otro && otro.id)) {
      return '<section class="vinculo"><p>Este préstamo es para <strong>' + h(x.paraPersona) + '</strong>. Anota lo que te va a reponer y en qué fechas.</p>' +
        '<a class="btn secundario" href="#/plan/nuevo/prestamo/' + encodeURIComponent(x.id) + '">Anotar lo que me repone</a></section>';
    }
    if (!otro || !otro.id) return '';
    const txt = x.tipo !== 'prestamo'
      ? h(otro.contraparte) + ' te ha repuesto ' + otro.pagadas + ' de ' + otro.cuotas + (otro.falta > 0 ? ' · te debe ' + F.dinero(otro.falta) : ' · ya te repuso todo')
      : 'Lo sacaste en ' + h(otro.contraparte) + ': llevas ' + otro.pagadas + ' de ' + otro.cuotas + ' cuotas pagadas' + (otro.falta > 0 ? ' · faltan ' + F.dinero(otro.falta) : '');
    return '<button type="button" class="vinculo" data-accion="ver-plan" data-id="' + h(otro.id) + '"><span class="crece">' + txt + '</span>' + icono('der', 18) + '</button>';
  }
  // Cuentas del crédito: lo que se ha pagado (lo anotado de la entidad + las cuotas marcadas después),
  // lo que queda de capital, lo que falta si sigues las cuotas y, aproximado, si pagas todo hoy.
  function finanzasPlan(x) {
    const p0 = x.l[0];
    const conDesglose = x.l.filter((c) => Number(c.interes) || Number(c.capital));
    const pagadasDesglose = conDesglose.filter((c) => c.pagado);
    const pend = x.l.filter((c) => !c.pagado);
    const suma = (l, k) => l.reduce((s2, c) => s2 + Number(c[k] || 0), 0);
    const r = {
      original: Number(p0.planTotal) || 0,
      tieneInt: !!(Number(p0.tasaEA) && Number(p0.saldoInt)),
      capitalPagado: Number(p0.capPag0 || 0) + suma(pagadasDesglose, 'capital'),
      interesesPagados: Number(p0.intPag0 || 0) + suma(pagadasDesglose, 'interes'),
      fianzaPagada: Number(p0.fiaPag0 || 0) + suma(pagadasDesglose, 'fianzaCuota'),
      pagadoCuotas: suma(x.l.filter((c) => c.pagado), 'monto'),
      faltaCuotas: suma(pend, 'monto'), faltaInteres: suma(pend, 'interes'), faltaFianza: suma(pend, 'fianzaCuota'), faltaCapital: suma(pend, 'capital'),
      nPend: pend.length,
    };
    r.capitalPendiente = r.tieneInt ? Math.max(0, Number(p0.saldoInt) - suma(pagadasDesglose, 'capital')) : 0;
    if (x.rodante) {
      const proj = x.proyeccion || [];
      Object.assign(r, { faltaCuotas: proj.reduce((s2, q) => s2 + q.monto, 0), faltaInteres: proj.reduce((s2, q) => s2 + q.interes, 0), faltaCapital: proj.reduce((s2, q) => s2 + q.capital, 0), faltaFianza: 0, nPend: proj.length });
      r.capitalPendiente = x.proxima ? Number(x.proxima.saldoCap) || 0 : 0;
    }
    if (r.tieneInt && r.capitalPendiente) {
      // Interés que se ha ido sumando desde la última fecha de cuota (o desde que lo anotaste) hasta hoy.
      const hoy = F.hoyIso();
      const anteriores = x.l.map((c) => c.fecha).filter((f) => f <= hoy).sort();
      const desde = anteriores.length ? anteriores[anteriores.length - 1] : (p0.intDesde || hoy);
      const dias = Math.max(0, F.diasHasta(hoy, desde));
      r.diasInteres = dias;
      r.interesHoy = Math.round(r.capitalPendiente * (Math.pow(1 + Number(p0.tasaEA) / 100, dias / 365) - 1));
      r.pagarHoy = r.capitalPendiente + r.interesHoy;
      r.ahorro = r.faltaCuotas - r.pagarHoy;
    }
    return r;
  }
  // Los datos como salen en el extracto: fecha, comercio, valor, cuota, saldo e intereses.
  function datosCompra(x) {
    const fc = fechaDeCompra(x);
    if (x.tipo !== 'compra' || !fc) return '';
    const p0 = x.l[0], act = x.proxima;
    const fila = (t, v) => '<li><span class="crece">' + t + '</span><strong>' + v + '</strong></li>';
    // Sin tasa anotada, los intereses que trae cada cuota (p. ej. los del ticket de la tienda).
    const intTotal = x.rodante ? 0 : x.l.reduce((s, c) => s + (Number(c.interes) || 0), 0);
    return '<section class="resumen-credito"><h2 class="h-sub">Datos de la compra</h2><ul>' +
      fila('Fecha de compra', h(F.corta(fc) + ' ' + fc.slice(0, 4))) + fila('Descripción', h(nombreSinFecha(x))) +
      (x.contraparte ? fila('Tarjeta', h(x.contraparte)) : '') + fila('Valor de la compra', F.dinero(x.total)) +
      fila('Cuotas', act ? 'va en la ' + act.cuota + ' de ' + x.cuotas : x.cuotas + ' pagadas') +
      (act ? fila('Valor de la cuota', F.dinero(act.monto)) : '') +
      // El desglose va en filas aparte para que quepa en el celular.
      (act && Number(act.interes) ? fila('<span class="suave">Capital de esta cuota</span>', F.dinero(act.capital)) + fila('<span class="suave">Interés de esta cuota</span>', F.dinero(act.interes)) +
        (Number(act.fianzaCuota) ? fila('<span class="suave">Aval o fianza de esta cuota</span>', F.dinero(act.fianzaCuota)) : '') : '') +
      (x.rodante && act ? fila('Saldo pendiente <span class="suave">(después de esta cuota)</span>', F.dinero(Math.max(0, act.saldoCap - act.capital))) : '') +
      fila('Intereses', Number(p0.tasaEA) ? txtTasa(Number(p0.tasaEA)) : intTotal ? F.dinero(intTotal) + ' en total' : 'sin intereses') + '</ul></section>';
  }
  function resumenCredito(x) {
    const r = finanzasPlan(x);
    const fila = (t, v, clase) => '<li' + (clase ? ' class="' + clase + '"' : '') + '><span class="crece">' + t + '</span><strong>' + v + '</strong></li>';
    if (x.tipo === 'prestamo') return '';
    // El saldo, las cuotas pagadas y la próxima ya están arriba: aquí solo lo que se ha pagado y las dos opciones.
    let html = '<section class="resumen-credito"><h2 class="h-sub">Cuentas</h2><ul>';
    if (r.original) html += fila(x.tipo === 'compra' ? 'Valor de la compra' : 'Te prestaron', F.dinero(r.original));
    const se = Number(x.l[0].saldoEntidad) || 0;
    const varia = x.l.some((c) => c.variable && !c.pagado);
    if (r.tieneInt) {
      html += fila('Capital pagado', F.dinero(r.capitalPagado)) + fila('Intereses pagados', F.dinero(r.interesesPagados)) +
        (r.fianzaPagada ? fila('Fianza pagada', F.dinero(r.fianzaPagada)) : '') +
        fila('Capital pendiente', F.dinero(r.capitalPendiente), 'destacada');
    } else {
      html += fila('Has pagado', F.dinero(r.pagadoCuotas));
    }
    html += '</ul>';
    const hoyTotal = r.pagarHoy || se;
    // Sin saldo ni intereses no hay con qué comparar: "si sigues pagando" sería lo mismo que el saldo de arriba.
    if (r.nPend && hoyTotal) {
      html += '<div class="opciones-pago"><div><p class="lbl">Si sigues las cuotas</p><p class="grande">' + F.dinero(r.faltaCuotas) + '</p>' +
        '<p class="meta">' + (varia ? 'Aprox. · ' : '') + r.nPend + (r.nPend === 1 ? ' cuota' : ' cuotas') + (x.l.some((c) => c.prima && !c.pagado) ? ' (con primas)' : '') + (r.tieneInt ? ' · capital ' + F.dinero(r.faltaCapital) + ' · intereses ' + F.dinero(r.faltaInteres) + (r.faltaFianza ? ' · fianza ' + F.dinero(r.faltaFianza) : '') : '') + '</p></div>' +
        (hoyTotal ? '<div><p class="lbl">Si pagas todo hoy' + (r.pagarHoy ? ' (aprox.)' : '') + '</p><p class="grande">' + F.dinero(hoyTotal) + '</p>' +
          '<p class="meta">' + (r.pagarHoy ? 'Capital ' + F.dinero(r.capitalPendiente) + ' + interés de ' + r.diasInteres + (r.diasInteres === 1 ? ' día' : ' días') + ' ' + F.dinero(r.interesHoy) : 'Saldo de ' + h(x.contraparte)) +
          (r.faltaCuotas - hoyTotal > 0 ? ' · ahorras ≈ ' + F.dinero(r.faltaCuotas - hoyTotal) : '') + '</p></div>' : '') +
        '</div>';
      const notas = [];
      if (r.pagarHoy) notas.push('El valor de hoy es un cálculo; la entidad te da el exacto.');
      if (varia) notas.push('Las cuotas cambian con los intereses: vuelve a pegar el crédito para ponerlas al día.');
      if (notas.length) html += '<p class="ayuda-campo">' + notas.join(' ') + '</p>';
    }
    if (!r.tieneInt && !se) html += '<p class="ayuda-campo">Para ver cuánto pagarías si saldas hoy, toca Editar y llena Intereses.</p>';
    return html + '</section>';
  }

  function vistaPlan(id) {
    const l = cuotasDe(id);
    if (!l.length) return vacioNoEncontrado('#/deudas');
    const x = infoPlan(id, l);
    const prestamo = x.tipo === 'prestamo';
    const pct = Math.round(x.pagadas / x.cuotas * 100);
    const deuda = x.tipo === 'deuda';
    // El título es el nombre del crédito (lo que Andrés reconoce); la entidad o persona va debajo.
    const nombrePropio = x.nombre && x.nombre !== x.contraparte && !/^Préstamo (de|a|en) /.test(x.nombre);
    const titulo = prestamo ? 'Préstamo a ' + x.contraparte : deuda ? (nombrePropio ? x.nombre : 'Préstamo de ' + x.contraparte) : nombreSinFecha(x);
    const sub = prestamo ? (nombrePropio ? x.nombre : '') : deuda ? (nombrePropio ? x.contraparte : '') : (x.contraparte || 'Compra a cuotas');
    // Lo grande es lo que falta: el saldo que da la entidad si lo hay, si no lo que suman las cuotas pendientes.
    const se = Number(x.l[0].saldoEntidad) || 0, seAl = x.l[0].saldoAl || '';
    const debe = x.falta > 0 ? (se || (x.rodante && x.proxima ? Number(x.proxima.saldoCap) || x.falta : x.falta)) : 0;
    const lblDebe = x.falta <= 0 ? (prestamo ? 'Te pagó todo' : 'Terminaste de pagarlo') : prestamo ? 'Te debe' : se ? 'Saldo' + (sub ? '' : ' según ' + x.contraparte) + (seAl ? ' al ' + F.corta(seAl) : '') : 'Te falta pagar';
    const prox = x.proxima;
    return '<div class="pagina' + (escritorio.matches ? ' angosta' : ' movil') + '">' +
      '<header class="cab-form"><a href="' + (x.tipo === 'prestamo' ? '#/me-deben' : '#/deudas') + '" class="enlace" data-atras>Volver</a><h1>' + h(titulo) + '</h1>' + (x.rodante ? '<span class="relleno"></span>' : '<a class="enlace" href="#/plan/' + encodeURIComponent(id) + '/editar">Editar</a>') + '</header>' +
      '<section class="resumen"><div class="resumen-cab"><p>' + h(lblDebe) + '</p><p>' + h(sub) + '</p></div>' +
      (x.falta > 0 ? '<p class="resumen-total">' + F.dinero(debe) + '</p>' : '') +
      '<div class="barra-progreso" role="progressbar" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100" aria-label="Cuotas ' + (prestamo ? 'recibidas' : 'pagadas') + '"><div style="width:' + pct + '%"></div></div>' +
      '<p class="resumen-pie">' + x.pagadas + ' de ' + x.cuotas + (prestamo ? ' cuotas recibidas' : ' cuotas pagadas') + (x.falta > 0 ? ' · termina ' + F.corta(x.ultima) + ' ' + F.aFecha(x.ultima).getFullYear() : '') + '</p>' +
      (prox ? '<div class="resumen-prox"><span class="crece">' + (prestamo ? 'Próximo cobro' : 'Próxima cuota') + '<br><strong>' + (prox.variable ? '≈ ' : '') + F.dinero(prox.monto) + (prox.prima ? ' · prima' : '') + '</strong></span><span class="cuando-prox">' + h(F.etiquetaPlazo(prox.fecha)) + '<br>' + cortaAnio(prox.fecha) + '</span></div>' : '') +
      '</section>' +
      (x.nota ? '<p class="ayuda">' + h(x.nota) + '</p>' : '') + difPlan(x) + cajaVinculo(x) + datosCompra(x) + resumenCredito(x) +
      '<h2 class="h-sub cab-cuotas">Cuotas</h2>' +
      listaCuotasPlan(l, (c) => '<li class="' + (c.pagado ? 'hecha' : 'u-' + F.urgencia(c.fecha)) + '">' +
        '<span class="num-cuota">' + c.cuota + '</span>' +
        '<span class="crece"><strong>' + (c.variable && !c.pagado ? '≈ ' : '') + F.dinero(c.monto) + (c.prima ? ' · prima' : '') + '</strong>' + (c.interes && !c.pagado ? '<span class="meta">Capital ' + F.dinero(c.capital) + ' · interés ' + F.dinero(c.interes) + (c.fianzaCuota ? ' · fianza ' + F.dinero(c.fianzaCuota) : '') + '</span>' : '') + '<span class="meta">' + (c.pagado ? (prestamo ? 'Recibida el ' : 'Pagada el ') + cortaAnio(c.pagadoEl || c.fecha) : (F.diasHasta(c.fecha) > 3 ? '' : h(F.etiquetaPlazo(c.fecha)) + ' · ') + cortaAnio(c.fecha)) + '</span></span>' +
        (c.pagado ? '<span class="ok-circulo">' + icono('check', 14, 2.6) + '</span>' : botonPagado(c)) + '</li>') +
        (x.rodante ? '<ol class="lista-cuotas">' + x.proyeccion.slice(1).map((q) => '<li class="futura"><span class="num-cuota">' + q.cuota + '</span><span class="crece"><strong>' + F.dinero(q.monto) + '</strong>' +
          (q.interes ? '<span class="meta">Capital ' + F.dinero(q.capital) + ' · interés ' + F.dinero(q.interes) + ' (calculado)</span>' : '') + '<span class="meta">' + F.corta(q.fecha) + ' ' + q.fecha.slice(0, 4) + '</span></span></li>').join('') + '</ol>' : '') +
      (x.rodante ? '<p class="ayuda-campo">Esta compra viene del extracto. Al subir el del mes siguiente, la cuota y el saldo se ponen al día con lo que diga el banco.</p>' : '') +
      '<div class="pie-form"><button type="button" class="btn peligro" data-accion="borrar-plan" data-id="' + h(id) + '">Eliminar ' + (prestamo || deuda ? 'préstamo' : 'compra') + '</button></div>' +
      '</div>';
  }

  // Lista de cuotas del crédito. Con muchas cuotas se ve solo lo vencido y lo del mes (o el siguiente
  // si el mes se acaba); lo que viene después y lo ya pagado quedan plegados.
  function listaCuotasPlan(l, fila) {
    if (l.length <= 6) return '<ol class="lista-cuotas">' + l.map(fila).join('') + '</ol>';
    const pend = l.filter((c) => !c.pagado).sort(porFecha('fecha'));
    const fin = finVentana(pend);
    const ya = pend.filter((c) => String(c.fecha) <= fin);
    const vista = ya.length ? ya : pend.slice(0, 1);
    const luego = pend.filter((c) => !vista.includes(c));
    const hechas = l.filter((c) => c.pagado);
    return (vista.length ? '<ol class="lista-cuotas">' + vista.map(fila).join('') + '</ol>' : '') +
      (luego.length ? '<details class="mini"><summary>Más adelante · ' + luego.length + (luego.length === 1 ? ' cuota' : ' cuotas') + ' · ' + F.dinero(sumaMontos(luego)) + '</summary><ol class="lista-cuotas">' + luego.map(fila).join('') + '</ol></details>' : '') +
      (hechas.length ? '<details class="mini"><summary>' + (l[0].tipo === 'cobro' ? 'Recibidas' : 'Pagadas') + ' · ' + hechas.length + ' de ' + l.length + '</summary><ol class="lista-cuotas">' + hechas.map(fila).join('') + '</ol></details>' : '');
  }
  // Diferencia entre el valor total y lo que suman las cuotas (intereses o costos).
  function difPlan(x) {
    const total = Number(x.l[0].planTotal) || 0;
    if (!total || x.rodante || x.l[0].saldoEntidad) return '';
    const suma = sumaMontos(x.l);
    const dif = suma - total;
    if (Math.abs(dif) < x.l.length) return '';
    return '<p class="ayuda dif-cuotas">Las cuotas suman ' + F.dinero(suma) + ': ' + (dif > 0 ? '<span class="t-pronto">' + F.dinero(dif) + ' más</span> que el valor de ' + F.dinero(total) + ' (intereses o costos).' : '<span class="t-urgente">' + F.dinero(-dif) + ' menos</span> que el valor de ' + F.dinero(total) + '.') + '</p>';
  }
  // ---------- Plan para salir de deudas ----------
  // Solo los préstamos que debes (las tarjetas van aparte), y con js/deudas.js simula mes a mes
  // qué pasa si sigues igual o si abonas un extra a capital por avalancha o bola de nieve.
  const cfgDeudas = () => Object.assign({ extra: 0, metodo: 'avalancha' }, st.cfg.planDeudas || {});
  function mesDesdeHoy(fecha, a0, m0) {
    const d = F.aFecha(fecha);
    return Math.max(0, (d.getFullYear() - a0) * 12 + d.getMonth() - m0);
  }
  function deudasParaPlan() {
    const hoy = new Date(), a0 = hoy.getFullYear(), m0 = hoy.getMonth();
    return planes('deuda').filter((x) => x.falta > 0).map((x) => {
      const p0 = x.l[0];
      const tasa = Number(p0.tasaEA) || 0;
      const f = finanzasPlan(x);
      // Con tasa y capital pendiente se simula sobre el capital; si no, sobre lo que falta de las cuotas, sin interés.
      const conCapital = !!(tasa && (f.tieneInt || x.rodante) && f.capitalPendiente);
      const pend = x.rodante ? x.proyeccion.map((q) => ({ fecha: q.fecha, monto: q.monto, fianza: 0 }))
        : x.l.filter((c) => !c.pagado).map((c) => ({ fecha: c.fecha, monto: Number(c.monto) || 0, fianza: Number(c.fianzaCuota) || 0 }));
      const cuotasMes = [];
      pend.forEach((c) => {
        const i = mesDesdeHoy(c.fecha, a0, m0);
        while (cuotasMes.length <= i) cuotasMes.push(0);
        cuotasMes[i] += c.monto - (conCapital ? c.fianza : 0);
      });
      const nombre = x.tipo === 'deuda' ? 'Préstamo ' + (x.contraparte || x.nombre) : nombreSinFecha(x);
      return {
        id: x.id, nombre, donde: x.tipo === 'deuda' ? (x.nombre !== x.contraparte && !/^Préstamo (de|en) /.test(x.nombre || '') ? x.nombre : '') : x.contraparte,
        saldo: conCapital ? f.capitalPendiente : x.falta, tasaEA: conCapital ? tasa : 0, sinTasa: !tasa,
        cuotasMes, cuota: x.proxima ? Number(x.proxima.monto) || 0 : 0, falta: x.falta, ultima: x.ultima,
      };
    });
  }
  function mesPlan(i) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + i); return F.mesAnio(d.getFullYear(), d.getMonth()); }
  const txtMeses = (n) => n + (n === 1 ? ' mes' : ' meses');
  function vistaPlanDeudas() {
    const cab = '<header class="cab-form"><a href="#/deudas" class="enlace" data-atras>Volver</a><h1>Plan para salir de los préstamos</h1><span class="relleno"></span></header>';
    const clase = 'pagina' + (escritorio.matches ? ' angosta' : ' movil');
    const deudas = deudasParaPlan();
    if (!deudas.length) return '<div class="' + clase + '">' + cab + vacio('No tienes préstamos por pagar. Las tarjetas se manejan aparte, en cada tarjeta.') + '</div>';
    const cfg = cfgDeudas();
    const extra = Math.max(0, Number(cfg.extra) || 0);
    const metodo = cfg.metodo === 'bola' ? 'bola' : 'avalancha';
    const c = window.Deudas.comparar(deudas, extra);
    const elegido = c[metodo], base = c.base;
    const porId = {};
    deudas.forEach((d) => { porId[d.id] = d; });
    const mejor = c.avalancha.interes < c.bola.interes - 1000 ? 'avalancha' : c.bola.interes < c.avalancha.interes - 1000 ? 'bola' : (c.bola.finMes <= c.avalancha.finMes ? 'bola' : 'avalancha');
    const ahorro = Math.max(0, base.interes - elegido.interes);
    const antes = base.termina && elegido.termina ? base.finMes - elegido.finMes : 0;
    const primero = elegido.orden.map((id) => porId[id]).find((d) => elegido.porDeuda[d.id].finMes >= 0);
    const caja = (m, t, txt) => {
      const r = c[m];
      const ah = m !== 'base' && base.interes - r.interes > 0 ? ' · ahorras ' + F.dinero(base.interes - r.interes) : '';
      return '<div class="' + (m === metodo ? 'elegido' : '') + '"><p class="lbl">' + t + (m === mejor ? ' <span class="chip tema">Recomendado</span>' : '') + '</p>' +
        '<p class="grande">' + (r.termina ? h(mesPlan(r.finMes)) : 'No se acaba') + '</p>' +
        '<p class="meta">' + txt + ' · intereses ' + F.dinero(r.interes) + ah + '</p></div>';
    };
    const hayTasa = deudas.some((d) => d.tasaEA), sinTasa = deudas.filter((d) => d.sinTasa).length;
    const filas = elegido.orden.map((id, k) => {
      const d = porId[id], r = elegido.porDeuda[id], rb = base.porDeuda[id];
      const tasa = d.tasaEA ? txtTasa(d.tasaEA) : d.sinTasa ? 'tasa sin anotar' : 'sin intereses';
      const cambio = r.finMes >= 0 && rb.finMes > r.finMes ? ' <span class="t-ok">(' + txtMeses(rb.finMes - r.finMes) + ' antes)</span>' : '';
      return '<li><button type="button" class="fila-plan' + (d === primero ? ' foco' : '') + '" data-accion="ver-plan" data-id="' + h(id) + '">' +
        '<span class="fila-cat-cab"><span class="num-cuota">' + (k + 1) + '</span><span class="crece">' + h(d.nombre) + '</span><strong>' + F.dinero(d.saldo) + '</strong></span>' +
        '<span class="meta">' + (d.donde ? h(d.donde) + ' · ' : '') + (d.tasaEA ? 'capital pendiente · ' : '') + h(tasa) + (d.cuota ? ' · cuota ' + F.dinero(d.cuota) : '') + '</span>' +
        '<span class="meta">Quedaría pagada en ' + (r.finMes >= 0 ? '<strong>' + h(mesPlan(r.finMes).toLowerCase()) + '</strong>' + cambio : 'más de 50 años') + '</span></button></li>';
    }).join('');
    const txtExtra = extra ? extra.toLocaleString('es-CO').replace(/,/g, '.') : '';
    return '<div class="' + clase + '">' + cab +
      '<p class="ayuda">Solo cuenta los préstamos que debes. Las compras con tarjeta no entran: son gastos del mes y se pagan con el pago de la tarjeta.</p>' +
      '<div class="totales"><div><p>Te falta pagar en préstamos</p><strong class="t-urgente">' + F.dinero(deudas.reduce((s2, d) => s2 + d.falta, 0)) + '</strong></div>' +
      '<div><p>Tus cuotas al mes</p><strong>' + F.dinero(c.base.presupuesto) + '</strong></div></div>' +
      '<section class="plan-deudas">' +
      '<div class="campo-grupo"><label class="lbl" for="pd-extra">¿Cuánto más puedes abonar al mes?</label>' +
      '<div class="monto-fila"><span class="moneda">$</span><input id="pd-extra" class="campo" inputmode="numeric" autocomplete="off" data-dinero="1" value="' + h(txtExtra) + '" placeholder="0" aria-describedby="pd-extra-ayuda"><span class="cop">COP</span></div>' +
      '<p id="pd-extra-ayuda" class="ayuda-campo">Aparte de tus cuotas. Aunque sea poco ayuda; con 0 ves igual el orden.</p></div>' +
      '<div class="chips" role="group" aria-label="Método">' +
      '<button type="button" class="chip' + (metodo === 'avalancha' ? ' activo' : '') + '" data-accion="metodo-deudas" data-valor="avalancha" aria-pressed="' + (metodo === 'avalancha') + '">Avalancha: mayor interés primero</button>' +
      '<button type="button" class="chip' + (metodo === 'bola' ? ' activo' : '') + '" data-accion="metodo-deudas" data-valor="bola" aria-pressed="' + (metodo === 'bola') + '">Bola de nieve: la más pequeña primero</button></div>' +
      '<div class="opciones-pago">' + caja('base', 'Si sigues como vas', 'solo tus cuotas') + caja('avalancha', 'Avalancha', 'ahorras más intereses') + caja('bola', 'Bola de nieve', 'cierras deudas más rápido') + '</div>' +
      '</section>' +
      (elegido.termina && primero ? '<section class="vinculo"><p>' +
        (antes > 0 || ahorro > 0
          ? 'Quedas libre de préstamos en <strong>' + h(mesPlan(elegido.finMes).toLowerCase()) + '</strong>' + (antes > 0 ? ', ' + txtMeses(antes) + ' antes' : '') + (ahorro > 0 ? ', y te ahorras unos <strong>' + F.dinero(ahorro) + '</strong> en intereses' : '') + '. '
          : 'Así como vas, quedas libre en <strong>' + h(mesPlan(elegido.finMes).toLowerCase()) + '</strong>. ') +
        (extra ? 'Este mes paga tus cuotas y abona <strong>' + F.dinero(extra) + '</strong> a capital de <strong>' + h(primero.nombre) + '</strong>.' : 'Escribe un extra para ver cuánto antes terminas.') +
        ' Cada mes pon a préstamos lo mismo (' + F.dinero(elegido.presupuesto) + '): cuando una se acabe, su cuota pasa a la siguiente de la lista.</p></section>' : '') +
      (!base.termina ? '<p class="error-form">Hay una deuda cuya cuota no alcanza para los intereses: revisa su tasa y su saldo.</p>' : '') +
      '<section class="bloque"><div class="caja-cab sin-borde"><h2>Orden para abonar</h2></div><ol class="lista-plan-deudas">' + filas + '</ol></section>' +
      '<p class="ayuda-campo">Cuando hagas un abono extra, pídele a la entidad que vaya a capital y que reduzca el plazo, no la cuota.' +
      (hayTasa ? ' Los intereses son un cálculo aproximado con la tasa E.A. de cada deuda.' : '') +
      (sinTasa ? ' ' + sinTasa + (sinTasa === 1 ? ' deuda no tiene' : ' deudas no tienen') + ' la tasa anotada y se cuenta' + (sinTasa === 1 ? '' : 'n') + ' sin intereses: anótala en Editar para que el orden sea más exacto.' : '') + '</p>' +
      '</div>';
  }

  // ---------- Tarjetas de crédito ----------
  // Cada tarjeta guarda su cupo, el día de pago y el pago mínimo de cada extracto (por mes).
  // Las compras a cuotas se enlazan por el nombre de la tarjeta (contraparte).
  const tjConfig = () => (Array.isArray(st.tarjetas) ? st.tarjetas : []);
  const mismaTj = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
  const tjDe = (nombre) => tjConfig().find((t) => mismaTj(t.nombre, nombre)) || null;
  function nombresTarjetas() {
    const l = tjConfig().map((t) => t.nombre);
    tarjetasUsadas().forEach((n) => { if (!l.some((x) => mismaTj(x, n))) l.push(n); });
    return l.sort((a, b) => a.localeCompare(b, 'es'));
  }
  // Compras a cuotas de la tarjeta y, si la entidad tiene un cupo anotado (p. ej. Addi), los préstamos que debes con ella.
  // El cupo que descuenta una compra o crédito: el que se eligió al anotarlo (campo `cupo`, vacío = ninguno);
  // si no se eligió, el de la entidad con el mismo nombre.
  const cupoDe = (p) => (p.cupo != null ? p.cupo : p.contraparte) || '';
  const comprasDeTarjeta = (nombre) => planes('compra').filter((x) => mismaTj(cupoDe(x.l[0]), nombre))
    .concat(planes('deuda').filter((x) => (x.l[0].cupo != null || tjDe(nombre)) && mismaTj(cupoDe(x.l[0]), nombre)));
  // Lo que una compra ocupa del cupo: el capital pendiente si tiene intereses; si no, lo que falta de las cuotas.
  function usadoCompra(x) {
    // Crédito pegado del portal: el saldo que da la entidad (sin los intereses de las cuotas que faltan).
    const se = Number(x.l[0].saldoEntidad) || 0;
    if (se) return Math.min(se, x.falta);
    const f = Number(x.l[0].tasaEA) ? finanzasPlan(x) : null;
    if (f && f.tieneInt) return f.capitalPendiente;
    // Cuotas con su capital ya dado (ticket de la tienda): del cupo solo se ocupa el capital.
    const pend = x.l.filter((c) => !c.pagado);
    if (!x.rodante && pend.length && pend.every((c) => Number(c.capital) > 0) && pend.some((c) => Number(c.interes) || Number(c.fianzaCuota))) return pend.reduce((s, c) => s + Number(c.capital), 0);
    return x.falta;
  }
  const TOLERANCIA_MINIMO = 1000; // diferencias de redondeo del banco
  function infoTarjeta(nombre, mes) {
    const cfg = tjDe(nombre) || { nombre };
    const compras = comprasDeTarjeta(nombre);
    const pend = [];
    compras.forEach((x) => x.l.forEach((c) => { if (!c.pagado) pend.push(c.fecha); }));
    pend.sort();
    // El extracto que toca revisar: el de la próxima cuota por pagar (o el de este mes).
    mes = mes || (pend.length ? pend[0].slice(0, 7) : F.hoyIso().slice(0, 7));
    const cuotasMes = [];
    compras.forEach((x) => x.l.forEach((c) => { if (fechaBase(c).slice(0, 7) === mes) cuotasMes.push(c); }));
    cuotasMes.sort(porFecha('fecha'));
    const sumaMes = sumaMontos(cuotasMes);
    const ext = (cfg.extractos || {})[mes];
    const minimo = ext ? Number(ext.minimo) || 0 : 0, total = ext ? Number(ext.total) || 0 : 0;
    const capExt = ext ? Number(ext.capital) || 0 : 0, intExt = ext ? Number(ext.intereses) || 0 : 0, cargos = ext ? Number(ext.cargos) || 0 : 0;
    // Si el extracto trae el abono a capital, se compara con el capital de las cuotas (los intereses los calcula el banco por días).
    const capMes = cuotasMes.reduce((s2, c) => s2 + (Number(c.capital) || (Number(c.interes) ? 0 : Number(c.monto) || 0)), 0);
    const porCapital = !!(minimo && capExt);
    const dif = !minimo ? 0 : porCapital ? capExt - capMes : minimo - cargos - sumaMes;
    const usadoApp = compras.filter((x) => x.falta > 0).reduce((s2, x) => s2 + usadoCompra(x), 0);
    const cupo = Number(cfg.cupo) || 0;
    // Ajuste con la entidad: el disponible que dice el portal manda. La diferencia con lo que la app contaba
    // ese día queda fija; las compras y pagos que anotes después mueven el disponible desde ahí.
    const cq = cfg.cuadre && cupo ? cfg.cuadre : null;
    const ajuste = cq ? Math.round(cupo - Number(cq.disponible) - Number(cq.usadoApp)) : 0;
    const usado = Math.max(0, usadoApp + ajuste);
    return {
      nombre: cfg.nombre || nombre, cfg, compras, mes, cuotasMes, sumaMes, minimo, total, dif, porCapital, capExt, intExt, cargos, capMes,
      cuadra: minimo ? Math.abs(dif) <= TOLERANCIA_MINIMO : null, usado, usadoApp, ajuste, cuadre: cq, cupo, disponible: cupo ? cupo - usado : null,
    };
  }
  const textoMes = (mes) => { const [a, m] = mes.split('-').map(Number); return F.mesAnio(a, m - 1); };
  function filaTarjeta(t) {
    const pct = t.cupo ? Math.min(100, Math.round(t.usado / t.cupo * 100)) : 0;
    const mesTj = F.MESES[Number(t.mes.slice(5)) - 1];
    const otros = faltaParaMinimo(t);
    if (t.minimo && otros > TOLERANCIA_MINIMO) t = Object.assign({}, t, { cuadra: null });
    const estado = t.minimo && otros > TOLERANCIA_MINIMO ? 'mínimo de ' + mesTj + ' ' + F.dinero(t.minimo) + ', con ' + F.dinero(otros) + ' de otros cargos'
      : t.cuadra === true ? 'el mínimo de ' + mesTj + ' cuadra'
      : t.cuadra === false ? 'el mínimo de ' + mesTj + ' no cuadra por ' + F.dinero(Math.abs(t.dif))
        : t.cuotasMes.length ? 'falta el pago mínimo de ' + mesTj : '';
    const dia = Number(t.cfg && t.cfg.diaPago);
    return '<div class="fila-tj' + (t.cuadra === false ? ' alerta' : '') + '"><button type="button" class="fila-plan" data-accion="ver-tarjeta" data-valor="' + h(t.nombre) + '">' +
      '<span class="fila-cat-cab"><span class="crece">' + (t.cupo ? 'Cupo disponible' : 'Usado') + '</span><strong>' + F.dinero(t.cupo ? t.disponible : t.usado) + '</strong></span>' +
      (t.cupo ? '<span class="barra-cat" aria-hidden="true"><span style="width:' + pct + '%"></span></span>' : '') +
      '<span class="meta">' + (t.cupo ? 'de ' + F.dinero(t.cupo) + ' · ' : '') + 'cuotas de ' + mesTj + ' ' + F.dinero(t.sumaMes) + (dia ? ' · pagas el ' + dia : '') + '</span>' +
      (estado ? '<span class="meta ' + (t.cuadra === false ? 't-urgente' : t.cuadra ? 't-ok' : '') + '">' + h(estado.charAt(0).toUpperCase() + estado.slice(1)) + '</span>' : '') + '</button>' +
      (tjDe(t.nombre) ? '<a class="btn secundario chico subir-tj" href="#/tarjeta/' + encodeURIComponent(t.nombre) + '/pegar">Subir extracto</a>' : '') + '</div>';
  }
  // Lo que toca pagar de la tarjeta este mes, según el extracto.
  function pagoMesTj(t) {
    if (!t.minimo && !t.total) return '';
    const aj = ajusteTarjeta(t.nombre, t.mes);
    const falta = faltaParaMinimo(t);
    const fila = (txt, v, extra) => '<li' + (extra ? ' class="' + extra + '"' : '') + '><span class="crece">' + txt + '</span><strong>' + v + '</strong></li>';
    let html = '<section class="resumen-credito pago-tj"><h2 class="h-sub">Pago de ' + h(textoMes(t.mes).toLowerCase()) + '</h2><ul>';
    if (t.minimo) {
      html += fila('Tus cuotas anotadas', F.dinero(t.sumaMes));
      if (aj) html += '<li><button type="button" class="crece enlace-fila" data-accion="editar-pago" data-id="' + h(aj.id) + '">Otros cargos sin registrar' + (aj.pagado ? ' <span class="t-ok">· pagado</span>' : ' <span class="suave">· en tu quincena el ' + h(F.corta(aj.fecha)) + '</span>') + '</button><strong>' + F.dinero(aj.monto) + '</strong></li>';
      html += fila('Pago mínimo', F.dinero(t.minimo), 'total-tj');
    }
    if (t.total) html += fila('Pago total' + (t.minimo ? ' <span class="suave">(sin intereses el mes siguiente)</span>' : ''), F.dinero(t.total));
    html += '</ul>';
    if (t.minimo && falta < -TOLERANCIA_MINIMO) html += '<p class="aviso-tj mal">Tus cuotas suman ' + F.dinero(-falta) + ' más que el pago mínimo. Revisa si una cuota quedó con otro valor o pasa al extracto siguiente por la fecha de corte.</p>';
    else if (aj) html += '<p class="ayuda-campo">Son gastos que no anotaste, cuota de manejo, seguros o intereses. Si después anotas una compra de este mes, este valor baja solo.</p>';
    if (t.total && t.minimo && t.total > t.minimo) html += '<p class="ayuda-campo">Si solo pagas el mínimo, lo demás (' + F.dinero(t.total - t.minimo) + ') sigue en cuotas y genera intereses. Si te alcanza, paga el total.</p>';
    return html + '</section>';
  }
  function vistaTarjeta(nombre) {
    if (!tjDe(nombre) && !tarjetasUsadas().some((n) => mismaTj(n, nombre))) return vacioNoEncontrado('#/deudas');
    const t = infoTarjeta(nombre, ui.tjMes && mismaTj(ui.tjMes.nombre, nombre) ? ui.tjMes.mes : null);
    const enc = encodeURIComponent(t.nombre);
    const pct = t.cupo ? Math.min(100, Math.round(t.usado / t.cupo * 100)) : 0;
    const ordenadas = t.compras.slice().sort(ordenCompra);
    const activas = ordenadas.filter((x) => x.falta > 0), terminadas = ordenadas.filter((x) => x.falta <= 0);
    const fmt = (n) => (n ? Number(n).toLocaleString('es-CO').replace(/,/g, '.') : '');
    let res = '';
    const desglose = t.porCapital ? '<p class="ayuda-campo">Pago mínimo ' + F.dinero(t.minimo) + ' = abono a capital ' + F.dinero(t.capExt) + ' + intereses ' + F.dinero(t.intExt) + (t.cargos ? ' + cuota de manejo y seguros ' + F.dinero(t.cargos) : '') + '.</p>' : '';
    if (t.porCapital && t.cuadra) {
      res = '<p class="aviso-tj ok">' + icono('check', 16, 2.6) + '<span>Cuadra: el abono a capital del extracto es igual al capital de tus cuotas (' + F.dinero(t.capMes) + ').</span></p>' + desglose;
    } else if (t.porCapital) {
      res = '<p class="aviso-tj mal"><strong>No cuadra.</strong> El abono a capital del extracto es ' + F.dinero(t.capExt) + ' y el capital de tus cuotas suma ' + F.dinero(t.capMes) + ' (diferencia ' + F.dinero(Math.abs(t.dif)) + '). ' + (t.dif > 0 ? 'Puede faltar una compra.' : 'Puede sobrar una compra o una cuota.') + '</p>' + desglose;
    } else if (t.cuadra === true) {
      res = '<p class="aviso-tj ok">' + icono('check', 16, 2.6) + '<span>Cuadra: el pago mínimo es igual a la suma de tus cuotas' + (t.cargos ? ' más la cuota de manejo y seguros (' + F.dinero(t.cargos) + ')' : '') + (t.dif ? ' (diferencia de ' + F.dinero(Math.abs(t.dif)) + ' por redondeo)' : '') + '.</span></p>';
    } else if (t.cuadra === false && t.dif > 0) {
      res = ''; // la diferencia queda como "otros cargos" (ver pagoMesTj)
    } else if (t.cuadra === false) {
      res = '<p class="aviso-tj mal"><strong>No cuadra.</strong> El banco te cobra ' + F.dinero(-t.dif) + ' menos que la suma de tus cuotas. Revisa si una cuota quedó con otro valor o en otro mes, o si una compra pasa al extracto siguiente por la fecha de corte.</p>';
    } else if (t.cuotasMes.length) {
      res = '<p class="ayuda-campo">Escribe el pago mínimo del extracto. Lo que pase de tus cuotas (gastos sin registrar, cuota de manejo, intereses) queda como un pago en tu quincena.</p>';
    }
    return '<div class="pagina' + (escritorio.matches ? ' angosta' : ' movil') + '">' +
      '<header class="cab-form"><a href="#/deudas" class="enlace" data-atras>Volver</a><h1>' + h(t.nombre) + '</h1><a class="enlace" href="#/tarjeta/' + enc + '/editar">Editar</a></header>' +
      '<section class="resumen"><div class="resumen-cab"><p>' + (t.cupo ? 'Cupo disponible' : 'Usado') + '</p><p>' + (t.cupo ? 'de ' + F.dinero(t.cupo) : '') + '</p></div>' +
      '<p class="resumen-total">' + F.dinero(t.cupo ? t.disponible : t.usado) + '</p>' +
      (t.cupo ? '<div class="barra-progreso" role="progressbar" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100" aria-label="Cupo usado"><div style="width:' + pct + '%"></div></div>' : '') +
      '<p class="resumen-pie">' + (t.cupo ? 'Usado ' + F.dinero(t.usado) : 'Toca Editar y anota el cupo para ver cuánto te queda') + (Number(t.cfg.diaPago) ? ' · pagas el ' + Number(t.cfg.diaPago) + ' de cada mes' : '') + '</p></section>' +
      (t.cupo ? cuadreTarjeta(t) : '') +
      '<a class="btn ancho subir-extracto" href="#/tarjeta/' + enc + '/pegar">Subir extracto o pegar compras</a>' +
      '<section class="bloque"><div class="caja-cab sin-borde"><h2>Extracto de ' + h(textoMes(t.mes)) + '</h2>' +
      '<div class="mes-nav"><button type="button" class="btn-icono plano" data-accion="mes-tj" data-id="' + h(t.nombre) + '" data-mes="' + t.mes + '" data-valor="-1" aria-label="Mes anterior">' + icono('izq', 20) + '</button>' +
      '<button type="button" class="btn-icono plano" data-accion="mes-tj" data-id="' + h(t.nombre) + '" data-mes="' + t.mes + '" data-valor="1" aria-label="Mes siguiente">' + icono('der', 20) + '</button></div></div>' +
      (t.cuotasMes.length ? (t.cuotasMes.length > 6 ? '<details class="mini plegable" data-grupo="' + h('tjmes|' + t.nombre.toLowerCase()) + '"' + (ui.gruposAbiertos.has('tjmes|' + t.nombre.toLowerCase()) ? ' open' : '') + '><summary>Tus cuotas de ' + h(F.MESES[Number(t.mes.slice(5)) - 1]) + ' · ' + t.cuotasMes.length + ' · ' + F.dinero(t.sumaMes) + '</summary>' : '') + '<ul class="lista-tj">' + t.cuotasMes.map((c) => '<li' + (c.pagado ? ' class="hecha"' : '') + '><button type="button" class="crece" data-accion="ver-plan" data-id="' + h(c.plan) + '"><span>' + h(c.planNombre) + '</span><span class="meta">Cuota ' + c.cuota + ' de ' + c.cuotas + ' · ' + (c.pagado ? 'pagada' : F.corta(c.fecha)) + '</span></button><strong>' + F.dinero(c.monto) + '</strong></li>').join('') +
        '<li class="destacada"><span class="crece">Suma de tus cuotas</span><strong>' + F.dinero(t.sumaMes) + '</strong></li></ul>' + (t.cuotasMes.length > 6 ? '</details>' : '') : t.minimo ? '' : vacio('No tienes cuotas aquí en ' + textoMes(t.mes).toLowerCase() + '.')) +
      '<form id="form-minimo" class="formulario fila-minimo" novalidate><input type="hidden" name="tarjeta" value="' + h(t.nombre) + '"><input type="hidden" name="mes" value="' + t.mes + '">' +
      '<div class="campo-grupo crece"><label class="lbl" for="tj-minimo">Pago mínimo del extracto</label><input id="tj-minimo" name="minimo" class="campo" inputmode="numeric" autocomplete="off" data-dinero="1" value="' + h(fmt(t.minimo)) + '" placeholder="$ 0"></div>' +
      '<div class="campo-grupo crece"><label class="lbl" for="tj-total">Pago total <span class="suave">(opcional)</span></label><input id="tj-total" name="total" class="campo" inputmode="numeric" autocomplete="off" data-dinero="1" value="' + h(fmt(t.total)) + '" placeholder="$ 0"></div>' +
      '<button type="submit" class="btn secundario">Guardar</button></form>' + pagoMesTj(t) + res + '</section>' +
      '<section class="bloque"><div class="caja-cab sin-borde"><h2>Compras y créditos</h2><a href="#/plan/nuevo/compra" data-accion="compra-tj" data-valor="' + h(t.nombre) + '">+ Agregar</a></div>' +
      
      '<div class="por-cat">' + (activas.length ? listaAgrupada(activas, filaEnCupo) : vacio('No tienes compras ni créditos pendientes aquí.')) + '</div>' +
      (terminadas.length ? '<details class="terminadas"><summary>Terminadas · ' + terminadas.length + '</summary><div class="por-cat">' + terminadas.map(filaEnCupo).join('') + '</div></details>' : '') +
      '</section></div>';
  }
  // Cuadrar el cupo con lo que dice la entidad, y lo que la app cuenta como usado (para encontrar lo que sobra o falta).
  function cuadreTarjeta(t) {
    const fmt = (n) => (n ? Number(n).toLocaleString('es-CO').replace(/,/g, '.') : '');
    const cq = t.cuadre;
    const items = t.compras.filter((x) => x.falta > 0).map((x) => ({ x, v: usadoCompra(x) })).filter((r) => r.v > 0).sort((a, b) => b.v - a.v);
    // La misma compra anotada dos veces (mismo nombre, fecha de compra y valor) es lo que más descuadra.
    const clave = (x) => [String(x.nombre || '').toLowerCase().trim(), fechaDeCompra(x) || '', Number(x.l[0].planTotal) || 0, x.cuotas].join('|');
    const veces = {};
    items.forEach((r) => { veces[clave(r.x)] = (veces[clave(r.x)] || 0) + 1; });
    const aviso = cq ? (Math.abs(t.ajuste) <= TOLERANCIA_MINIMO
      ? '<p class="aviso-tj ok">' + icono('check', 16, 2.6) + '<span>Cuadra con ' + h(t.nombre) + ' (' + F.corta(cq.fecha) + ').</span></p>'
      : '<p class="aviso-tj">Ajustado con lo que dice ' + h(t.nombre) + ' el ' + F.corta(cq.fecha) + ': la app contaba ' + F.dinero(Math.abs(t.ajuste)) + (t.ajuste < 0 ? ' más' : ' menos') + ' de usado. ' +
        (t.ajuste < 0 ? 'Puede sobrar una compra (repetida o ya pagada) o una cuota que no marcaste.' : 'Puede faltar una compra o un cargo.') + ' Revisa la lista de abajo; si corriges algo, vuelve a escribir el disponible.</p>') : '';
    return '<details class="intereses cuadre-tj"' + (cq && Math.abs(t.ajuste) > TOLERANCIA_MINIMO ? ' open' : '') + '><summary>' + (cq ? 'Cuadre con ' + h(t.nombre) : '¿No cuadra con ' + h(t.nombre) + '?') + '</summary>' + aviso +
      '<form id="form-cuadre" class="formulario fila-minimo" novalidate><input type="hidden" name="tarjeta" value="' + h(t.nombre) + '">' +
      '<div class="campo-grupo crece"><label class="lbl" for="tj-disp">Disponible que te muestra ' + h(t.nombre) + '</label><input id="tj-disp" name="disponible" class="campo" inputmode="decimal" autocomplete="off" value="' + h(cq ? fmt(cq.disponible) : '') + '" placeholder="$ 0"></div>' +
      '<button type="submit" class="btn secundario">Cuadrar</button></form>' +
      (cq ? '<p class="ayuda-campo">Sin el ajuste, la app calcula ' + F.dinero(t.cupo - t.usadoApp) + ' disponible. <button type="button" class="enlace" data-accion="quitar-cuadre" data-valor="' + h(t.nombre) + '">Quitar ajuste</button></p>' : '<p class="ayuda-campo">Escríbelo como sale en la app o el portal de la entidad. Desde ahí la app sigue con tus compras y pagos.</p>') +
      (items.length ? '<h3 class="h-sub">Lo que la app cuenta como usado</h3><ul class="lista-tj">' + items.map((r) => '<li><button type="button" class="crece" data-accion="ver-plan" data-id="' + h(r.x.id) + '"><span>' + h(r.x.nombre || r.x.contraparte) + '</span><span class="meta">' + (r.x.l[0].saldoEntidad ? 'saldo de la entidad' : r.v !== r.x.falta ? 'capital que falta' : 'cuotas que faltan') + (fechaDeCompra(r.x) ? ' · compra del ' + F.corta(fechaDeCompra(r.x)) + ' ' + fechaDeCompra(r.x).slice(0, 4) : '') + '</span>' + (veces[clave(r.x)] > 1 ? '<span class="meta t-urgente">Parece repetida: está ' + veces[clave(r.x)] + ' veces</span>' : '') + '</button><strong>' + F.dinero(r.v) + '</strong></li>').join('') +
        '<li class="destacada"><span class="crece">Total que cuenta la app</span><strong>' + F.dinero(t.usadoApp) + '</strong></li></ul>' : '') + '</details>';
  }
  function guardarCuadre(fd) {
    const nombre = String(fd.get('tarjeta') || '');
    const disponible = Math.round(Number(String(fd.get('disponible') || '').replace(/\./g, '').replace(',', '.').replace(/[^\d.]/g, '')) || 0);
    const cfg = Object.assign({ nombre }, tjDe(nombre) || {});
    if (!disponible) delete cfg.cuadre;
    else cfg.cuadre = { disponible, fecha: F.hoyIso(), usadoApp: infoTarjeta(nombre).usadoApp };
    S.guardarTarjetas(tjConfig().filter((t) => !mismaTj(t.nombre, nombre)).concat([cfg]));
    const t = infoTarjeta(nombre);
    toast(!disponible ? 'Ajuste quitado' : Math.abs(t.ajuste) <= TOLERANCIA_MINIMO ? 'Cuadra con ' + nombre : 'Listo: disponible ' + F.dinero(t.disponible));
  }
  // Dentro de un cupo, un crédito se nombra por lo que compraste (Tripleten), no por la entidad (Addi).
  const filaEnCupo = (x) => filaPlan(x.tipo === 'deuda' && x.nombre && !/^Préstamo de /.test(x.nombre) ? Object.assign({}, x, { contraparte: x.nombre }) : x);
  function vistaFormTarjeta(nombre) {
    const cfg = nombre ? (tjDe(nombre) || { nombre }) : {};
    const fmt = (n) => (n ? Number(n).toLocaleString('es-CO').replace(/,/g, '.') : '');
    const sinCompras = nombre && !comprasDeTarjeta(nombre).length;
    return '<div class="pagina form">' + cabForm(nombre ? 'Editar cupo o tarjeta' : 'Nuevo cupo o tarjeta', nombre ? '#/tarjeta/' + encodeURIComponent(nombre) : '#/deudas') +
      '<form id="form-tarjeta" class="formulario" novalidate><input type="hidden" name="previo" value="' + h(nombre || '') + '">' +
      '<div class="campo-grupo"><label class="lbl" for="tj-nombre">Nombre</label><input id="tj-nombre" name="nombre" class="campo" required maxlength="40" value="' + h(cfg.nombre || '') + '" placeholder="Ej.: Visa Bancolombia o Addi"></div>' +
      '<div class="dos"><div class="campo-grupo"><label class="lbl" for="tj-cupo">Cupo total</label><input id="tj-cupo" name="cupo" class="campo" inputmode="numeric" autocomplete="off" data-dinero="1" value="' + h(fmt(cfg.cupo)) + '" placeholder="$ 0"></div>' +
      '<div class="campo-grupo"><label class="lbl" for="tj-dia">Día de pago <span class="suave">(opcional)</span></label><input id="tj-dia" name="diaPago" type="number" inputmode="numeric" min="1" max="31" class="campo" value="' + h(cfg.diaPago || '') + '"></div></div>' +
      '<div class="dos"><div class="campo-grupo"><label class="lbl" for="tj-corte">Día de corte <span class="suave">(opcional)</span></label><input id="tj-corte" name="diaCorte" type="number" inputmode="numeric" min="1" max="31" class="campo" value="' + h(cfg.diaCorte || '') + '"></div>' +
      '<div class="campo-grupo"><label class="lbl" for="tj-tasa">Tasa E.A. % <span class="suave">(opcional)</span></label><input id="tj-tasa" name="tasaEA" class="campo" inputmode="decimal" autocomplete="off" value="' + h(cfg.tasaEA ? String(cfg.tasaEA).replace('.', ',') : '') + '" placeholder="Ej.: 28,5"></div></div>' +
      '<p class="ayuda-campo">El disponible es el cupo menos lo que te falta pagar de las compras a cuotas con este nombre y de los préstamos que debes con esta entidad.' + (nombre ? ' Si cambias el nombre, sus compras se pasan solas al nuevo nombre.' : '') + '</p>' +
      '<p class="error-form" role="alert"></p>' +
      '<div class="pie-form"><button type="submit" class="btn grande">Guardar</button></div></form>' +
      (tjDe(nombre) ? '<div class="pie-form"><button type="button" class="btn peligro" data-accion="borrar-tj" data-valor="' + h(nombre) + '">' + (sinCompras ? 'Eliminar' : 'Quitar cupo (tus compras y créditos no se borran)') + '</button></div>' : '') +
      '</div>';
  }
  function guardarTarjeta(f, fd, err) {
    const nombre = String(fd.get('nombre') || '').trim();
    const previo = String(fd.get('previo') || '');
    const dia = Number(fd.get('diaPago')) || 0;
    if (!nombre) { err.textContent = 'Escribe el nombre.'; f.nombre.focus(); return; }
    if (dia && (dia < 1 || dia > 31)) { err.textContent = 'El día de pago debe estar entre 1 y 31.'; f.diaPago.focus(); return; }
    if (!mismaTj(nombre, previo) && tjDe(nombre)) { err.textContent = 'Ya tienes una tarjeta o cupo con ese nombre.'; f.nombre.focus(); return; }
    const antes = previo ? tjDe(previo) : null;
    const corte = Number(fd.get('diaCorte')) || 0;
    if (corte && (corte < 1 || corte > 31)) { err.textContent = 'El día de corte debe estar entre 1 y 31.'; f.diaCorte.focus(); return; }
    const tasa = leerTasa(fd.get('tasaEA'));
    if (tasa < 0 || tasa > 200) { err.textContent = 'Revisa la tasa E.A.'; f.tasaEA.focus(); return; }
    const nueva = Object.assign({}, antes || {}, { nombre, cupo: F.leerMonto(fd.get('cupo')), diaPago: dia, diaCorte: corte, tasaEA: tasa });
    const lista = tjConfig().filter((t) => !(previo && mismaTj(t.nombre, previo))).concat([nueva]);
    S.guardarTarjetas(lista);
    // Cambio de nombre: las compras de la tarjeta se van con ella.
    if (previo && nombre !== previo) comprasDeTarjeta(previo).forEach((x) => x.l.forEach((c) => S.upsert('pago', Object.assign({}, c, { contraparte: nombre }))));
    volverTras('#/tarjeta/' + encodeURIComponent(nombre), previo && nombre !== previo ? '#/tarjeta/' + encodeURIComponent(previo) : '');
    toast(previo ? 'Guardado' : 'Agregado');
  }
  // ---------- El extracto manda ----------
  // El pago mínimo del extracto es lo que de verdad toca pagar. Lo que el banco cobra de más
  // (gastos que no anotaste, cuota de manejo, seguros, intereses) queda como un pago normal
  // "Tarjeta X · otros cargos" con la fecha de pago, para que cuente en la quincena y en los avisos.
  const idAjusteTj = (nombre, mes) => 'tj-' + String(nombre).trim().toLowerCase().replace(/[^a-z0-9áéíóúñü]+/g, '-') + '-' + mes;
  const ajusteTarjeta = (nombre, mes) => todos().find((p) => p.tjAjuste && mismaTj(p.tjAjuste, nombre) && p.tjMes === mes) || null;
  function fechaPagoTj(t) {
    const [a, m] = t.mes.split('-').map(Number);
    const ultimo = new Date(a, m, 0).getDate();
    const dia = Number(t.cfg.diaPago) || (t.cuotasMes.length ? F.aFecha(t.cuotasMes[0].fecha).getDate() : ultimo);
    return t.mes + '-' + String(Math.min(dia, ultimo)).padStart(2, '0');
  }
  // Lo que falta para llegar al mínimo, sin contar el propio ajuste.
  const faltaParaMinimo = (t) => (t.minimo ? t.minimo - t.sumaMes : 0);
  // Devuelve true si cambió algo.
  function sincronizarAjusteTj(nombre, mes) {
    const t = infoTarjeta(nombre, mes);
    const previo = ajusteTarjeta(t.nombre, mes);
    if (previo && previo.pagado) return false; // ya lo pagaste: no se toca
    const falta = faltaParaMinimo(t);
    if (falta <= TOLERANCIA_MINIMO) { if (previo) { S.eliminar('pago', previo.id); return true; } return false; }
    const fecha = fechaPagoTj(t);
    if (previo && Number(previo.monto) === falta && fechaBase(previo) === fecha) return false;
    // Si lo postergaste, conserva la nueva fecha y solo pone al día la original.
    const fechas = previo && previo.postergadoDe ? { fecha: previo.fecha, postergadoDe: fecha } : { fecha };
    S.upsert('pago', Object.assign({}, previo || {
      id: idAjusteTj(t.nombre, mes), avisos: '3,1,0', recurrente: false, pagado: false, pagadoEl: '',
      categoria: categorias().includes('Deudas') ? 'Deudas' : 'Otros',
    }, {
      concepto: t.nombre + ' · otros cargos del extracto', monto: falta, fecha: fechas.fecha, dia: F.aFecha(fecha).getDate(),
      tjAjuste: t.nombre, tjMes: mes, nota: 'Gastos sin registrar, cuota de manejo, seguros o intereses: diferencia entre el pago mínimo y tus cuotas.',
    }, fechas.postergadoDe ? { postergadoDe: fechas.postergadoDe } : {}));
    return true;
  }
  // Si anotas o borras una compra de un mes que ya tiene extracto, los otros cargos se ponen al día solos.
  function revisarAjustesTj() {
    if (S.conectado() && (!st.cargado || st.sinConexion || st.pendientes || st.error)) return false;
    const desde = F.hoyIso().slice(0, 7);
    let cambio = false;
    tjConfig().forEach((cfg) => Object.keys(cfg.extractos || {}).forEach((mes) => {
      if (mes >= desde && Number(cfg.extractos[mes].minimo)) cambio = sincronizarAjusteTj(cfg.nombre, mes) || cambio;
    }));
    return cambio;
  }
  function guardarMinimo(fd) {
    const nombre = String(fd.get('tarjeta') || ''), mes = String(fd.get('mes') || '');
    const minimo = F.leerMonto(fd.get('minimo')), total = F.leerMonto(fd.get('total'));
    const cfg = Object.assign({ nombre }, tjDe(nombre) || {});
    const ext = Object.assign({}, cfg.extractos || {});
    if (minimo || total) ext[mes] = Object.assign({}, ext[mes] || {}, { minimo, total }); else delete ext[mes];
    cfg.extractos = ext;
    S.guardarTarjetas(tjConfig().filter((t) => !mismaTj(t.nombre, nombre)).concat([cfg]));
    ui.tjMes = { nombre, mes };
    sincronizarAjusteTj(nombre, mes);
    const t = infoTarjeta(nombre, mes), falta = faltaParaMinimo(t);
    toast(!minimo ? 'Pago mínimo borrado' : falta > TOLERANCIA_MINIMO ? 'Guardado: ' + F.dinero(falta) + ' de otros cargos quedan como pago el ' + F.corta(fechaPagoTj(t)) : t.cuadra || Math.abs(falta) <= TOLERANCIA_MINIMO ? 'El pago mínimo cuadra con tus cuotas' : 'Guardado: tus cuotas suman más que el mínimo');
  }

  // ---------- Pegar una lista de compras de la tarjeta ----------
  // Una línea por compra: fecha, valor y número de cuotas, en el orden que sea. Ej.: "19/06/2026; Compra nacional; 29.930; 30".
  const leerTasa = (v) => { const n = parseFloat(String(v || '').replace(/[^\d,.]/g, '').replace(',', '.')); return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0; };
  const MES_IDX = { ene: 0, feb: 1, mar: 2, abr: 3, may: 4, jun: 5, jul: 6, ago: 7, sep: 8, set: 8, oct: 9, nov: 10, dic: 11 };
  function leerLineasCompras(texto) {
    const hoy = F.hoyIso();
    let anioCtx = 0;
    const res = [];
    String(texto || '').split(/\r?\n/).forEach((linea0, i) => {
      let linea = linea0.trim();
      if (!linea) return;
      // Encabezado "Mayo 2026": da el año a las líneas siguientes que no lo traen.
      const cab = linea.match(/^([a-záéíóú]+)\.?\s+(\d{4})$/i);
      if (cab && MES_IDX[cab[1].slice(0, 3).toLowerCase()] !== undefined) { anioCtx = Number(cab[2]); return; }
      let { fecha, m } = buscarFecha(linea, anioCtx, hoy);
      if (m && fecha) linea = linea.replace(m, ' ');
      // Datos que trae el extracto: "cuota $ 207", "saldo $ 7.067", "26,27% E.A."
      let valorCuota = 0, saldo = null, tasa = 0, tasaDada = false;
      if ((m = linea.match(/\bcuota\s*(?:de\s*)?\$\s*([\d.,]+)/i))) { valorCuota = montoTexto(m[1]); linea = linea.replace(m[0], ' '); }
      if ((m = linea.match(/\bsaldo\s*\$\s*([\d.,]+)/i))) { saldo = montoTexto(m[1]); linea = linea.replace(m[0], ' '); }
      if ((m = linea.match(/(\d{1,3}(?:[.,]\d{1,5})?)\s*%\s*e\.?\s?a\.?/i))) { tasa = leerTasa(m[1]); tasaDada = true; linea = linea.replace(m[0], ' '); }
      let cuotas = 0, cuotaActual = 0;
      if ((m = linea.match(/\bcuotas?\s*(\d{1,3})\s*(?:\/|de)\s*(\d{1,3})\b/i)) || (m = linea.match(/(?:^|[\s;,\t])(\d{1,3})\s*\/\s*(\d{1,3})(?=[\s;,\t]|$)/))) {
        if (+m[1] >= 1 && +m[1] <= +m[2] && +m[2] <= 120) { cuotaActual = +m[1]; cuotas = +m[2]; linea = linea.replace(m[0], ' '); }
      }
      if (cuotas) { /* ya está */ } else if ((m = linea.match(/\b(\d{1,3})\s*cuotas?\b/i)) || (m = linea.match(/\b[xX]\s*(\d{1,3})\b/))) { cuotas = +m[1]; linea = linea.replace(m[0], ' '); }
      // Valor: el número con puntos de miles o con "$"; si no, el número más grande.
      let valor = 0;
      // Primero los valores con formato de plata; un número suelto (p. ej. de autorización) solo si no hay otro.
      // Acepta 1.544.079 o 1.544.079,00 (Colombia) y 1,544,079.00 (formato gringo).
      let nums = linea.match(/\$?\s*\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\$?\s*\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\$\s*\d+(?:[.,]\d{2})?/g) || [];
      if (!nums.length) nums = linea.match(/\b\d{4,}(?:[.,]\d{2})?\b/g) || [];
      nums.forEach((t) => { const v = montoTexto(t); if (v > valor) { valor = v; m = t; } });
      if (valor) linea = linea.replace(m, ' ');
      if (!cuotas) { const c = linea.match(/(?:^|[\s;,\t])(\d{1,3})(?=[\s;,\t]*$)/); if (c && +c[1] >= 1 && +c[1] <= 120) { cuotas = +c[1]; linea = linea.replace(new RegExp(c[1] + '(?=[\\s;,\\t]*$)'), ' '); } }
      // Lo que queda es la descripción, sin números sueltos (autorizaciones, saldos).
      const desc = linea.replace(/\$?\s*-?\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?/g, ' ').replace(/(^|\s)[\d.,]+(?=\s|$)/g, ' ').replace(/[-–$;|\t]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^[,.\s]+|[,.\s]+$/g, '');
      const err = !fecha ? 'sin fecha' : !valor ? 'sin valor' : (cuotas < 0 || cuotas > 120) ? 'cuotas' : '';
      res.push({ linea: i + 1, texto: linea0.trim(), fecha, valor, cuotas: cuotas || 1, cuotaActual, valorCuota, saldo, tasa, tasaDada, desc: desc ? desc.charAt(0).toUpperCase() + desc.slice(1).toLowerCase() : 'Compra', error: err });
    });
    return res;
  }
  const montoTexto = (t) => F.leerMonto(String(t).replace(/[.,]\d{1,2}\s*$/, ''));
  function buscarFecha(linea, anioCtx, hoy) {
    let m, fecha = '';
    const mes = (t) => MES_IDX[String(t).slice(0, 3).toLowerCase()];
    if ((m = linea.match(/\b(\d{4})[/-](\d{1,2})[/-](\d{1,2})\b/))) fecha = F.iso(new Date(+m[1], +m[2] - 1, +m[3]));
    else if ((m = linea.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\b/))) fecha = F.iso(new Date(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2] - 1, +m[1]));
    else if ((m = linea.match(/\b(\d{1,2})(?:\s+de\s+|[\s/.-]+)([a-záéíóú]{3,})\.?(?:(?:,?\s+de\s+|[\s/.,-]+)(\d{4}))?\b/i)) && mes(m[2]) !== undefined) fecha = fechaSinAnio(mes(m[2]), +m[1], m[3] ? +m[3] : anioCtx, hoy);
    else if ((m = linea.match(/\b([a-záéíóú]{3,})\.?\s+(\d{1,2})(?:,?\s+(?:de\s+)?(\d{4}))?\b/i)) && mes(m[1]) !== undefined) fecha = fechaSinAnio(mes(m[1]), +m[2], m[3] ? +m[3] : anioCtx, hoy);
    return { fecha, m: fecha ? m[0] : null };
  }
  // "Junio 19" sin año: el más reciente que no sea futuro.
  function fechaSinAnio(mes, dia, anio, hoy) {
    if (anio) return F.iso(new Date(anio, mes, dia));
    const a = Number(hoy.slice(0, 4));
    const f = F.iso(new Date(a, mes, dia));
    return f > hoy ? F.iso(new Date(a - 1, mes, dia)) : f;
  }
  // Fecha de la primera cuota: el día de pago después del corte; sin corte, el día de pago del mes siguiente.
  function primeraCuotaTarjeta(fechaCompra, cfg) {
    const dp = Number(cfg.diaPago) || 0, dc = Number(cfg.diaCorte) || 0;
    if (!dp) return F.sumarMeses(fechaCompra, 1);
    const d = F.aFecha(fechaCompra);
    const mes1 = F.iso(new Date(d.getFullYear(), d.getMonth(), 1));
    if (!dc) return F.sumarMeses(mes1, 1, dp);
    let corte = F.sumarMeses(mes1, 0, dc);
    if (corte < fechaCompra) corte = F.sumarMeses(mes1, 1, dc);
    let pago = F.sumarMeses(corte.slice(0, 8) + '01', 0, dp);
    if (pago <= corte) pago = F.sumarMeses(pago, 1, dp);
    return pago;
  }
  // Compras que vienen del extracto ("rodantes"): solo existe el documento de la cuota que toca;
  // las siguientes se calculan con el saldo de capital, el capital de cada cuota y la tasa.
  function proyeccionRodante(c) {
    const n = Number(c.cuotas) || 1, X = Number(c.cuota) || 1;
    const rm = Number(c.tasaEA) && n > 1 ? Math.pow(1 + Number(c.tasaEA) / 100, 1 / 12) - 1 : 0;
    const capCuota = Number(c.capCuota) || 0, dia = F.aFecha(c.fecha).getDate();
    let B = Number(c.saldoCap) || 0;
    const l = [];
    for (let i = X; i <= n && B > 0.5; i++) {
      const cap = Math.round(i === n ? B : Math.min(capCuota || B / (n - i + 1), B));
      const interes = Math.round(B * rm);
      l.push({ cuota: i, fecha: F.sumarMeses(c.fecha, i - X, dia), capital: cap, interes, monto: cap + interes });
      B -= cap;
    }
    return l;
  }
  function siguienteRodante(c) {
    const saldo = Math.max(0, Number(c.saldoCap) - Number(c.capital || 0));
    if (Number(c.cuota) >= Number(c.cuotas) || saldo < 1) return null;
    const nx = Object.assign({}, c, { cuota: Number(c.cuota) + 1, saldoCap: saldo, fecha: F.sumarMeses(fechaBase(c), 1, F.aFecha(fechaBase(c)).getDate()), pagado: false, pagadoEl: '' });
    delete nx.postergadoDe;
    const q = proyeccionRodante(nx)[0];
    return Object.assign(nx, { id: c.plan + '-' + nx.cuota, dia: F.aFecha(nx.fecha).getDate(), capital: q.capital, interes: q.interes, monto: q.monto, concepto: c.planNombre + ' · cuota ' + nx.cuota + ' de ' + c.cuotas });
  }
  // Compra que viene del extracto con su cuota y su saldo: se arma desde lo que falta, no desde el valor original.
  function planDesdeExtracto(x, cfg, tasaForm) {
    const n = x.cuotas, X = Math.max(1, x.cuotaActual), fx = cfg.fext || F.hoyIso();
    let B = x.saldo == null ? x.valorCuota * (n - X + 1) : (x.saldo + x.valorCuota <= x.valor + 1 ? x.saldo + x.valorCuota : x.saldo);
    const B0 = B;
    const tasa = n > 1 ? (x.tasaDada ? x.tasa : tasaForm || 0) : 0;
    const rm = tasa ? Math.pow(1 + tasa / 100, 1 / 12) - 1 : 0;
    const dia = F.aFecha(fx).getDate();
    const cuotas = [];
    for (let i = 1; i <= n; i++) {
      const fecha = F.sumarMeses(fx, i - X, dia);
      if (i < X) { cuotas.push({ fecha, capital: 0, interes: 0, monto: x.valorCuota || Math.round(x.valor / n), antes: true }); continue; }
      const cap = i === n ? B : Math.min(x.valorCuota || B / (n - i + 1), B);
      const interes = Math.round(B * rm);
      cuotas.push({ fecha, capital: Math.round(cap), interes, monto: Math.round(cap) + interes });
      B -= cap;
    }
    return { primera: cuotas[0].fecha, cuotas, conInteres: !!rm, tasa, extracto: true, saldoInicial: Math.round(B0) };
  }
  function planLote(x, cfg, tasa) {
    // Compra diferida del ticket: cada cuota con su fecha, su valor, su capital y su interés, como los da la tienda.
    if (x.detalle) return { primera: x.detalle[0].fecha, cuotas: x.detalle.map((c) => ({ fecha: c.fecha, capital: c.capital, interes: c.interes, fianza: c.fianza, monto: c.monto })), conInteres: false, detalle: true };
    if (x.valorCuota && x.cuotaActual) return planDesdeExtracto(x, cfg, tasa);
    // "Cuota 3/30" en un extracto que se paga el 5 dic: la cuota 1 fue el 5 oct.
    const primera = x.cuotaActual && cfg.fext ? F.sumarMeses(cfg.fext, -(x.cuotaActual - 1), F.aFecha(cfg.fext).getDate()) : primeraCuotaTarjeta(x.fecha, cfg);
    const am = tasa && x.cuotas > 1 ? amortizar(x.valor, tasa, 0, { n: x.cuotas }) : null;
    const filas = am && !am.error ? am.filas : null;
    const base = Math.round(x.valor / x.cuotas);
    const cuotas = [];
    for (let i = 0; i < x.cuotas; i++) {
      const f = filas ? filas[i] : null;
      cuotas.push({ fecha: F.sumarMeses(primera, i, F.aFecha(primera).getDate()), capital: f ? f.capital : 0, interes: f ? f.interes : 0, monto: f ? f.capital + f.interes : (i === x.cuotas - 1 ? x.valor - base * (x.cuotas - 1) : base) });
    }
    return { primera, cuotas, conInteres: !!filas };
  }
  const esPagadaLote = (c, marcar, hoy) => !!c.antes || (marcar && c.fecha < hoy);
  const yaEstaLote = (nombre, x) => comprasDeTarjeta(nombre).some((p) => p.l[0].fechaCompra === x.fecha && Number(p.l[0].planTotal) === x.valor);
  function vistaLote(nombre) {
    if (!tjDe(nombre) && !tarjetasUsadas().some((n) => mismaTj(n, nombre))) return vacioNoEncontrado('#/deudas');
    const cfg = tjDe(nombre) || { nombre };
    return '<div class="pagina form">' + cabForm('Subir extracto o pegar compras', '#/tarjeta/' + encodeURIComponent(nombre)) +
      '<form id="form-lote" class="formulario" novalidate><input type="hidden" name="tarjeta" value="' + h(nombre) + '">' +
      '<p class="ayuda">Pega o escribe una compra por línea con su fecha, su valor y sus cuotas, como salen en la app del banco. Ejemplo:<br><code>19/06/2026; Compra nacional; 29.930; 30</code><br><code>Junio 09 · Mercado · $ 284.000 · 30 cuotas</code></p>' +
      '<div class="subir-ext"><label class="btn secundario ancho" for="lt-archivo">' + icono('arriba', 18) + ' Subir extracto (PDF)</label><input id="lt-archivo" type="file" accept="application/pdf,.pdf,.txt,.csv,text/plain,text/csv" class="oculto">' +
      '<div id="lt-clave-box" class="fila-minimo" hidden><div class="campo-grupo crece"><label class="lbl" for="lt-clave">Clave del PDF</label><input id="lt-clave" type="password" class="campo" autocomplete="off" placeholder="Muchos bancos usan tu cédula"></div><button type="button" class="btn secundario" data-accion="abrir-pdf">Abrir</button></div>' +
      '<div id="lt-ext" aria-live="polite"></div>' +
      '<input type="hidden" name="fext" id="lt-fext"><input type="hidden" name="minExt" id="lt-min"><input type="hidden" name="cupoExt" id="lt-cupo"><input type="hidden" name="capExt"><input type="hidden" name="intExt"><input type="hidden" name="cargosExt"><input type="hidden" name="totalExt"></div>' +
      '<p class="ayuda-campo">El extracto se lee en este dispositivo; no se sube a ningún lado. Lo que la app encuentre queda abajo para que lo revises antes de crear.</p>' +
      '<div class="campo-grupo"><label class="lbl" for="lt-texto">Compras de ' + h(cfg.nombre || nombre) + '</label><textarea id="lt-texto" name="texto" class="campo" rows="8" placeholder="19/06/2026; Compra nacional; 29.930; 30"></textarea></div>' +
      '<div class="dos"><div class="campo-grupo"><label class="lbl" for="lt-tasa">Tasa E.A. % <span class="suave">(opcional)</span></label><input id="lt-tasa" name="tasaEA" class="campo" inputmode="decimal" autocomplete="off" value="' + h(cfg.tasaEA ? String(cfg.tasaEA).replace('.', ',') : '') + '" placeholder="Ej.: 28,5"></div>' +
      '<div class="campo-grupo"><label class="lbl" for="lt-dia">Día de pago</label><input id="lt-dia" name="diaPago" type="number" inputmode="numeric" min="1" max="31" class="campo" value="' + h(cfg.diaPago || '') + '"></div></div>' +
      '<div class="dos"><div class="campo-grupo"><label class="lbl" for="lt-corte">Día de corte <span class="suave">(opcional)</span></label><input id="lt-corte" name="diaCorte" type="number" inputmode="numeric" min="1" max="31" class="campo" value="' + h(cfg.diaCorte || '') + '"></div><span></span></div>' +
      '<p class="ayuda-campo">Con la tasa, cada cuota lleva su capital e interés (como el banco). Sin tasa, cada cuota es el valor dividido entre las cuotas. Con el día de corte y el de pago, la app sabe en qué mes cae la primera cuota.</p>' +
      '<label class="check"><input type="checkbox" name="pagadas" checked><span class="caja-check" aria-hidden="true">' + icono('check', 14, 3) + '</span>Marcar como pagadas las cuotas con fecha anterior a hoy</label>' +
      '<div id="lt-prev" class="lote-prev" aria-live="polite"></div>' +
      '<p class="error-form" role="alert"></p>' +
      '<div class="pie-form"><button type="submit" class="btn grande" id="lt-crear" disabled>Crear compras</button></div></form></div>';
  }
  function datosLote(f) {
    const nombre = f.elements.tarjeta.value;
    const cfg = Object.assign({}, tjDe(nombre) || { nombre }, { diaPago: Number(f.elements.diaPago.value) || 0, diaCorte: Number(f.elements.diaCorte.value) || 0, fext: f.elements.fext.value || '' });
    const tasa = leerTasa(f.elements.tasaEA.value);
    // Cada línea se empareja con una compra que ya esté (misma fecha y valor), sin usar dos veces la misma.
    const usadas = new Set();
    const filas = leerLineasCompras(f.elements.texto.value).map((x) => {
      if (x.error) return x;
      const pl = planesExt.find((q) => q.fecha === x.fecha && q.valor === x.valor && q.cuotas.length === x.cuotas);
      if (pl) {
        x.detalle = pl.cuotas;
        // Lo que se creó antes con este mismo ticket, cuando cada fila quedaba como una compra de 1 cuota ("1", "2"…).
        x.malas = comprasDeTarjeta(nombre).filter((p) => Number(p.l[0].cuotas) === 1 && /^\d{1,3}$/.test(String(p.l[0].planNombre || '').trim()) &&
          pl.filasSueltas.some((r) => String(r.n) === String(p.l[0].planNombre).trim() && r.fecha === p.l[0].fechaCompra && r.valor === Number(p.l[0].planTotal)));
        // La misma compra ya anotada a mano (mismas cuotas, fechas y valores): no se duplica, se le agrega el desglose.
        const malasIds = new Set(x.malas.map((m) => m.id));
        const candidatas = comprasDeTarjeta(nombre).concat(planes('deuda').filter((p) => mismaTj(p.l[0].contraparte, nombre)));
        const igual = candidatas.find((p) => !malasIds.has(p.id) && p.l.length === pl.cuotas.length &&
          p.l.slice().sort((a, b) => a.cuota - b.cuota).every((c, i) => fechaBase(c) === pl.cuotas[i].fecha && Math.abs(Number(c.monto) - pl.cuotas[i].monto) <= 2));
        if (igual) {
          const falta = igual.l.some((c) => Number(c.capital) !== pl.cuotas[Number(c.cuota) - 1].capital || Number(c.interes) !== pl.cuotas[Number(c.cuota) - 1].interes);
          return Object.assign(x, { completa: falta ? igual : null, repetida: !falta, existente: igual, actualiza: false });
        }
      }
      const ya = comprasDeTarjeta(nombre).find((p) => !usadas.has(p.id) && p.l[0].fechaCompra === x.fecha && Number(p.l[0].planTotal) === x.valor);
      if (ya) usadas.add(ya.id);
      const actualiza = !!(ya && ya.rodante && ya.proxima && x.valorCuota && x.cuotaActual && (ya.nombre !== x.desc || x.cuotaActual > Number(ya.proxima.cuota) || (x.cuotaActual === Number(ya.proxima.cuota) && Math.abs(Number(ya.proxima.saldoCap) - planLote(x, cfg, tasa).saldoInicial) > 1)));
      // Un extracto más viejo que lo que ya marcaste no echa para atrás las cuotas.
      return Object.assign(x, { repetida: !!ya, existente: ya || null, actualiza });
    });
    const buenas = filas.filter((x) => !x.error && !x.repetida && !x.completa);
    const malas = [].concat(...filas.filter((x) => x.malas && !x.error).map((x) => x.malas));
    return { nombre, cfg, tasa, filas, buenas, cambios: filas.filter((x) => x.actualiza || x.completa), malas };
  }
  function mostrarLote() {
    const f = document.getElementById('form-lote');
    if (!f) return;
    const d = datosLote(f);
    const prev = document.getElementById('lt-prev');
    const btn = document.getElementById('lt-crear');
    const conExt = !!(f.elements.minExt.value || f.elements.cupoExt.value);
    if (!d.filas.length) { prev.innerHTML = ''; btn.disabled = !conExt; btn.textContent = conExt ? 'Guardar datos del extracto' : 'Crear compras'; return; }
    const hoy = F.hoyIso();
    let total = 0, pendiente = 0, cuotaMes = 0;
    const mes = hoy.slice(0, 7);
    const li = d.filas.map((x) => {
      if (x.completa) return '<li><span class="crece"><span>' + h(x.completa.nombre) + ' · ' + x.cuotas + ' cuotas</span><span class="meta">Ya la tenías anotada: no se duplica, se le agrega el capital, el interés y el aval de cada cuota</span></span><strong>' + F.dinero(x.valor) + '</strong></li>';
      if (x.actualiza) return '<li><span class="crece"><span>' + h(x.desc) + ' · ' + F.corta(x.fecha) + ' ' + x.fecha.slice(0, 4) + '</span><span class="meta">Ya está: se pone al día en la cuota ' + x.cuotaActual + ' de ' + x.cuotas + '</span></span><strong>' + F.dinero(x.valor) + '</strong></li>';
      if (x.error || x.repetida) return '<li class="mal"><span class="crece"><span>Línea ' + x.linea + ': ' + h(x.texto) + '</span><span class="meta">' + (x.repetida ? 'Ya está en la app, no se vuelve a crear' : 'No entendí la ' + (x.error === 'sin fecha' ? 'fecha' : x.error === 'sin valor' ? 'el valor' : 'cantidad de cuotas')) + '</span></span></li>';
      const p = planLote(x, d.cfg, d.tasa);
      const marca = p.cuotas.map((c) => esPagadaLote(c, f.elements.pagadas.checked, hoy));
      const pagadas = marca.filter(Boolean).length;
      total += x.valor;
      pendiente += p.cuotas.filter((c, i) => !marca[i]).reduce((s2, c) => s2 + (p.conInteres || p.extracto || p.detalle ? c.capital : c.monto), 0);
      cuotaMes += p.cuotas.filter((c) => c.fecha.slice(0, 7) === mes).reduce((s2, c) => s2 + c.monto, 0);
      const vals = p.cuotas.map((c) => c.monto);
      const rango = Math.min(...vals) === Math.max(...vals) ? F.dinero(vals[0]) : F.dinero(Math.min(...vals)) + ' a ' + F.dinero(Math.max(...vals));
      if (p.detalle) return '<li><span class="crece"><span>' + h(x.desc) + ' · ' + F.corta(x.fecha) + ' ' + x.fecha.slice(0, 4) + '</span><span class="meta">Una compra en ' + x.cuotas + ' cuotas de ' + rango + ' (capital, interés, aval e IVA de cada una como en el ticket) · primera ' + F.corta(p.primera) + ' ' + p.primera.slice(0, 4) + (pagadas ? ' · ' + pagadas + (pagadas === 1 ? ' pagada' : ' pagadas') : '') + '</span></span><strong>' + F.dinero(x.valor) + '</strong></li>';
      return '<li><span class="crece"><span>' + h(x.desc) + ' · ' + F.corta(x.fecha) + ' ' + x.fecha.slice(0, 4) + '</span><span class="meta">' + (p.extracto ? 'Cuota ' + x.cuotaActual + ' de ' + x.cuotas + ' · debes ' + F.dinero(p.saldoInicial) + ' · esta cuota ' + F.dinero(p.cuotas[x.cuotaActual - 1].monto) + (p.tasa ? ' · ' + String(p.tasa).replace('.', ',') + ' % E.A.' : '') : x.cuotas + (x.cuotas === 1 ? ' cuota' : ' cuotas') + ' de ' + F.dinero(p.cuotas[0].monto) + (p.conInteres ? ' (con interés)' : '') + ' · primera ' + F.corta(p.primera)) + (pagadas ? ' · ' + pagadas + (pagadas === 1 ? ' pagada' : ' pagadas') : '') + '</span></span><strong>' + F.dinero(x.valor) + '</strong></li>';
    }).join('');
    prev.innerHTML = '<ul class="lista-tj">' + li + '</ul>' +
      (d.malas.length ? '<p class="aviso-tj">Antes este ticket quedó como ' + d.malas.length + ' compras sueltas ("1", "2"…). Se borran y queda la compra con sus cuotas.</p>' : '') +
      (d.buenas.length ? '<p class="ayuda-campo">' + d.buenas.length + (d.buenas.length === 1 ? ' compra' : ' compras') + ' por ' + F.dinero(total) + ' · saldo pendiente ' + F.dinero(pendiente) + ' · cuotas de este mes ' + F.dinero(cuotaMes) + '</p>' : '');
    btn.disabled = !d.buenas.length && !d.cambios.length && !d.malas.length && !conExt;
    btn.textContent = d.buenas.length ? 'Crear ' + d.buenas.length + (d.buenas.length === 1 ? ' compra' : ' compras') + (d.cambios.length ? ' y poner al día ' + d.cambios.length : '') : d.cambios.length ? 'Poner al día ' + d.cambios.length + (d.cambios.length === 1 ? ' compra' : ' compras') : d.malas.length ? 'Borrar ' + d.malas.length + ' compras sueltas' : conExt ? 'Guardar datos del extracto' : 'Crear compras';
  }
  function guardarLote(f, fd, err) {
    const d = datosLote(f);
    const minExt = F.leerMonto(fd.get('minExt')), cupoExt = F.leerMonto(fd.get('cupoExt')), fext = String(fd.get('fext') || '');
    const usarExt = !!fd.get('guardarExt') && (minExt || cupoExt);
    if (!d.buenas.length && !d.cambios.length && !d.malas.length && !usarExt) { err.textContent = 'No hay compras nuevas para crear.'; return; }
    if (d.tasa < 0 || d.tasa > 200) { err.textContent = 'Revisa la tasa E.A.'; return; }
    // Lo que se escribió de la tarjeta (tasa, día de pago y corte) queda guardado para la próxima vez.
    const cfg = Object.assign({}, tjDe(d.nombre) || { nombre: d.nombre }, { diaPago: d.cfg.diaPago, diaCorte: d.cfg.diaCorte, tasaEA: d.tasa });
    if (usarExt && cupoExt) cfg.cupo = cupoExt;
    if (usarExt && minExt && fext) {
      cfg.extractos = Object.assign({}, cfg.extractos || {}, { [fext.slice(0, 7)]: { minimo: minExt, total: F.leerMonto(fd.get('totalExt')), capital: F.leerMonto(fd.get('capExt')), intereses: F.leerMonto(fd.get('intExt')), cargos: F.leerMonto(fd.get('cargosExt')) } });
    }
    S.guardarTarjetas(tjConfig().filter((t) => !mismaTj(t.nombre, d.nombre)).concat([cfg]));
    const hoy = F.hoyIso();
    const marcar = !!fd.get('pagadas');
    const cat = categorias().includes('Deudas') ? 'Deudas' : 'Otros';
    const docs = [];
    const fx = d.cfg.fext || hoy;
    // Del extracto: un documento con la cuota que toca; las demás se calculan.
    const docRodante = (x, p, base) => {
      const q = p.cuotas[x.cuotaActual - 1];
      return Object.assign(base, {
        rodante: true, cuotas: x.cuotas, cuota: x.cuotaActual, saldoCap: p.saldoInicial, capCuota: x.valorCuota,
        tasaEA: p.tasa || 0, saldoInt: p.tasa ? p.saldoInicial : 0, capPag0: Math.max(0, x.valor - p.saldoInicial), intDesde: F.sumarMeses(fx, -1),
        fecha: q.fecha, dia: F.aFecha(q.fecha).getDate(), capital: q.capital, interes: q.interes, monto: q.monto, fianzaCuota: 0,
        concepto: base.planNombre + ' · cuota ' + x.cuotaActual + ' de ' + x.cuotas, pagado: false, pagadoEl: '',
      });
    };
    d.cambios.forEach((x) => {
      if (x.completa) {
        // Se conserva lo que anotaste (nombre, pagadas); solo se agrega el desglose de cada cuota.
        x.completa.l.forEach((c) => { const q = x.detalle[Number(c.cuota) - 1]; if (q) docs.push(Object.assign({}, c, { capital: q.capital, interes: q.interes, fianzaCuota: q.fianza, fechaCompra: c.fechaCompra || x.fecha, planTotal: Number(c.planTotal) || x.valor })); });
        return;
      }
      const act = x.existente.proxima;
      const p = planLote(x, d.cfg, d.tasa);
      // Si el extracto es más viejo que lo que ya marcaste, solo se corrige el nombre.
      if (x.cuotaActual < Number(act.cuota)) docs.push(Object.assign({}, act, { planNombre: x.desc, concepto: x.desc + ' · cuota ' + act.cuota + ' de ' + act.cuotas }));
      else docs.push(docRodante(x, p, Object.assign({}, act, { planNombre: x.desc })));
    });
    d.buenas.forEach((x) => {
      const p = planLote(x, d.cfg, d.tasa);
      const id = S.nuevoId();
      const nombre = x.desc;
      const comun = {
        plan: id, planNombre: nombre, contraparte: cfg.nombre, cuotas: x.cuotas, planTotal: x.valor, fechaCompra: x.fecha,
        avisos: '3,1,0', recurrente: false, categoria: cat, planFrecuencia: 'mensual',
        tasaEA: p.conInteres ? (p.tasa || d.tasa) : 0, saldoInt: p.conInteres ? (p.extracto ? p.saldoInicial : x.valor) : 0, fianza: 0, calcular: p.conInteres ? 'cuota' : '',
        intDesde: p.conInteres ? (p.extracto ? F.sumarMeses(d.cfg.fext || F.hoyIso(), -1) : x.fecha) : '',
        capPag0: p.extracto && p.conInteres ? Math.max(0, x.valor - p.saldoInicial) : 0,
      };
      if (p.extracto) {
        let doc = docRodante(x, p, Object.assign({}, comun, { id: id + '-' + x.cuotaActual }));
        // Si la fecha de esa cuota ya pasó, queda pagada y sigue la próxima.
        while (doc && marcar && doc.fecha < hoy) { docs.push(Object.assign({}, doc, { pagado: true, pagadoEl: doc.fecha })); doc = siguienteRodante(doc); }
        if (doc) docs.push(doc);
        return;
      }
      p.cuotas.forEach((c, i) => {
        const pagada = esPagadaLote(c, marcar, hoy);
        docs.push(Object.assign({}, comun, {
          id: id + '-' + (i + 1), cuota: i + 1, concepto: nombre + ' · cuota ' + (i + 1) + ' de ' + x.cuotas,
          fecha: c.fecha, dia: F.aFecha(c.fecha).getDate(), monto: c.monto, capital: c.capital, interes: c.interes, fianzaCuota: c.fianza || 0,
          pagado: pagada, pagadoEl: pagada ? c.fecha : '',
        }));
      });
    });
    if (docs.length) S.upsertVarios('pago', docs);
    d.malas.forEach((m) => m.l.forEach((c) => S.eliminar('pago', c.id)));
    if (usarExt && fext) ui.tjMes = { nombre: cfg.nombre, mes: fext.slice(0, 7) };
    if (usarExt && minExt && fext) sincronizarAjusteTj(cfg.nombre, fext.slice(0, 7));
    volverTras('#/tarjeta/' + encodeURIComponent(cfg.nombre));
    toast(!d.buenas.length && !d.cambios.length && d.malas.length ? d.malas.length + ' compras sueltas borradas' : d.buenas.length || d.cambios.length ? [d.buenas.length ? d.buenas.length + (d.buenas.length === 1 ? ' compra creada' : ' compras creadas') : '', d.cambios.length ? d.cambios.length + ' puestas al día' : ''].filter(Boolean).join(' y ') : 'Datos del extracto guardados');
  }

  // ---------- Leer el extracto (PDF o texto) en el navegador ----------
  let archivoExt = null;
  let planesExt = []; // compras diferidas leídas del ticket, con el detalle de cada cuota
  async function textoDePdf(archivo, clave) {
    const base = document.baseURI;
    const pdfjs = await import(new URL('lib/pdfjs/pdf.min.mjs', base).href);
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('lib/pdfjs/pdf.worker.min.mjs', base).href;
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await archivo.arrayBuffer()), password: clave || undefined, isEvalSupported: false }).promise;
    const lineas = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const pag = await doc.getPage(n);
      const cont = await pag.getTextContent();
      // Junta los pedazos de texto que están a la misma altura: así cada fila de la tabla queda en una línea.
      const filas = [];
      cont.items.filter((it) => it.str && it.str.trim()).forEach((it) => {
        const y = it.transform[5], x = it.transform[4];
        let fila = filas.find((f) => Math.abs(f.y - y) < 3);
        if (!fila) { fila = { y, partes: [] }; filas.push(fila); }
        fila.partes.push({ x, t: it.str.trim() });
      });
      filas.sort((a, b) => b.y - a.y).forEach((f) => lineas.push(f.partes.sort((a, b) => a.x - b.x).map((p) => p.t).join('  ')));
    }
    return lineas;
  }
  // Busca un dato del extracto por su nombre: el valor puede estar en la misma línea o en la siguiente.
  function datoExtracto(lineas, re, tipo) {
    const valores = (txt) => tipo === 'fecha' ? [buscarFecha(txt, 0, '9999-12-31').fecha].filter(Boolean)
      : tipo === 'monto' ? (txt.match(RE_MONTO) || []).map(montoTexto)
        : (txt.match(/\d{1,3}[.,]\d{1,5}\s*%/g) || []).map(leerTasa);
    // 1) El valor en la misma línea del nombre.
    for (let i = 0; i < lineas.length; i++) {
      const m = lineas[i].match(re);
      if (m) { const v = valores(lineas[i].slice(m.index + m[0].length)); if (v.length) return v[0]; }
    }
    // 2) Si no, en una de las dos líneas de abajo, cuando esa línea trae un solo valor de ese tipo.
    for (let i = 0; i < lineas.length; i++) {
      if (!re.test(lineas[i])) continue;
      for (const j of [i + 1, i + 2]) { const v = valores(lineas[j] || ''); if (v.length === 1) return v[0]; }
    }
    return 0;
  }
  const NO_ES_COMPRA = /\b(pago|pagos|abono|abonos|gracias|inter[eé]s(es)?|cuota de manejo|seguro|iva|gmf|comisi[oó]n|saldo|total|cupo|m[ií]nimo|fecha|per[ií]odo|tasa|transacci[oó]n|descripci[oó]n|pendiente|valor)\b/i;
  const RE_MONTO = /-?\$?\s*-?\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|-?\$?\s*-?\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|-?\$\s*-?\d+(?:[.,]\d{1,2})?/g;
  // Filas de movimientos de cualquier extracto: fecha, valores, "cuota/cuotas" y tasas.
  // Lo que importa es lo que queda por pagar: el valor de la cuota y el saldo de cada compra.
  function movimientosExtracto(lineas) {
    const hoy = F.hoyIso();
    const filas = [];
    lineas.forEach((l, i) => {
      const fm = buscarFecha(l, 0, hoy);
      if (!fm.fecha) return;
      let resto = l.replace(fm.m, ' ');
      const montos = (resto.match(RE_MONTO) || []).map((t) => ({ t, v: montoTexto(t), neg: /-/.test(t) }));
      if (!montos.length) return;
      montos.forEach((x) => { resto = resto.replace(x.t, ' '); });
      const fr = resto.match(/(?:^|\s)(\d{1,3})\s*\/\s*(\d{1,3})(?=\s|$)/);
      if (fr) resto = resto.replace(fr[0], ' ');
      const pcts = (resto.match(/\d{1,3}(?:[.,]\d{1,5})?\s*%/g) || []).map((t) => leerTasa(t));
      resto = resto.replace(/\d{1,3}(?:[.,]\d{1,5})?\s*%/g, ' ');
      filas.push({ i, fecha: fm.fecha, montos, fr: fr ? [+fr[1], +fr[2]] : null, pcts, propio: resto });
    });
    const conCuotas = filas.some((f) => f.fr);
    const esFila = new Set(filas.map((f) => f.i));
    const fragmento = (j) => {
      const t = (lineas[j] || '').trim();
      return t && !esFila.has(j) && t.length <= 45 && !/:\s*$/.test(t) && !(t.match(RE_MONTO) || []).length && !NO_ES_COMPRA.test(t) && !/\d{5,}/.test(t) ? t : '';
    };
    const usados = new Set();
    const limpiar = (t) => t.replace(/[+|*]/g, ' ').replace(/\s+/g, ' ').trim();
    const res = [];
    filas.forEach((f) => {
      if (conCuotas && (!f.fr || !f.fr[1] || f.fr[0] > f.fr[1])) return; // 0/0 = pagos, cargos y ajustes
      if (f.montos[0].neg || !f.montos[0].v || NO_ES_COMPRA.test(f.propio)) return;
      const pre = !usados.has(f.i - 1) ? fragmento(f.i - 1) : '';
      const sigTxt = fragmento(f.i + 1);
      const suf = sigTxt && !/^\+|\|\s*$/.test(sigTxt) ? sigTxt : '';
      if (suf) usados.add(f.i + 1);
      // El comercio va primero ("+COMPRA INTERNACIONA |" + "APPLE.COM/BILL" → "Apple.com/bill"); el tipo solo si no hay más.
      const tipoTxt = pre.includes('|') ? pre.split('|')[0] : '';
      const comercio = limpiar([pre.includes('|') ? pre.split('|').slice(1).join(' ') : pre, f.propio, suf].join(' '));
      const desc = (comercio || limpiar(tipoTxt)).slice(0, 60);
      const valor = f.montos[0].v;
      const otros = f.montos.slice(1).map((x) => x.v);
      const [X, Y] = f.fr || [0, 1];
      let valorCuota = 0, saldo = null;
      if (f.fr && otros.length >= 2) { valorCuota = otros[0]; saldo = otros[1]; }
      else if (f.fr && otros.length === 1) { if (otros[0] <= valor / Math.max(1, Y) * 1.5 + 1) valorCuota = otros[0]; else saldo = otros[0]; }
      if (f.fr && saldo != null && !valorCuota && Y - X + 1 > 0) valorCuota = Math.round(saldo / (Y - X + 1));
      const mx = f.pcts.length ? Math.max(...f.pcts) : 0;
      const tasa = mx >= 5 ? mx : mx > 0 ? Math.round((Math.pow(1 + mx / 100, 12) - 1) * 10000) / 100 : 0;
      const d = desc || 'Compra';
      res.push({ fecha: f.fecha, valor, cuotas: Y || 1, cuotaActual: X, valorCuota, saldo, tasa, tasaDada: f.pcts.length > 0, desc: d.charAt(0).toUpperCase() + d.slice(1).toLowerCase() });
    });
    return res;
  }
  function leerExtracto(lineas) {
    const fext = datoExtracto(lineas, /(fecha\s+l[ií]mite(\s+de\s+pago)?|p[aá]guese\s+(antes|hasta)|pagar\s+antes\s+de)/i, 'fecha');
    let corte = datoExtracto(lineas, /(fecha\s+(de\s+)?corte|corte\s+(de\s+)?facturaci[oó]n)/i, 'fecha');
    const minimo = datoExtracto(lineas, /pago\s+m[ií]nimo/i, 'monto');
    const cupo = datoExtracto(lineas, /cupo\s+(total|asignado|aprobado)/i, 'monto');
    const saldo = datoExtracto(lineas, /(pago\s+total|saldo\s+total|deuda\s+total|total\s+a\s+pagar)/i, 'monto');
    let tasa = datoExtracto(lineas, /tasa[^%\n]{0,40}?(e\.?\s?a\.?|efectiva\s+anual)/i, 'tasa');
    if (!tasa) { const t = lineas.join(' ').match(/(\d{1,3}[.,]\d{1,4})\s*%\s*(e\.?\s?a\.?|efectiva\s+anual)/i); if (t) tasa = leerTasa(t[1]); }
    const capital = datoExtracto(lineas, /abono\s+a\s+capital/i, 'monto');
    const intereses = datoExtracto(lineas, /intereses?\s+corrientes?/i, 'monto');
    const cargos = datoExtracto(lineas, /cuota\s+de\s+manejo/i, 'monto') + datoExtracto(lineas, /(p[oó]liza|seguro)\s+(de\s+)?(vida\s+)?deudor/i, 'monto') + datoExtracto(lineas, /intereses?\s+de\s+mora/i, 'monto');
    // Ticket de una compra diferida: sus filas numeradas son las cuotas de UNA compra, no compras sueltas.
    const plan = window.Desembolso ? Desembolso.leer(lineas) : null;
    // En el ticket, "Corte" es el título de la columna de fechas de las cuotas, no el día de corte de la tarjeta.
    if (plan) corte = '';
    const movs = movimientosExtracto(plan ? lineas.map((l, i) => (plan.usadas.includes(i) ? '' : l)) : lineas);
    const fmt = (n) => Math.round(n).toLocaleString('es-CO').replace(/,/g, '.');
    const lineaPlan = plan ? [F.aTextoUsuario(plan.fecha), plan.desc.replace(/;/g, ' '), fmt(plan.valor), plan.cuotas.length + ' cuotas'].join('; ') : '';
    const texto = (lineaPlan ? [lineaPlan] : []).concat(movs.map((x) => [F.aTextoUsuario(x.fecha), x.desc.replace(/;/g, ' '), fmt(x.valor),
      x.cuotaActual ? 'cuota ' + x.cuotaActual + '/' + x.cuotas : x.cuotas + (x.cuotas === 1 ? ' cuota' : ' cuotas'),
      x.valorCuota ? 'cuota $' + fmt(x.valorCuota) : '', x.saldo != null && x.valorCuota ? 'saldo $' + fmt(x.saldo) : '',
      x.tasaDada ? String(x.tasa).replace('.', ',') + '% E.A.' : ''].filter(Boolean).join('; '))).join('\n');
    return { fext, corte, minimo, cupo, saldo, tasa, capital, intereses, cargos, movs, texto, plan };
  }
  async function cargarExtracto(archivo, clave) {
    if (archivo) archivoExt = archivo;
    if (!archivoExt) return;
    const caja = document.getElementById('lt-ext');
    const boxClave = document.getElementById('lt-clave-box');
    caja.innerHTML = '<p class="ayuda-campo">Leyendo el extracto…</p>';
    let lineas;
    try {
      const esPdf = /pdf$/i.test(archivoExt.type) || /\.pdf$/i.test(archivoExt.name);
      lineas = esPdf ? await textoDePdf(archivoExt, clave) : String(await archivoExt.text()).split(/\r?\n/).map((l) => l.replace(/[;,\t]+/g, '  '));
    } catch (e) {
      if (e && e.name === 'PasswordException') {
        boxClave.hidden = false;
        caja.innerHTML = '<p class="aviso-tj mal">' + (e.code === 2 ? 'Esa clave no abre el PDF. Intenta otra vez.' : 'El PDF tiene clave. Escríbela y toca Abrir.') + '</p>';
        document.getElementById('lt-clave').focus();
      } else {
        caja.innerHTML = '<p class="aviso-tj mal">No pude leer ese archivo. Si es una foto o un PDF escaneado, pega la lista abajo.</p>';
      }
      return;
    }
    boxClave.hidden = true;
    const x = leerExtracto(lineas);
    planesExt = x.plan ? [x.plan] : [];
    const f = document.getElementById('form-lote');
    const visto = '<details class="texto-leido"><summary>Ver el texto que leí del extracto</summary><pre>' + h(lineas.slice(0, 200).join('\n')) + '</pre></details>';
    if (x.texto) f.elements.texto.value = x.texto;
    // Sin tasa general, la más común entre las compras.
    // Sin tasa general, la de la compra más reciente.
    if (!x.tasa) { const ult = x.movs.filter((m) => m.tasa).sort((a, b) => b.fecha.localeCompare(a.fecha))[0]; if (ult) x.tasa = ult.tasa; }
    if (x.tasa) f.elements.tasaEA.value = String(x.tasa).replace('.', ',');
    if (x.fext) f.elements.diaPago.value = F.aFecha(x.fext).getDate();
    if (x.corte) f.elements.diaCorte.value = F.aFecha(x.corte).getDate();
    f.elements.fext.value = x.fext || '';
    f.elements.minExt.value = x.minimo || '';
    f.elements.cupoExt.value = x.cupo || '';
    f.elements.capExt.value = x.capital || '';
    f.elements.intExt.value = x.intereses || '';
    f.elements.cargosExt.value = x.cargos || '';
    f.elements.totalExt.value = x.saldo || '';
    const datos = [
      x.fext ? 'fecha límite ' + F.corta(x.fext) + ' ' + x.fext.slice(0, 4) : '', x.corte ? 'corte ' + F.corta(x.corte) : '',
      x.minimo ? 'pago mínimo ' + F.dinero(x.minimo) : '', x.saldo ? 'pago total ' + F.dinero(x.saldo) : '',
      x.cupo ? 'cupo ' + F.dinero(x.cupo) : '', x.tasa ? 'tasa ' + String(x.tasa).replace('.', ',') + ' % E.A.' : '',
    ].filter(Boolean);
    if (x.plan) datos.push('1 compra en ' + x.plan.cuotas.length + ' cuotas');
    if (!datos.length && !x.movs.length && !x.plan) {
      caja.innerHTML = '<p class="aviso-tj mal">No encontré datos en el extracto. Si es una foto o un PDF escaneado, pega la lista abajo.</p>' + visto;
      return;
    }
    caja.innerHTML = '<div class="aviso-tj ok"><span><strong>Del extracto:</strong> ' + h(datos.join(' · ') || 'sin datos generales') + (x.movs.length || !x.plan ? ' · ' + x.movs.length + (x.movs.length === 1 ? ' movimiento' : ' movimientos') : '') + '.' +
      (x.fext && !x.movs.some((m) => m.cuotaActual) ? '' : '') + '</span></div>' +
      (x.minimo || x.cupo ? '<label class="check"><input type="checkbox" name="guardarExt" checked><span class="caja-check" aria-hidden="true">' + icono('check', 14, 3) + '</span>Guardar en la tarjeta ' + (x.minimo ? 'el pago mínimo' + (x.fext ? ' de ' + F.MESES[F.aFecha(x.fext).getMonth()] : '') : '') + (x.minimo && x.cupo ? ' y ' : '') + (x.cupo ? 'el cupo' : '') + '</label>' : '') +
      (x.minimo && !x.fext ? '<p class="ayuda-campo">No encontré la fecha límite, así que el pago mínimo no se puede guardar en un mes.</p>' : '') +
      (!x.movs.length && !x.plan ? '<p class="aviso-tj mal">No encontré las compras en el extracto. Abre "Ver el texto que leí" y cópialas abajo, o mándame una captura de esa parte.</p>' : '') + visto;
    mostrarLote();
  }
  function tarjetasUsadas() {
    return Array.from(new Set(pagos().filter((p) => p.plan && tipoPlan(p) === 'compra').map(cupoDe).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'es'));
  }
  function acreedoresUsados() {
    return Array.from(new Set(pagos().filter((p) => p.planTipo === 'deuda').map((p) => p.contraparte).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'es'));
  }
  function personasUsadas() {
    return Array.from(new Set(cobros().map((p) => p.contraparte).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'es'));
  }
  function vistaFormPlan(id, tipoNuevo, vinculoId) {
    const l = id ? cuotasDe(id) : [];
    if (id && !l.length) return vacioNoEncontrado('#/deudas');
    const x = id ? infoPlan(id, l) : null;
    const tipo = x ? x.tipo : tipoNuevo;
    const prestamo = tipo === 'prestamo';
    const paraOtro = !id && tipoNuevo === 'otro';
    const deuda = tipo === 'deuda' || paraOtro;
    // Si viene de un préstamo del banco a tu nombre, se llena con sus datos.
    const deudaBase = !id && vinculoId && cuotasDe(vinculoId).length ? infoPlan(vinculoId, cuotasDe(vinculoId)) : null;
    const p0 = l[0] || (deudaBase ? { contraparte: deudaBase.paraPersona, planNombre: 'Préstamo en ' + deudaBase.contraparte, planTotal: Number(cuotasDe(vinculoId)[0].planTotal) || 0, monto: cuotasDe(vinculoId)[0].monto, vinculo: vinculoId } : {});
    const pend = l.filter((c) => !c.pagado);
    // El valor que más se repite (en préstamos que hiciste cada cuota puede tener otro valor).
    const moda = (lista) => { const k = {}; lista.forEach((c) => { k[c.monto] = (k[c.monto] || 0) + 1; }); return Object.keys(k).sort((a, b) => k[b] - k[a])[0]; };
    // Las primas tienen su propio valor y fechas: la cuota normal y su fecha salen de las demás.
    const pendNormales = pend.filter((c) => !c.prima).sort(porFecha('fecha'));
    const pendPrimas = pend.filter((c) => c.prima).sort(porFecha('fecha'));
    const conPrimas = l.some((c) => c.prima);
    const valorPrima = conPrimas ? Number((pendPrimas[0] || l.filter((c) => c.prima).pop()).monto) || 0 : 0;
    const valorCuota = tipo === 'prestamo' && l.length ? Number(moda(l)) : pendNormales.length ? pendNormales[0].monto : pend.length ? pend[0].monto : (p0.monto || '');
    const fmt = (n) => (n ? Number(n).toLocaleString('es-CO').replace(/,/g, '.') : '');
    let primera = x ? p0.fecha : F.hoyIso();
    const fin = x && x.tipo !== 'prestamo' && Number(p0.tasaEA) ? finanzasPlan(x) : null;
    const proximaPend = x ? (pendNormales.length ? pendNormales[0].fecha : pend.length ? pend.sort(porFecha('fecha'))[0].fecha : l[l.length - 1].fecha) : F.hoyIso();
    const diasPersona = prestamo ? diasPagoDe(p0.contraparte) : null;
    const frec = p0.planFrecuencia || (diasPersona ? 'persona' : 'mensual');
    // Lo que te repone una persona a la que ya sabes cuándo le pagan: empieza en su día de pago tras la próxima cuota de la entidad.
    if (!x && deudaBase && diasPersona) {
      const sig = cuotasDe(vinculoId).filter((c) => !c.pagado).map((c) => c.fecha).sort()[0] || F.hoyIso();
      primera = diaPagoDesde(sig, diasPersona);
    }
    const filasIniciales = l.map((c) => ({ fecha: c.fecha, pagada: !!c.pagado, fija: !!c.pagado, monto: Number(c.monto) !== Number(valorCuota) ? c.monto : 0 }));
    const av = String(p0.avisos == null ? '3,1,0' : p0.avisos).split(',');
    const chk = (v, txt) => '<label class="check"><input type="checkbox" name="aviso" value="' + v + '"' + (av.includes(v) ? ' checked' : '') + '><span class="caja-check" aria-hidden="true">' + icono('check', 14, 3) + '</span>' + h(txt) + '</label>';
    const catActual = x ? catDe(p0) : (categorias().includes('Deudas') ? 'Deudas' : 'Otros');
    const opcionesCat = categorias().includes(catActual) ? categorias() : categorias().concat([catActual]);
    const lista = prestamo ? personasUsadas() : Array.from(new Set(nombresTarjetas().concat(acreedoresUsados())));
    const tjPre = ui.tjPre || ''; ui.tjPre = '';
    return '<div class="pagina form">' + cabForm(prestamo ? (p0.vinculo ? 'Lo que te repone' : 'Le presté a alguien') : paraOtro ? 'Crédito o compra para otra persona' : (x ? 'Editar cuotas' : 'Compra o crédito a cuotas'), x ? '#/plan/' + encodeURIComponent(id) : (prestamo ? '#/me-deben' : '#/deudas')) +
      '<form id="form-plan" class="formulario" novalidate>' +
      (prestamo
        ? '<div class="campo-grupo"><label class="lbl" for="pl-quien">' + (p0.vinculo ? '¿Quién te va a reponer?' : '¿A quién le prestaste?') + '</label><input id="pl-quien" name="contraparte" class="campo" required maxlength="60" list="pl-lista" value="' + h(p0.contraparte || '') + '" placeholder="Ej.: Juan Pérez"></div>' +
          '<div class="campo-grupo"><label class="lbl" for="pl-nombre">Para qué <span class="suave">(opcional)</span></label><input id="pl-nombre" name="nombre" class="campo" maxlength="80" value="' + h(x ? (x.nombre !== x.contraparte ? x.nombre : '') : (p0.planNombre || '')) + '" placeholder="Ej.: Arreglo de la moto"></div>'
        // Compras y préstamos que debes usan el mismo formulario; "¿Qué es?" se puede cambiar al editar.
        : '<div class="campo-grupo"><label class="lbl" for="pl-quien">¿Con quién?</label><input id="pl-quien" name="contraparte" class="campo" maxlength="60" list="pl-lista" value="' + h(x ? x.contraparte : tjPre) + '" placeholder="Ej.: Addi, Visa Bancolombia o Banco de Bogotá"></div>' +
          (x && x.rodante ? '' : '<fieldset class="campo-grupo cats-elegir"><legend class="lbl">¿Qué es?</legend><div class="chips">' +
            '<label class="chip-radio"><input type="radio" name="clase" value="compra"' + (deuda ? '' : ' checked') + '><span>Compra</span></label>' +
            '<label class="chip-radio"><input type="radio" name="clase" value="deuda"' + (deuda ? ' checked' : '') + '><span>Préstamo o avance</span></label></div>' +
            '<p class="ayuda-campo">Los dos suman igual en el cupo y el extracto de la entidad. Los préstamos además entran al plan para salir de deudas.</p></fieldset>') +
          '<div class="campo-grupo"><label class="lbl" for="pl-nombre">Descripción <span class="suave" id="pl-nombre-opc"' + (deuda ? '' : ' hidden') + '>(opcional)</span></label><input id="pl-nombre" name="nombre" class="campo" maxlength="80" value="' + h(x && !/^Préstamo de /.test(x.nombre) ? x.nombre : '') + '" placeholder="Ej.: Nevera, Tripleten o Libre inversión"></div>' +
          '<details class="intereses para-otra" id="pl-para-grupo"' + (paraOtro || (x && x.paraPersona) ? ' open' : '') + '><summary>' + (paraOtro ? '¿Para quién es?' : 'Es para otra persona <span class="suave">(opcional)</span>') + '</summary>' +
          '<div class="campo-grupo"><label class="lbl" for="pl-para">Persona</label><input id="pl-para" name="paraPersona" class="campo" maxlength="60" list="pl-personas" value="' + h(x ? x.paraPersona : '') + '" placeholder="Ej.: Carlos" aria-describedby="pl-para-ayuda"' + (paraOtro ? ' required' : '') + '>' +
          '<datalist id="pl-personas">' + personasUsadas().concat(personasQueDeben()).filter((t, i, a) => a.indexOf(t) === i).map((t) => '<option value="' + h(t) + '">').join('') + '</datalist>' +
          '<p class="ayuda-campo" id="pl-para-ayuda">Está a tu nombre pero esa persona te lo paga.</p></div>' +
          (x ? '' : '<label class="check"><input type="checkbox" name="mismo" checked><span class="caja-check" aria-hidden="true">' + icono('check', 14, 3) + '</span>Me paga lo mismo, en las mismas fechas</label>' +
            '<p class="ayuda-campo">Si te paga distinto, quítalo y al guardar anotas sus cuotas y fechas.</p>') + '</details>' +
          (paraOtro ? '<input type="hidden" name="soloPara" value="1">' : '')) +
      '<datalist id="pl-lista">' + lista.map((t) => '<option value="' + h(t) + '">').join('') + '</datalist>' +
      (prestamo || !nombresTarjetas().length ? '' : (() => {
        const tjs = nombresTarjetas();
        const de = (n) => tjs.find((t) => mismaTj(t, n)) || '';
        // Si no se había elegido, el que ya usaba: compras por el nombre de la tarjeta; préstamos si la entidad tiene cupo.
        const actual = x ? (p0.cupo != null ? p0.cupo : (x.tipo === 'compra' || tjDe(p0.contraparte) ? de(p0.contraparte) : '')) : de(tjPre);
        return '<div class="campo-grupo"><label class="lbl" for="pl-cupo">¿Descuenta de un cupo o tarjeta?</label><select id="pl-cupo" name="cupo" class="campo select"' + (x ? ' data-tocado="1"' : '') + '>' +
          '<option value="">No, de ningún cupo</option>' + tjs.map((n) => { const t = tjDe(n) || {}; return '<option value="' + h(n) + '"' + (mismaTj(n, actual) ? ' selected' : '') + '>' + h(n) + (Number(t.cupo) ? ' · cupo ' + F.dinero(t.cupo) : '') + '</option>'; }).join('') +
          '</select><p class="ayuda-campo">Lo que debas de esta compra se descuenta del cupo disponible y entra en su pago mínimo.</p></div>';
      })()) +
      '<div class="dos">' +
        '<div class="campo-grupo"><label class="lbl" for="pl-total">' + (prestamo ? '¿Cuánto prestaste?' : 'Valor total <span class="suave">(opcional)</span>') + '</label><input id="pl-total" name="total" class="campo" inputmode="numeric" autocomplete="off" data-dinero="1" value="' + h(fmt(p0.planTotal)) + '" placeholder="$ 0"></div>' +
        '<div class="campo-grupo"><label class="lbl" for="pl-cuota">Valor de cada cuota' + (conPrimas ? ' <span class="suave">(sin primas)</span>' : '') + '</label><input id="pl-cuota" name="valorCuota" class="campo destacado" required inputmode="numeric" autocomplete="off" data-dinero="1" value="' + h(fmt(valorCuota)) + '" placeholder="$ 0"' + (x && valorCuota && !(Number(p0.planTotal) && x.cuotas && Math.round(Number(p0.planTotal) / x.cuotas) === Number(valorCuota)) ? ' data-manual="1"' : '') + '></div>' +
      '</div>' +
      '<p class="ayuda-campo dif-cuotas" id="pl-dif" role="status"></p>' +
      (prestamo ?       '<div class="dos">' +
        '<div class="campo-grupo"><label class="lbl" for="pl-n">Número de cuotas</label><input id="pl-n" name="cuotas" type="number" min="1" max="120" class="campo" required value="' + h(x ? x.cuotas : '') + '" placeholder="Ej.: 12"></div>' +
        '<div class="campo-grupo"><label class="lbl" for="pl-frec">Cada cuánto</label><select id="pl-frec" name="frecuencia" class="campo select">' +
          opcionesFrecuencia(frec, p0.contraparte, p0.vinculo) + '</select></div>' +
      '</div>' +
      '<div class="campo-grupo"><label class="lbl" for="pl-fecha">' + (prestamo ? 'Fecha en que te paga la primera cuota' : 'Fecha límite de la primera cuota') + '</label><input id="pl-fecha" name="primera" type="date" class="campo" required value="' + h(primera) + '"></div>' +
      '<fieldset class="campo-grupo fechas-cuotas"><legend class="lbl">Fechas y valores de las cuotas</legend>' +
        '<p class="ayuda-campo">Se llenan solas según la primera fecha y cada cuánto. Puedes cambiar cualquier fecha o valor ("Igual" = el valor de cada cuota) y marcar las que ' + (prestamo ? 'ya te pagó' : 'ya pagaste') + '.</p>' +
        '<ol id="pl-filas" class="lista-cuotas editable">' + filasCuotas(filasIniciales, prestamo) + '</ol></fieldset>'
      : '<div class="dos">' +
        '<div class="campo-grupo"><label class="lbl" for="pl-n">Número de cuotas</label><input id="pl-n" name="cuotas" type="number" min="1" max="120" class="campo" required value="' + h(x ? x.cuotas : '') + '" placeholder="Ej.: 12"></div>' +
        '<div class="campo-grupo"><label class="lbl" for="pl-pagadas">Cuotas ya pagadas</label><input id="pl-pagadas" name="pagadas" type="number" min="0" max="120" class="campo" value="' + (x ? x.pagadas : 0) + '"' + (x && !conPrimas ? ' readonly aria-describedby="pl-pagadas-ayuda"' : '') + '>' + (x ? '<p class="ayuda-campo" id="pl-pagadas-ayuda">' + (conPrimas ? 'Si falta una pagada al comienzo, súbelo: se agrega antes de la primera' : 'Se marcan en la lista de cuotas') + '</p>' : '') + '</div>' +
      '</div>' +
      '<div class="dos">' +
        '<div class="campo-grupo"><label class="lbl" for="pl-fecha">Fecha límite de la próxima cuota</label><input id="pl-fecha" name="primera" type="date" class="campo" required value="' + h(proximaPend) + '"></div>' +
        '<div class="campo-grupo"><label class="lbl" for="pl-frec">Cada cuánto</label><select id="pl-frec" name="frecuencia" class="campo select">' +
          [['mensual', 'Cada mes'], ['quincenas', 'Cada quincena (15 y fin de mes)']].map(([v, t]) => '<option value="' + v + '"' + (v === (frec === 'quincenas' ? 'quincenas' : 'mensual') ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></div>' +
      '</div>' +
      (x && x.rodante ? '' : '<details class="intereses" id="pl-primas"' + (conPrimas ? ' open' : '') + '><summary>Primas <span class="suave">(opcional, junio y diciembre)</span></summary>' +
        '<p class="ayuda-campo">Un valor fijo que te descuentan en las primas, aparte de la cuota normal. Cuentan dentro del número de cuotas.</p>' +
        '<div class="dos">' +
          '<div class="campo-grupo"><label class="lbl" for="pl-prima">Valor de cada prima</label><input id="pl-prima" name="valorPrima" class="campo" inputmode="numeric" autocomplete="off" data-dinero="1" value="' + h(fmt(valorPrima)) + '" placeholder="$ 0"></div>' +
          '<div class="campo-grupo"><label class="lbl" for="pl-nprimas">Primas que faltan</label><input id="pl-nprimas" name="primasFaltan" type="number" min="0" max="40" class="campo" data-pagadas="' + l.filter((c) => c.prima && c.pagado).length + '" value="' + (conPrimas ? pendPrimas.length : '') + '" placeholder="0"></div>' +
        '</div>' +
        '<div class="campo-grupo"><label class="lbl" for="pl-fprima">Fecha de la próxima prima</label><input id="pl-fprima" name="proximaPrima" type="date" class="campo" value="' + h(proxPrima(pendPrimas.length ? pendPrimas[0].fecha : F.hoyIso())) + '">' +
          '<p class="ayuda-campo">Las siguientes van cada 6 meses (15 de junio y 15 de diciembre).</p></div></details>') +
      '') +
      (prestamo ? '' : '<details class="intereses"' + (p0.tasaEA ? ' open' : '') + '><summary>Intereses <span class="suave">(opcional)</span></summary>' +
        '<p class="ayuda-campo">Con el saldo y la tasa, la app calcula cuántas cuotas te faltan o el valor de la cuota, y separa capital, interés y fianza.</p>' +
        '<div class="dos">' +
          '<div class="campo-grupo"><label class="lbl" for="pl-saldo">Capital pendiente</label><input id="pl-saldo" name="saldo" class="campo" inputmode="numeric" autocomplete="off" data-dinero="1" data-int="1" value="' + h(fmt(fin ? fin.capitalPendiente : p0.saldoInt)) + '" placeholder="$ 0"></div>' +
          '<div class="campo-grupo"><label class="lbl" for="pl-tasa">Tasa E.A. (%)</label><input id="pl-tasa" name="tasa" class="campo" inputmode="decimal" autocomplete="off" data-int="1" value="' + h(p0.tasaEA ? String(p0.tasaEA).replace('.', ',') : '') + '" placeholder="Ej.: 28,49"></div>' +
        '</div>' +
        '<div class="campo-grupo"><label class="lbl" for="pl-fianza">Fianza o seguro de cada mes <span class="suave">(opcional)</span></label><input id="pl-fianza" name="fianza" class="campo" inputmode="numeric" autocomplete="off" data-dinero="1" data-int="1" value="' + h(fmt(p0.fianza)) + '" placeholder="$ 0"></div>' +
        '<p class="lbl">Lo que ya pagaste <span class="suave">(opcional, como sale en la app de la entidad)</span></p>' +
        '<div class="tres">' +
          '<div class="campo-grupo"><label class="lbl suave" for="pl-cpag">Capital</label><input id="pl-cpag" name="capPag" class="campo" inputmode="numeric" autocomplete="off" data-dinero="1" value="' + h(fmt(fin ? fin.capitalPagado : 0)) + '" placeholder="$ 0"></div>' +
          '<div class="campo-grupo"><label class="lbl suave" for="pl-ipag">Intereses</label><input id="pl-ipag" name="intPag" class="campo" inputmode="numeric" autocomplete="off" data-dinero="1" value="' + h(fmt(fin ? fin.interesesPagados : 0)) + '" placeholder="$ 0"></div>' +
          '<div class="campo-grupo"><label class="lbl suave" for="pl-fpag">Fianza</label><input id="pl-fpag" name="fiaPag" class="campo" inputmode="numeric" autocomplete="off" data-dinero="1" value="' + h(fmt(fin ? fin.fianzaPagada : 0)) + '" placeholder="$ 0"></div>' +
        '</div>' +
        '<fieldset class="campo-grupo cats-elegir"><legend class="lbl">Calcular</legend><div class="chips">' +
          '<label class="chip-radio"><input type="radio" name="calcular" value="cuotas" data-int="1"' + (p0.calcular !== 'valor' ? ' checked' : '') + '><span>Cuántas cuotas faltan</span></label>' +
          '<label class="chip-radio"><input type="radio" name="calcular" value="valor" data-int="1"' + (p0.calcular === 'valor' ? ' checked' : '') + '><span>Valor de la cuota</span></label></div></fieldset>' +
        '<p class="calculo" id="pl-int-res" role="status">Escribe el saldo y la tasa para calcular.</p></details>') +
      (prestamo ? '' : '<fieldset class="campo-grupo cats-elegir"><legend class="lbl">Categoría</legend><div class="chips">' +
        opcionesCat.map((c) => '<label class="chip-radio"><input type="radio" name="categoria" value="' + h(c) + '"' + (c === catActual ? ' checked' : '') + '><span>' + h(c) + '</span></label>').join('') + '</div></fieldset>') +
      '<fieldset class="recordarme"><legend>Recordarme</legend>' + chk('3', '3 días antes') + chk('1', '1 día antes') + chk('0', 'El mismo día, 8:00 a. m.') + '</fieldset>' +
      '<p class="error-form" role="alert"></p>' +
      '<div class="pie-form"><button type="submit" class="btn grande">Guardar</button></div>' +
      '<input type="hidden" name="id" value="' + h(id || '') + '"><input type="hidden" name="tipo" value="' + tipo + '"><input type="hidden" name="vinculo" value="' + h(p0.vinculo || '') + '">' +
      '</form></div>';
  }
  // Intereses (opcional) en préstamos que debes y compras a cuotas: cuota fija de capital + interés
  // (sistema francés) con la tasa efectiva anual, más una fianza fija cada mes.
  // Con "cuota" calcula cuántas cuotas faltan; con "n" calcula el valor de la cuota.
  function amortizar(saldo, ea, fianza, op) {
    const r = Math.pow(1 + ea / 100, 1 / 12) - 1;
    let A;
    if (op.cuota) {
      A = op.cuota - fianza;
      if (A <= saldo * r) return { error: 'Con esa cuota no alcanza ni para los intereses del mes (' + F.dinero(saldo * r + fianza) + ').' };
    } else {
      A = r ? saldo * r / (1 - Math.pow(1 + r, -op.n)) : saldo / op.n;
    }
    const filas = [];
    let P = saldo;
    for (let k = 0; P > 0.5 && k < 600; k++) {
      const interes = P * r;
      const capital = Math.min(A - interes, P);
      P -= capital;
      filas.push({ capital: Math.round(capital), interes: Math.round(interes), fianza: Math.round(fianza) });
    }
    if (filas.length > 120) return { error: 'Con esa cuota serían ' + filas.length + ' cuotas; la app maneja hasta 120.' };
    return {
      filas, tasaMes: r, cuota: Math.round(A + fianza),
      interesTotal: filas.reduce((s2, x) => s2 + x.interes, 0), fianzaTotal: filas.reduce((s2, x) => s2 + x.fianza, 0),
    };
  }
  function leerIntereses(f) {
    const v = (k) => (f.elements[k] ? f.elements[k].value : '');
    const saldo = F.leerMonto(v('saldo'));
    const ea = Number(String(v('tasa')).replace(',', '.')) || 0;
    if (!saldo || !ea) return null;
    const pagadas = f.elements.pagadas ? Math.floor(Number(f.elements.pagadas.value) || 0) : 0;
    const modo = (f.querySelector('input[name=calcular]:checked') || {}).value || 'cuotas';
    const fianza = F.leerMonto(v('fianza'));
    const res = modo === 'cuotas'
      ? amortizar(saldo, ea, fianza, { cuota: F.leerMonto(v('valorCuota')) || 1 })
      : amortizar(saldo, ea, fianza, { n: Math.max(1, Math.floor(Number(v('cuotas')) || 0) - pagadas) });
    return Object.assign({ saldo, ea, fianza, modo, pagadas }, res);
  }
  // Vista previa del cálculo mientras se llena el formulario.
  function mostrarCalculoIntereses() {
    const f = document.getElementById('form-plan');
    const out = document.getElementById('pl-int-res');
    if (!f || !out) return;
    const c = leerIntereses(f);
    if (!c) { out.textContent = 'Escribe el saldo y la tasa para calcular.'; return; }
    if (c.modo === 'cuotas' && !F.leerMonto(f.elements.valorCuota.value)) { out.textContent = 'Escribe el valor de la cuota (lo que pagas cada mes, con la fianza).'; return; }
    if (c.modo === 'valor' && !(Number(f.elements.cuotas.value) > c.pagadas)) { out.textContent = 'Escribe el número de cuotas.'; return; }
    if (c.error) { out.textContent = c.error; return; }
    const n = c.filas.length;
    // Llena el campo que se calculó para que se vea en el formulario.
    if (c.modo === 'cuotas') f.elements.cuotas.value = n + c.pagadas;
    else f.elements.valorCuota.value = c.cuota.toLocaleString('es-CO').replace(/,/g, '.');
    out.innerHTML = (c.modo === 'cuotas'
      ? 'Te faltan <strong>' + n + (n === 1 ? ' cuota' : ' cuotas') + '</strong>' + (c.pagadas ? ' (' + (n + c.pagadas) + ' en total con las ' + c.pagadas + ' ya pagadas)' : '')
      : 'Cada cuota queda en <strong>' + F.dinero(c.cuota) + '</strong>') +
      '. Interés ' + (c.tasaMes * 100).toFixed(2).replace('.', ',') + ' % al mes. Pagarás ' + F.dinero(c.interesTotal) + ' de intereses' + (c.fianzaTotal ? ' y ' + F.dinero(c.fianzaTotal) + ' de fianza' : '') + '.';
  }

  // El valor de la cuota sale solo del valor total ÷ número de cuotas, hasta que lo cambies a mano.
  // Si lo cambias, se respeta y se muestra la diferencia con el valor total (intereses o costos).
  function cuotaAutomatica() {
    const f = document.getElementById('form-plan');
    const c = document.getElementById('pl-cuota');
    if (!f || !c || c.dataset.manual) return;
    const total = F.leerMonto(f.elements.total.value), n = Math.floor(Number(f.elements.cuotas.value) || 0);
    c.value = total && n > 0 ? Math.round(total / n).toLocaleString('es-CO').replace(/,/g, '.') : '';
  }
  function mostrarDiferenciaCuotas() {
    const f = document.getElementById('form-plan');
    const out = document.getElementById('pl-dif');
    if (!f || !out) return;
    const total = F.leerMonto(f.elements.total.value), n = Math.floor(Number(f.elements.cuotas.value) || 0);
    const valor = F.leerMonto(f.elements.valorCuota.value);
    if (!total || !n || !valor) { out.textContent = ''; return; }
    // En lo que te repone una persona cada cuota puede tener su propio valor.
    let suma = 0;
    for (let i = 0; i < n; i++) suma += (f.elements['m' + i] && F.leerMonto(f.elements['m' + i].value)) || valor;
    // Con primas, esas cuotas valen la prima (las ya pagadas también cuentan).
    const prima = f.elements.valorPrima ? F.leerMonto(f.elements.valorPrima.value) : 0;
    const nPrimas = prima ? Math.min(n, (Math.floor(Number(f.elements.primasFaltan.value)) || 0) + (Number(f.elements.primasFaltan.dataset.pagadas) || 0)) : 0;
    if (nPrimas) suma += nPrimas * (prima - valor);
    const dif = suma - total;
    out.innerHTML = n + (n === 1 ? ' cuota' : ' cuotas') + ' suman <strong>' + F.dinero(suma) + '</strong>' +
      (Math.abs(dif) < n ? ' · cuadra con el valor total.'
        : dif > 0 ? ' · <span class="t-pronto">' + F.dinero(dif) + ' más que el valor total</span> (intereses o costos).'
          : ' · <span class="t-urgente">faltan ' + F.dinero(-dif) + '</span> para el valor total.');
  }
  // Las frecuencias de lo que te paga una persona; si ya se sabe cuándo le pagan, también "en sus días de pago".
  function opcionesFrecuencia(frec, persona, vinculo) {
    const dias = diasPagoDe(persona);
    const l = (vinculo && cuotasDe(vinculo).length ? [['entidad', 'Las mismas fechas que pagas a la entidad']] : [])
      .concat(dias ? [['persona', 'Cuando le pagan (' + textoDiasPago(dias) + ')']] : [], FRECUENCIAS);
    const elegida = l.some(([v]) => v === frec) ? frec : 'mensual';
    return l.map(([v, t]) => '<option value="' + v + '"' + (v === elegida ? ' selected' : '') + '>' + h(t) + '</option>').join('');
  }
  const FRECUENCIAS = [['mensual', 'Cada mes'], ['quincenas', 'Cada quincena (15 y fin de mes)'], ['quincenal', 'Cada 15 días'], ['semanal', 'Cada semana'], ['libre', 'Fechas a mi gusto']];
  // Fecha de la cuota número i (desde 0) según la frecuencia.
  // Quincenas de nómina: el 15 y el último día del mes.
  function quincenaMas(iso, pasos) {
    let d = F.aFecha(iso);
    for (let k = 0; k < Math.abs(pasos); k++) {
      if (pasos > 0) d = d.getDate() < 15 ? new Date(d.getFullYear(), d.getMonth(), 15) : d.getDate() < new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() ? new Date(d.getFullYear(), d.getMonth() + 1, 0) : new Date(d.getFullYear(), d.getMonth() + 1, 15);
      else d = d.getDate() > 15 ? new Date(d.getFullYear(), d.getMonth(), 15) : new Date(d.getFullYear(), d.getMonth(), 0);
    }
    return F.iso(d);
  }
  // La prima que toca en una fecha o después: 15 de junio o 15 de diciembre.
  function proxPrima(iso) {
    const d = F.aFecha(iso || F.hoyIso());
    let a = d.getFullYear(), m = d.getMonth() + 1;
    if (m === 6 || m === 12) { if (d.getDate() > 15) m++; } else m++;
    for (;;) {
      if (m > 12) { m = 1; a++; }
      if (m === 6 || m === 12) return a + '-' + String(m).padStart(2, '0') + '-15';
      m++;
    }
  }
  // Fechas de las cuotas que faltan de un crédito con primas: las normales siguen su frecuencia desde
  // la próxima cuota y las primas van cada 6 meses desde la próxima prima. Devuelve la lista por fecha.
  function cuotasConPrimas(o) {
    const out = [];
    for (let j = 0; j < o.normales; j++) out.push({ fecha: o.frec === 'quincenas' ? quincenaMas(o.primera, j) : F.sumarMeses(o.primera, j, F.aFecha(o.primera).getDate()), monto: o.valor, prima: false });
    for (let k = 0; k < o.primas; k++) out.push({ fecha: F.sumarMeses(o.proximaPrima, 6 * k, F.aFecha(o.proximaPrima).getDate()), monto: o.valorPrima, prima: true });
    return out.sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.prima ? -1 : 1));
  }
  function fechaCuota(primera, i, frec, dias) {
    if (frec === 'persona' && dias) return diaPagoMas(primera, i, dias);
    if (frec === 'quincenas') return quincenaMas(primera, i);
    if (frec === 'quincenal') return F.sumarDias(primera, 15 * i);
    if (frec === 'semanal') return F.sumarDias(primera, 7 * i);
    return F.sumarMeses(primera, i, F.aFecha(primera).getDate());
  }
  function filasCuotas(filas, prestamo) {
    return filas.map((r, i) => '<li class="' + (r.fija ? 'hecha' : '') + '"><span class="num-cuota">' + (i + 1) + '</span>' +
      '<label class="oculto" for="pl-f' + i + '">Fecha de la cuota ' + (i + 1) + '</label>' +
      '<input id="pl-f' + i + '" name="f' + i + '" type="date" class="campo" required value="' + h(r.fecha) + '"' + (r.fija ? ' readonly' : '') + '>' +
      '<label class="oculto" for="pl-m' + i + '">Valor de la cuota ' + (i + 1) + '</label>' +
      '<input id="pl-m' + i + '" name="m' + i + '" class="campo monto-cuota" inputmode="numeric" autocomplete="off" value="' + h(r.monto ? Number(r.monto).toLocaleString('es-CO').replace(/,/g, '.') : '') + '" placeholder="Igual"' + (r.fija ? ' readonly' : '') + '>' +
      '<label class="check chico"><input type="checkbox" name="pg' + i + '"' + (r.pagada ? ' checked' : '') + (r.fija ? ' disabled' : '') + '><span class="caja-check" aria-hidden="true">' + icono('check', 14, 3) + '</span><span class="txt-check">' + (prestamo ? 'Recibida' : 'Pagada') + '</span></label></li>').join('');
  }
  // Vuelve a armar la lista de fechas cuando cambian el número de cuotas, la primera fecha o la frecuencia.
  // Conserva las cuotas ya pagadas y, con "Fechas a mi gusto", las fechas que ya escribiste.
  function rehacerFilasCuotas(cambio) {
    const f = document.getElementById('form-plan');
    const ol = document.getElementById('pl-filas');
    if (!f || !ol) return;
    const n = Math.min(120, Math.max(0, Math.floor(Number(f.elements.cuotas.value) || 0)));
    const primera = f.elements.primera.value;
    const frec = f.elements.frecuencia.value;
    const actuales = Array.from(ol.children).map((li) => ({
      fecha: li.querySelector('input[type=date]').value,
      pagada: li.querySelector('input[type=checkbox]').checked,
      fija: li.classList.contains('hecha'),
      monto: F.leerMonto(li.querySelector('.monto-cuota').value),
    }));
    const filas = [];
    for (let i = 0; i < n; i++) {
      const a = actuales[i];
      if (a && (a.fija || (frec === 'libre' && a.fecha && cambio !== 'primera'))) { filas.push(a); continue; }
      const dias = diasPagoDe(f.elements.contraparte.value);
      const ent = frec === 'entidad' ? (cuotasDe(f.elements.vinculo.value).find((q) => q.cuota === i + 1) || {}).fecha : '';
      if (ent) { filas.push({ fecha: ent, pagada: a ? a.pagada : false, fija: false, monto: a ? a.monto : 0 }); continue; }
      const base = frec === 'libre' ? (filas[i - 1] ? F.sumarMeses(filas[i - 1].fecha, 1) : primera) : (primera ? fechaCuota(primera, i, frec, dias) : '');
      filas.push({ fecha: i === 0 && primera && !(frec === 'persona' && dias) ? primera : base, pagada: a ? a.pagada : false, fija: false, monto: a ? a.monto : 0 });
    }
    ol.innerHTML = filasCuotas(filas, f.elements.tipo.value === 'prestamo');
  }

  // Lo que la persona te repone de un crédito a tu nombre, con las mismas cuotas y fechas que pagas a la entidad.
  function crearEspejo(deudaId, espejo, filas) {
    const l = cuotasDe(deudaId);
    const p0 = l[0];
    if (!p0 || !p0.paraPersona) return '';
    espejo = espejo || S.nuevoId();
    filas = filas || l.map((c) => ({ i: c.cuota, fecha: c.fecha, dia: c.dia, monto: Number(c.monto) || 0, pagado: !!c.pagado }));
    const n = filas.length;
    const nombre = p0.planNombre || '';
    const desc = (nombre && !/^Préstamo de /.test(nombre) ? nombre : 'Préstamo') + ' (' + p0.contraparte + ')';
    filas.forEach((c) => S.upsert('pago', {
      id: espejo + '-' + c.i, plan: espejo, planNombre: desc, contraparte: p0.paraPersona, cuota: c.i, cuotas: n, planTotal: Number(p0.planTotal) || 0,
      planFrecuencia: 'entidad', tipo: 'cobro', categoria: 'Préstamos', avisos: p0.avisos == null ? '3,1,0' : p0.avisos, recurrente: false, vinculo: deudaId,
      concepto: 'Cobro a ' + p0.paraPersona + ' · cuota ' + c.i + ' de ' + n, fecha: c.fecha, dia: c.dia || F.aFecha(c.fecha).getDate(), monto: c.monto,
      pagado: c.pagado, pagadoEl: c.pagado ? c.fecha : '',
    }));
    // Si la deuda ya existía, se enlaza con lo que la persona repone (no se cambia nada más).
    l.filter((c) => c.vinculo !== espejo).forEach((c) => S.upsert('pago', Object.assign({}, c, { vinculo: espejo })));
    return espejo;
  }
  // Guarda la compra o el préstamo: crea las cuotas que faltan y actualiza las pendientes.
  function guardarPlan(f, fd, err) {
    const tipo = fd.get('tipo') === 'prestamo' ? 'prestamo' : (fd.get('clase') || fd.get('tipo'));
    const prestamo = tipo === 'prestamo';
    const deuda = tipo === 'deuda';
    const contraparte = String(fd.get('contraparte') || '').trim();
    const nombre = String(fd.get('nombre') || '').trim() || (prestamo ? contraparte : deuda ? 'Préstamo de ' + contraparte : '');
    let valor = F.leerMonto(fd.get('valorCuota'));
    let n = Math.floor(Number(fd.get('cuotas')));
    // Intereses: recalcula el número de cuotas o el valor de la cuota, y el desglose de las que faltan.
    const existentes0 = cuotasDe(fd.get('id') || '');
    if (!prestamo && existentes0.length && f.elements.pagadas) f.elements.pagadas.value = existentes0.filter((c) => c.pagado).length;
    const calc = prestamo ? null : leerIntereses(f);
    if (calc) {
      if (calc.modo === 'cuotas' && !valor) { err.textContent = 'Escribe el valor de la cuota para calcular cuántas faltan.'; f.valorCuota.focus(); return false; }
      if (calc.modo === 'valor' && !(n > calc.pagadas)) { err.textContent = 'Escribe el número de cuotas para calcular su valor.'; f.cuotas.focus(); return false; }
      if (calc.error) { err.textContent = calc.error; return false; }
      n = calc.pagadas + calc.filas.length;
      valor = calc.cuota;
    }
    const primera = fd.get('primera');
    if (prestamo && !contraparte) { err.textContent = 'Escribe a quién le prestaste.'; f.contraparte.focus(); return false; }
    if (deuda && !contraparte) { err.textContent = 'Escribe con quién es el préstamo (la entidad o la persona).'; f.contraparte.focus(); return false; }
    if (!prestamo && !nombre) { err.textContent = 'Escribe qué compraste en la descripción.'; f.nombre.focus(); return false; }
    if (!valor) { err.textContent = 'Escribe el valor de cada cuota.'; f.valorCuota.focus(); return false; }
    if (!(n >= 1 && n <= 120)) { err.textContent = 'El número de cuotas debe estar entre 1 y 120.'; f.cuotas.focus(); return false; }
    if (!primera) { err.textContent = 'Elige la fecha de la primera cuota.'; f.primera.focus(); return false; }
    const id = fd.get('id') || S.nuevoId();
    const existentes = cuotasDe(id);
    const fechas = [];
    // Solo en los préstamos que hiciste se eligen las fechas; compras y préstamos que debes van cada mes.
    const pagadasYa = existentes.length ? existentes.filter((c) => c.pagado).length : Math.max(0, Math.min(n, Math.floor(Number(fd.get('pagadas')) || 0)));
    // En compras y préstamos que debes, la fecha que se escribe es la de la próxima cuota por pagar.
    const frecForm = fd.get('frecuencia') || 'mensual';
    for (let i = 0; i < n; i++) fechas.push((prestamo && fd.get('f' + i)) || (prestamo ? fechaCuota(primera, i, frecForm, diasPagoDe(contraparte)) : frecForm === 'quincenas' ? quincenaMas(primera, i - pagadasYa) : F.sumarMeses(primera, i - pagadasYa, F.aFecha(primera).getDate())));
    const desorden = fechas.findIndex((x, i) => i > 0 && x < fechas[i - 1]);
    if (desorden > 0) { err.textContent = 'La cuota ' + (desorden + 1) + ' tiene una fecha antes que la cuota ' + desorden + '.'; return false; }
    if (existentes.length && n < Math.max(0, ...existentes.filter((c) => c.pagado).map((c) => c.cuota))) {
      err.textContent = 'Ya hay cuotas pagadas por encima de ' + n + '.'; f.cuotas.focus(); return false;
    }
    const comun = {
      planFrecuencia: fd.get('frecuencia') || 'mensual',
      plan: id, planNombre: nombre, contraparte, cuotas: n, planTotal: F.leerMonto(fd.get('total')) || 0,
      avisos: fd.getAll('aviso').join(','), recurrente: false,
      categoria: prestamo ? 'Préstamos' : String(fd.get('categoria') || 'Otros'),
      tasaEA: calc ? calc.ea : 0, saldoInt: calc ? calc.saldo : 0, fianza: calc ? calc.fianza : 0, calcular: calc ? calc.modo : '',
      // Lo pagado antes, según la entidad. Las cuotas que ya estaban pagadas pierden su desglose para no contarlas dos veces.
      capPag0: calc ? F.leerMonto(fd.get('capPag')) : 0, intPag0: calc ? F.leerMonto(fd.get('intPag')) : 0, fiaPag0: calc ? F.leerMonto(fd.get('fiaPag')) : 0,
      intDesde: calc ? F.hoyIso() : '',
    };
    if (prestamo) comun.tipo = 'cobro';
    // Al pasar de préstamo a compra (o al revés) se cambia en todas las cuotas.
    if (!prestamo) { comun.planTipo = deuda ? 'deuda' : ''; comun.paraPersona = String(fd.get('paraPersona') || '').trim(); }
    if (!prestamo && f.elements.cupo) comun.cupo = String(fd.get('cupo') || '');
    if (fd.get('soloPara') && !comun.paraPersona) { err.textContent = 'Escribe para quién es.'; f.paraPersona.focus(); return false; }
    const vinculo = fd.get('vinculo') || '';
    if (vinculo) comun.vinculo = vinculo;
    // "Me repone lo mismo": lo que la persona te paga se anota solo, con las mismas cuotas y fechas.
    const espejo = !prestamo && comun.paraPersona && !existentes.length && !vinculo && fd.get('mismo') ? S.nuevoId() : '';
    if (espejo) comun.vinculo = espejo;
    // Con primas: las cuotas que faltan se rehacen con su valor y sus fechas (normales y primas por separado);
    // las ya pagadas no se tocan.
    const valorPrima = prestamo ? 0 : F.leerMonto(fd.get('valorPrima'));
    const primasFaltan = prestamo ? 0 : Math.max(0, Math.floor(Number(fd.get('primasFaltan')) || 0));
    if (!prestamo && (primasFaltan || existentes.some((c) => c.prima))) {
      if (primasFaltan && !valorPrima) { err.textContent = 'Escribe el valor de cada prima.'; f.valorPrima.focus(); return false; }
      if (primasFaltan && !fd.get('proximaPrima')) { err.textContent = 'Elige la fecha de la próxima prima.'; f.proximaPrima.focus(); return false; }
      if (calc) { err.textContent = 'Con primas, deja vacía la parte de intereses.'; return false; }
      const pagadasPrev = existentes.filter((c) => c.pagado && c.cuota <= n);
      // Una cuota ya pagada por el valor exacto de la prima es la prima (p. ej. la de diciembre marcada a mano).
      if (valorPrima && valorPrima !== valor) pagadasPrev.forEach((c) => { if (!c.prima && Number(c.monto) === valorPrima) c.prima = true; });
      // Cuántas van pagadas: lo que diga el formulario. Si sube, las que faltaban se ponen antes de la
      // primera cuota normal pagada (o de la próxima cuota), hacia atrás.
      const pedidas = Math.max(pagadasPrev.length, Math.min(n, Math.floor(Number(fd.get('pagadas')) || 0)));
      const faltan = n - pedidas;
      if (primasFaltan > faltan) { err.textContent = 'Hay más primas (' + primasFaltan + ') que cuotas por pagar (' + faltan + ').'; f.primasFaltan.focus(); return false; }
      const desde = pagadasPrev.filter((c) => !c.prima).map((c) => c.fecha).sort()[0] || primera;
      const extras = [];
      for (let k = 1; k <= pedidas - pagadasPrev.length; k++) {
        extras.push({ fecha: frecForm === 'quincenas' ? quincenaMas(desde, -k) : F.sumarMeses(desde, -k, F.aFecha(desde).getDate()), monto: valor, prima: false, pagado: true });
      }
      const lista = cuotasConPrimas({ normales: faltan - primasFaltan, primas: primasFaltan, primera, frec: frecForm, valor, valorPrima, proximaPrima: fd.get('proximaPrima') || primera });
      // Todas las cuotas por fecha, numeradas de nuevo (las pagadas conservan su valor y su fecha).
      const todas = pagadasPrev.map((c) => ({ doc: c, fecha: c.fecha, prima: !!c.prima, pagado: true })).concat(extras, lista.map((q) => Object.assign(q, { pagado: false })))
        .sort((a, b) => a.fecha.localeCompare(b.fecha) || (b.pagado - a.pagado) || (b.prima - a.prima));
      // La nota del crédito pegado dice cuántas primas y de cuánto: se pone al día con lo que se guardó.
      const nPrimasTot = todas.filter((q) => q.prima).length;
      const notaPrimas = nPrimasTot ? nPrimasTot + (nPrimasTot === 1 ? ' prima de ' : ' primas de ') + F.dinero(valorPrima || Number((existentes.find((c) => c.prima) || {}).monto) || 0) : '';
      if (existentes[0] && existentes[0].planNota) comun.planNota = existentes[0].planNota.replace(/(\s·\s)?\d+ primas? de [^·]+/, '').trim() + (notaPrimas ? ' · ' + notaPrimas : '');
      const conceptoDe = (i, prima) => (prima ? 'Prima de ' + contraparte + ' (' + nombre + ')' : deuda && !/^Préstamo de /.test(nombre) ? 'Préstamo de ' + contraparte + ' (' + nombre + ')' : nombre) + ' · cuota ' + i + ' de ' + n;
      const escritos = new Set();
      todas.forEach((q, k) => {
        const i = k + 1;
        const base = q.doc || existentes.find((c) => c.cuota === i && !c.pagado) || {};
        const doc = Object.assign({}, base, comun, { id: id + '-' + i, cuota: i, concepto: conceptoDe(i, q.prima), prima: !!q.prima },
          q.doc ? {} : { fecha: q.fecha, dia: F.aFecha(q.fecha).getDate(), monto: q.monto, capital: 0, interes: 0, fianzaCuota: 0, pagado: q.pagado, pagadoEl: q.pagado ? q.fecha : '' });
        escritos.add(doc.id);
        S.upsert('pago', doc);
      });
      existentes.filter((c) => !escritos.has(c.id)).forEach((c) => S.eliminar('pago', c.id));
      if (espejo) {
        crearEspejo(id, espejo);
        irA('#/persona/' + encodeURIComponent(comun.paraPersona));
        toast('Guardado. ' + comun.paraPersona + ' te repone ' + n + ' cuotas en las mismas fechas');
      } else if (comun.paraPersona && !existentes.length && !vinculo) {
        irA('#/plan/nuevo/prestamo/' + encodeURIComponent(id));
        toast('Préstamo guardado. Ahora anota lo que te repone ' + comun.paraPersona);
      } else {
        volverTras('#/plan/' + encodeURIComponent(id));
        toast(existentes.length ? 'Guardado' : (deuda ? 'Préstamo guardado' : 'Compra guardada') + ': ' + n + ' cuotas');
      }
      return true;
    }
    const creadas = [];
    // En los préstamos que hiciste cada cuota puede tener su propio valor (vacío = el valor de cada cuota).
    const montoDe = (i) => (prestamo && F.leerMonto(fd.get('m' + (i - 1)))) || valor;
    for (let i = 1; i <= n; i++) {
      const previa = existentes.find((c) => c.cuota === i);
      const fecha = fechas[i - 1];
      const dia = F.aFecha(fecha).getDate();
      const concepto = (prestamo ? 'Cobro a ' + contraparte : deuda && !/^Préstamo de /.test(nombre) ? 'Préstamo de ' + contraparte + ' (' + nombre + ')' : nombre) + ' · cuota ' + i + ' de ' + n;
      if (previa && previa.pagado) { S.upsert('pago', Object.assign({}, previa, comun, { concepto }, calc ? { capital: 0, interes: 0, fianzaCuota: 0 } : {})); continue; }
      const yaPagada = prestamo ? !!fd.get('pg' + (i - 1)) : (!previa && i <= pagadasYa);
      const fila = calc && !yaPagada ? calc.filas[i - 1 - calc.pagadas] : null;
      S.upsert('pago', Object.assign({}, previa || {}, comun, {
        id: previa ? previa.id : id + '-' + i, cuota: i, concepto, fecha, dia,
        monto: fila ? fila.capital + fila.interes + fila.fianza : montoDe(i),
        capital: fila ? fila.capital : 0, interes: fila ? fila.interes : 0, fianzaCuota: fila ? fila.fianza : 0,
        pagado: yaPagada, pagadoEl: yaPagada ? fecha : '',
      }));
      creadas.push({ i, fecha, dia, monto: fila ? fila.capital + fila.interes + fila.fianza : montoDe(i), pagado: yaPagada });
    }
    if (espejo) {
      crearEspejo(id, espejo, creadas);
      irA('#/persona/' + encodeURIComponent(comun.paraPersona));
      toast('Guardado. ' + comun.paraPersona + ' te repone ' + n + ' cuotas en las mismas fechas');
      return true;
    }
    existentes.filter((c) => c.cuota > n).forEach((c) => S.eliminar('pago', c.id));
    // Enlaza el préstamo del banco con lo que la persona repone.
    if (prestamo && vinculo) cuotasDe(vinculo).filter((c) => c.vinculo !== id).forEach((c) => S.upsert('pago', Object.assign({}, c, { vinculo: id })));
    if (!prestamo && comun.paraPersona && !existentes.length && !vinculo) {
      irA('#/plan/nuevo/prestamo/' + encodeURIComponent(id));
      toast('Préstamo guardado. Ahora anota lo que te repone ' + comun.paraPersona);
      return true;
    }
    volverTras('#/plan/' + encodeURIComponent(id));
    toast(existentes.length ? 'Guardado' : (prestamo || deuda ? 'Préstamo guardado' : 'Compra guardada') + ': ' + n + ' cuotas');
    return true;
  }

  // ---------- vista: Calendario ----------
  function eventosPorDia() {
    const mapa = {};
    const add = (f, ev) => { if (f) (mapa[f] = mapa[f] || []).push(ev); };
    tareas().forEach((t) => add(t.entrega, { tipo: 'tarea', t: t.titulo, u: F.urgencia(t.entrega, t.estado === 'hecha'), id: t.id }));
    pagos().forEach((p) => add(p.fecha, { tipo: 'pago', t: p.concepto, monto: p.monto, u: F.urgencia(p.fecha, p.pagado), id: p.id, plan: p.plan }));
    cobros().forEach((p) => add(p.fecha, { tipo: 'cobro', t: 'Te paga ' + p.contraparte, monto: p.monto, u: p.pagado ? 'ok' : 'tiempo', id: p.id, plan: p.plan }));
    return mapa;
  }
  function esDiaQuincena(f) { return Q.esQuincena(f, diasQ());
  }

  function vistaCalendario() {
    const hoyD = new Date();
    const hoy = F.hoyIso();
    if (!ui.calMes) ui.calMes = { a: hoyD.getFullYear(), m: hoyD.getMonth() };
    if (!ui.calDia) ui.calDia = hoy;
    const { a, m } = ui.calMes;
    const mapa = eventosPorDia();
    const primero = new Date(a, m, 1);
    const desplaz = (primero.getDay() + 6) % 7; // lunes primero
    const inicio = new Date(a, m, 1 - desplaz);
    const grande = escritorio.matches;
    const celdas = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + i);
      const f = F.iso(d);
      const evs = mapa[f] || [];
      const fuera = d.getMonth() !== m;
      const clases = ['dia', fuera ? 'fuera' : '', f === hoy ? 'hoy' : '', f === ui.calDia ? 'sel' : ''].filter(Boolean).join(' ');
      const contenido = grande
        ? evs.slice(0, 3).map((e) => '<span class="ev u-' + e.u + '">' + h(e.t) + '</span>').join('') + (evs.length > 3 ? '<span class="mas-ev">+' + (evs.length - 3) + ' más</span>' : '')
        : '<span class="puntos">' + evs.slice(0, 3).map((e) => '<span class="punto u-' + e.u + '"></span>').join('') + '</span>';
      const etiqueta = d.getDate() + ' de ' + F.MESES[d.getMonth()] + (evs.length ? ', ' + evs.length + (evs.length === 1 ? ' elemento' : ' elementos') : '');
      celdas.push('<button type="button" class="' + clases + '" data-accion="dia" data-valor="' + f + '" aria-label="' + h(etiqueta) + '"' + (f === ui.calDia ? ' aria-pressed="true"' : '') + '>' +
        '<span class="num">' + d.getDate() + (esDiaQuincena(f) ? '<span class="marca-q" title="Quincena">$</span>' : '') + '</span>' + contenido + '</button>');
    }
    const dows = (grande ? ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] : ['L', 'M', 'M', 'J', 'V', 'S', 'D']).map((x) => '<span class="dow">' + x + '</span>').join('');
    const leyenda = '<div class="leyenda"><span><i class="punto u-urgente"></i>Urgente</span><span><i class="punto u-pronto"></i>Pronto</span><span><i class="punto u-tiempo"></i>Con tiempo</span><span><i class="punto u-ok"></i>Hecho o pagado</span></div>';
    const evDia = mapa[ui.calDia] || [];
    const tituloDia = (ui.calDia === hoy ? 'Hoy, ' : '') + F.larga(ui.calDia).replace(/^./, (c) => (ui.calDia === hoy ? c.toLowerCase() : c));
    const listaDia = '<section class="bloque"><h2 class="h-dia">' + h(tituloDia) + '</h2><div class="lista">' +
      (esDiaQuincena(ui.calDia) ? '<p class="fila-ev quincena-ev"><span class="punto u-ok"></span><span class="crece">Llega tu quincena</span><span class="meta">Quincena</span></p>' : '') +
      (evDia.length ? evDia.map((e) => '<button type="button" class="fila-ev" data-accion="' + (e.tipo === 'tarea' ? 'editar-tarea' : e.plan ? 'ver-plan' : 'editar-pago') + '" data-id="' + h(e.plan || e.id) + '">' +
        '<span class="punto u-' + e.u + '"></span><span class="crece">' + h(e.t) + (e.tipo !== 'tarea' ? ' · ' + F.dinero(e.monto) : '') + '</span><span class="meta">' + ({ tarea: 'Laboral', pago: 'Pago', cobro: 'Préstamo' })[e.tipo] + '</span></button>').join('')
        : (esDiaQuincena(ui.calDia) ? '' : vacio('Nada programado este día.'))) + '</div></section>';

    return '<div class="pagina' + (grande ? '' : ' movil') + '">' +
      '<header class="cab' + (grande ? '-escritorio centro' : '') + '"><div class="cab-fila"><h1>' + h(F.mesAnio(a, m)) + '</h1>' +
      '<div class="mes-nav"><button type="button" class="btn-icono plano" data-accion="mes-cal" data-valor="-1" aria-label="Mes anterior">' + icono('izq', 20) + '</button>' +
      (grande ? '<button type="button" class="btn secundario" data-accion="cal-hoy">Hoy</button>' : '') +
      '<button type="button" class="btn-icono plano" data-accion="mes-cal" data-valor="1" aria-label="Mes siguiente">' + icono('der', 20) + '</button></div></div>' +
      (grande ? leyenda : '') + '</header>' +
      '<section class="calendario' + (grande ? ' grande' : '') + '"><div class="dows">' + dows + '</div><div class="rejilla">' + celdas.join('') + '</div></section>' +
      (grande ? '' : leyenda) + listaDia + '</div>';
  }

  // ---------- formularios ----------
  function segmentado(nombre, opciones, valor, claseActiva) {
    return '<div class="segmentado">' + opciones.map(([v, txt]) =>
      '<label class="seg' + (v === valor ? ' activo ' + (claseActiva ? claseActiva(v) : '') : '') + '"><input type="radio" name="' + nombre + '" value="' + v + '"' + (v === valor ? ' checked' : '') + '>' + h(txt) + '</label>').join('') + '</div>';
  }
  function interruptor(id, nombre, marcado, titulo, ayuda) {
    return '<label class="interruptor" for="' + id + '"><span class="crece"><span class="int-titulo">' + h(titulo) + '</span>' +
      '<span class="int-ayuda" id="' + id + '-ayuda">' + h(ayuda) + '</span></span>' +
      '<input id="' + id + '" name="' + nombre + '" type="checkbox" role="switch"' + (marcado ? ' checked' : '') + '><span class="pista" aria-hidden="true"></span></label>';
  }
  // ---------- navegación: un paso atrás ----------
  // Se lleva la lista de pantallas abiertas en esta sesión. Volver/Cancelar regresa una; al guardar o
  // borrar se regresa saltando los formularios (y la pantalla de lo que se borró).
  const pila = [location.hash || '#/hoy'];
  let reemplazo = false, saltos = 0;
  function anotarPaso() {
    const ahora = location.hash || '#/hoy';
    if (reemplazo) { pila[pila.length - 1] = ahora; reemplazo = false; return; }
    if (saltos) { pila.length = Math.max(1, pila.length - saltos); saltos = 0; pila[pila.length - 1] = ahora; return; }
    if (pila.length > 1 && pila[pila.length - 2] === ahora) { pila.pop(); return; }
    if (pila[pila.length - 1] !== ahora) pila.push(ahora);
  }
  function irA(destino) { reemplazo = true; location.replace(destino); }
  function atras(porDefecto) { if (pila.length > 1) history.back(); else irA(porDefecto || '#/hoy'); }
  const esPasoForm = (x) => /^#\/(agregar|pago\/|tarea\/|plan\/nuevo|tarjeta\/nueva)/.test(x) || /\/(editar|pegar)$/.test(x);
  function volverTras(porDefecto, borrado) {
    let n = 0;
    for (let i = pila.length - 1; i > 0 && (esPasoForm(pila[i]) || (borrado && pila[i] === borrado)); i--) n++;
    if (n) { saltos = n; history.go(-n); } else irA(porDefecto);
  }
  function cabForm(titulo, volver) {
    return '<header class="cab-form"><a href="' + volver + '" class="enlace" data-atras>Cancelar</a><h1>' + h(titulo) + '</h1><span class="relleno"></span></header>';
  }
  function textoEnDias(f) {
    if (!f) return '';
    const d = F.diasHasta(f);
    if (d === 0) return 'Hoy';
    if (d === 1) return 'Mañana';
    if (d < 0) return 'Hace ' + -d + (d === -1 ? ' día' : ' días');
    return 'En ' + d + ' días';
  }

  function vistaFormTarea(id) {
    const existente = id ? tareas().find((t) => t.id === id) : null;
    if (id && !existente) return vacioNoEncontrado('#/laboral');
    const t = existente || { titulo: '', tema: '', inicio: F.hoyIso(), entrega: F.sumarDias(F.hoyIso(), 3), prioridad: 'media', estado: 'pendiente', avisar: true, notas: '' };
    const recientes = temas().slice(0, 6);
    borrador = {
      id: existente ? existente.id : null,
      subtareas: listaDe(t.subtareas).map((x) => Object.assign({}, x)),
      seguimientos: listaDe(t.seguimientos).map((x) => Object.assign({}, x)),
    };
    return '<div class="pagina form">' + cabForm(existente ? 'Editar tarea' : 'Nueva tarea', '#/laboral') +
      '<form id="form-tarea" class="formulario" novalidate>' +
      '<div class="campo-grupo"><label class="lbl" for="t-titulo">Título</label><input id="t-titulo" name="titulo" class="campo" required maxlength="140" value="' + h(t.titulo) + '" placeholder="Ej.: Enviar cotización"></div>' +
      '<div class="campo-grupo"><label class="lbl" for="t-tema">Tema o cliente</label><input id="t-tema" name="tema" class="campo" list="lista-temas" maxlength="80" value="' + h(t.tema) + '" placeholder="Ej.: Andina S.A.S.">' +
      '<datalist id="lista-temas">' + temas().map((x) => '<option value="' + h(x) + '">').join('') + '</datalist>' +
      (recientes.length ? '<div class="chips">' + recientes.map((x) => '<button type="button" class="chip tema' + (x === t.tema ? ' activo' : '') + '" data-accion="usar-tema" data-valor="' + h(x) + '">' + h(x) + '</button>').join('') + '</div>' : '') + '</div>' +
      '<div class="dos">' +
        '<div class="campo-grupo"><label class="lbl" for="t-inicio">Fecha de inicio</label><input id="t-inicio" name="inicio" type="date" class="campo' + (existente ? '' : ' auto') + '" value="' + h(t.inicio) + '"' + (existente ? '' : ' readonly') + ' aria-describedby="t-inicio-ayuda"><p class="ayuda-campo" id="t-inicio-ayuda">' + (existente ? '&nbsp;' : 'Automática: hoy') + '</p></div>' +
        '<div class="campo-grupo"><label class="lbl" for="t-entrega">Fecha de entrega</label><input id="t-entrega" name="entrega" type="date" class="campo destacado" required value="' + h(t.entrega) + '" aria-describedby="t-entrega-ayuda"><p class="ayuda-campo" id="t-entrega-ayuda">' + textoEnDias(t.entrega) + '</p></div>' +
      '</div>' +
      '<fieldset class="campo-grupo"><legend class="lbl">Prioridad</legend>' + segmentado('prioridad', [['baja', 'Baja'], ['media', 'Media'], ['alta', 'Alta']], t.prioridad, (v) => 'prio-' + v) + '</fieldset>' +
      '<fieldset class="campo-grupo"><legend class="lbl">Estado</legend>' + segmentado('estado', [['pendiente', 'Pendiente'], ['en_curso', 'En curso'], ['hecha', 'Hecha']], t.estado) + '</fieldset>' +
      interruptor('t-aviso', 'avisar', t.avisar !== false, 'Avisarme antes', '3 días, 1 día y el mismo día') +
      '<section class="bloque-lista" aria-labelledby="sub-titulo"><div class="lista-cab"><h2 id="sub-titulo" class="lbl">Subactividades</h2><span id="sub-progreso" class="meta"></span></div>' +
      '<div class="barra-progreso fina" aria-hidden="true"><div id="sub-barra"></div></div>' +
      '<div id="sub-lista" class="sub-lista"></div>' +
      '<div class="agregar"><label class="oculto" for="sub-nueva">Nueva subactividad</label><input id="sub-nueva" class="campo" maxlength="140" placeholder="Agregar subactividad" enterkeyhint="done">' +
      '<button type="button" class="btn secundario" data-accion="sub-agregar">Agregar</button></div></section>' +
      '<section class="bloque-lista" aria-labelledby="sg-titulo"><div class="lista-cab"><h2 id="sg-titulo" class="lbl">Seguimientos</h2><span id="sg-cuenta" class="meta"></span></div>' +
      '<div class="sg-nuevo"><div class="sg-fila"><label class="oculto" for="sg-fecha">Fecha del seguimiento</label><input id="sg-fecha" type="date" class="campo sg-fecha" value="' + F.hoyIso() + '">' +
      '<label class="oculto" for="sg-texto">Qué pasó o qué avanzaste</label><textarea id="sg-texto" class="campo area sg-texto" maxlength="1000" placeholder="Ej.: Llamé al cliente, quedó de enviar los datos el jueves"></textarea></div>' +
      '<button type="button" class="btn secundario" data-accion="sg-agregar">Agregar seguimiento</button></div>' +
      '<ol id="sg-lista" class="sg-lista"></ol></section>' +
      '<div class="campo-grupo"><label class="lbl" for="t-notas">Notas (opcional)</label><textarea id="t-notas" name="notas" class="campo area" maxlength="1000">' + h(t.notas) + '</textarea></div>' +
      '<p class="error-form" role="alert"></p>' +
      '<div class="pie-form">' + (existente ? '<button type="button" class="btn peligro" data-accion="borrar-tarea" data-id="' + h(existente.id) + '">Eliminar</button>' : '') +
      '<button type="submit" class="btn grande">Guardar tarea</button></div>' +
      '<input type="hidden" name="id" value="' + h(existente ? existente.id : '') + '">' +
      '</form></div>';
  }

  // Subactividades y seguimientos del formulario abierto. En una tarea que ya existe se
  // guardan al instante (no hace falta tocar "Guardar tarea").
  let borrador = null;

  function pintarListas() {
    if (!borrador) return;
    const subL = document.getElementById('sub-lista');
    if (!subL) return;
    const subs = borrador.subtareas;
    const hechas = subs.filter((x) => x.hecha).length;
    subL.innerHTML = subs.length ? subs.map((x) =>
      '<div class="sub-item"><label class="check"><input type="checkbox" data-sub="' + h(x.id) + '"' + (x.hecha ? ' checked' : '') + '>' +
      '<span class="caja-check" aria-hidden="true">' + icono('check', 14, 3) + '</span><span class="sub-texto' + (x.hecha ? ' hecha' : '') + '">' + h(x.texto) + '</span></label>' +
      '<button type="button" class="btn-x" data-accion="sub-borrar" data-valor="' + h(x.id) + '" aria-label="Eliminar subactividad: ' + h(x.texto) + '">' + icono('x', 18) + '</button></div>').join('')
      : '<p class="vacio chico">Divide la tarea en pasos pequeños y márcalos a medida que avanzas.</p>';
    document.getElementById('sub-progreso').textContent = subs.length ? hechas + ' de ' + subs.length + ' hechas' : '';
    document.getElementById('sub-barra').style.width = (subs.length ? Math.round((hechas / subs.length) * 100) : 0) + '%';

    const sgs = borrador.seguimientos.slice().sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) || String(b.creado || '').localeCompare(String(a.creado || '')));
    document.getElementById('sg-cuenta').textContent = sgs.length ? sgs.length + (sgs.length === 1 ? ' registro' : ' registros') : '';
    document.getElementById('sg-lista').innerHTML = sgs.length ? sgs.map((x) =>
      '<li class="sg-item"><span class="sg-punto" aria-hidden="true"></span><div class="crece"><p class="sg-fecha-txt">' + h(F.larga(x.fecha)) + (x.fecha === F.hoyIso() ? ' · hoy' : '') + '</p>' +
      '<p class="sg-cuerpo">' + h(x.texto) + '</p></div>' +
      '<button type="button" class="btn-x" data-accion="sg-borrar" data-valor="' + h(x.id) + '" aria-label="Eliminar seguimiento del ' + h(F.corta(x.fecha)) + '">' + icono('x', 18) + '</button></li>').join('')
      : '<li class="vacio chico">Anota avances, llamadas o acuerdos con su fecha para no perder el hilo.</li>';
  }

  function guardarListas(msg) {
    pintarListas();
    if (!borrador || !borrador.id) return;
    const t = tareas().find((x) => x.id === borrador.id);
    if (!t) return;
    S.upsert('tarea', Object.assign({}, t, { subtareas: borrador.subtareas, seguimientos: borrador.seguimientos }));
    if (msg) toast(msg);
  }

  function agregarSubtarea() {
    const i = document.getElementById('sub-nueva');
    const texto = i.value.trim();
    if (!texto) { i.focus(); return; }
    borrador.subtareas.push({ id: S.nuevoId(), texto, hecha: false });
    i.value = '';
    guardarListas();
    i.focus();
  }

  function agregarSeguimiento() {
    const tx = document.getElementById('sg-texto');
    const fe = document.getElementById('sg-fecha');
    const texto = tx.value.trim();
    if (!texto) { tx.focus(); return; }
    borrador.seguimientos.push({ id: S.nuevoId(), fecha: fe.value || F.hoyIso(), texto, creado: new Date().toISOString() });
    tx.value = '';
    fe.value = F.hoyIso();
    guardarListas(borrador.id ? 'Seguimiento guardado' : '');
  }

  function vistaFormPago(id) {
    const existente = id ? pagos().find((p) => p.id === id) : null;
    if (id && !existente) return vacioNoEncontrado('#/pagos');
    const p = existente || { concepto: '', monto: '', fecha: F.hoyIso(), recurrente: true, pagado: false, avisos: '3,1,0', categoria: ui.pagosCat || 'Otros' };
    const catActual = catDe(p);
    if (!existente && E.clave(catActual) === E.clave('Servicios')) p.variable = true;
    // Si el pago tiene una categoría que ya no está en la lista, se muestra igual para no perderla.
    const opcionesCat = categorias().includes(catActual) ? categorias() : categorias().concat([catActual]);
    const av = String(p.avisos == null ? '3,1,0' : p.avisos).split(',');
    const dia = F.aFecha(fechaBase(p)).getDate();
    // Historial de valores de este pago mensual (los meses anteriores y siguientes de la misma serie).
    const serie = existente ? (existente.serie || existente.id) : null;
    const historial = serie ? pagos().filter((x) => (x.serie || x.id) === serie).sort((a, b) => fechaBase(b).localeCompare(fechaBase(a))).slice(0, 8) : [];
    const montoTxt = p.monto ? Number(p.monto).toLocaleString('es-CO').replace(/,/g, '.') : '';
    const chk = (v, txt) => '<label class="check"><input type="checkbox" name="aviso" value="' + v + '"' + (av.includes(v) ? ' checked' : '') + '><span class="caja-check" aria-hidden="true">' + icono('check', 14, 3) + '</span>' + h(txt) + '</label>';
    return '<div class="pagina form">' + cabForm(existente ? 'Editar pago' : 'Nuevo pago', '#/pagos') +
      '<form id="form-pago" class="formulario" novalidate>' +
      '<div class="monto-grande"><label class="lbl suave" for="p-monto" id="p-monto-lbl">' + (p.variable ? 'Valor aproximado (opcional)' : 'Monto') + '</label>' +
      '<div class="monto-fila"><span class="moneda">$</span><input id="p-monto" name="monto" inputmode="numeric" autocomplete="off" required value="' + h(montoTxt) + '" placeholder="0"><span class="cop">COP</span></div></div>' +
      '<div class="campo-grupo"><label class="lbl" for="p-concepto">Concepto</label><input id="p-concepto" name="concepto" class="campo" required maxlength="120" value="' + h(p.concepto) + '" placeholder="Ej.: Arriendo apartamento"></div>' +
      '<fieldset class="campo-grupo cats-elegir"><legend class="lbl">Categoría</legend><div class="chips">' +
        opcionesCat.map((x) => '<label class="chip-radio"><input type="radio" name="categoria" value="' + h(x) + '"' + (x === catActual ? ' checked' : '') + '><span>' + h(x) + '</span></label>').join('') +
      '</div><p class="ayuda-campo">Para crear, cambiar o borrar categorías ve a <a href="#/ajustes">Ajustes</a>.</p></fieldset>' +
      '<div class="campo-grupo"><label class="lbl" for="p-ref">Referencia de pago <span class="suave">(opcional)</span></label>' +
        '<input id="p-ref" name="referencia" class="campo" maxlength="60" autocomplete="off" value="' + h(p.referencia || '') + '" placeholder="Ej.: 12345678 (contrato, cuenta o NIC del recibo)" aria-describedby="p-ref-ayuda">' +
        '<p class="ayuda-campo" id="p-ref-ayuda">La verás en el pago con un botón para copiarla. Sigue igual cada mes.</p></div>' +
      '<div class="dos">' +
        '<div class="campo-grupo"><label class="lbl" for="p-fecha">Fecha límite</label><input id="p-fecha" name="fecha" type="date" class="campo destacado" required value="' + h(p.fecha) + '" aria-describedby="p-fecha-ayuda"><p class="ayuda-campo" id="p-fecha-ayuda">Los avisos se calculan con esta fecha</p></div>' +
        '<div class="campo-grupo"><label class="lbl" for="p-cargo">Fecha de cargo <span class="suave">(opcional)</span></label><input id="p-cargo" name="fechaCargo" type="date" class="campo" value="' + h(p.fechaCargo || '') + '" aria-describedby="p-cargo-ayuda"><p class="ayuda-campo" id="p-cargo-ayuda">Cuando llega la factura o se carga el valor</p></div>' +
      '</div>' +
      (existente && p.postergadoDe && !p.pagado
        ? '<div class="caja-postergado"><p>' + icono('der', 14, 2.4) + '<span>Lo postergaste a la quincena del <strong>' + h(F.corta(p.fecha)) + '</strong>. Su fecha límite era el ' + h(F.corta(p.postergadoDe)) + '.</span></p>' +
          '<button type="button" class="enlace" data-accion="quitar-postergado" data-id="' + h(p.id) + '">Volver al ' + h(F.corta(p.postergadoDe)) + '</button></div>'
        : '') +
      interruptor('p-rec', 'recurrente', !!p.recurrente, 'Se repite cada mes', 'El día ' + dia + ' de cada mes. El pago de cada mes se crea solo, un mes antes.') +
      '<div class="campo-grupo" id="p-hasta-grupo"' + (p.recurrente ? '' : ' hidden') + '><label class="lbl" for="p-hasta">Se repite hasta <span class="suave">(opcional)</span></label>' +
        '<input id="p-hasta" name="hasta" type="month" class="campo" value="' + h(p.hasta || '') + '" placeholder="AAAA-MM" aria-describedby="p-hasta-ayuda">' +
        '<p class="ayuda-campo" id="p-hasta-ayuda">Para suscripciones o contratos que terminan. Vacío = sin fin.</p></div>' +
      interruptor('p-var', 'variable', !!p.variable, 'Valor variable', 'Cambia cada mes (luz, agua, gas). Puedes dejar el valor vacío; al marcar Pagado te pido cuánto pagaste') +
      (existente && existente.recurrente && !existente.pagado
        ? '<fieldset class="campo-grupo cats-elegir" id="p-aplicar" hidden><legend class="lbl">¿Desde cuándo aplica el nuevo valor?</legend><div class="chips">' +
          '<label class="chip-radio"><input type="radio" name="aplicar" value="adelante" checked><span>De aquí en adelante</span></label>' +
          '<label class="chip-radio"><input type="radio" name="aplicar" value="solo"><span>Solo este mes</span></label></div></fieldset>'
        : '') +
      '<fieldset class="recordarme"><legend>Recordarme</legend>' + chk('3', '3 días antes') + chk('1', '1 día antes') + chk('0', 'El mismo día, 8:00 a. m.') + '</fieldset>' +
      (historial.length > 1 ? '<section class="historial"><p class="lbl">Historial de valores</p><ul>' +
        historial.map((x) => '<li><span class="crece">' + h(F.nombreMes(F.aFecha(fechaBase(x)).getMonth())) + ' ' + F.aFecha(fechaBase(x)).getFullYear() + (x.id === existente.id ? ' (este)' : '') + '</span>' +
          '<span class="meta">' + (x.pagado ? 'Pagado' : 'Pendiente') + '</span><strong>' + F.dinero(x.monto) + '</strong></li>').join('') + '</ul></section>' : '') +
      (existente ? interruptor('p-pagado', 'pagado', !!p.pagado, 'Pagado', p.pagado && p.pagadoEl ? 'Pagado el ' + F.corta(p.pagadoEl) : 'Márcalo cuando lo pagues') : '') +
      '<p class="error-form" role="alert"></p>' +
      '<div class="pie-form">' + (existente ? '<button type="button" class="btn peligro" data-accion="borrar-pago" data-id="' + h(existente.id) + '">Eliminar</button>' : '') +
      '<button type="submit" class="btn grande">Guardar pago</button></div>' +
      '<input type="hidden" name="id" value="' + h(existente ? existente.id : '') + '">' +
      '</form></div>';
  }

  // Al editar un pago mensual, los meses siguientes que ya están creados y sin pagar copian los cambios
  // (concepto, categoría, día, avisos, valor variable, hasta). Si deja de repetirse o pasa de "hasta",
  // esos meses se borran.
  function actualizarMesesSiguientes(p) {
    const mes = fechaBase(p).slice(0, 7);
    const siguientes = deLaSerie(p).filter((x) => x.id !== p.id && !x.pagado && fechaBase(x).slice(0, 7) > mes);
    const sobran = siguientes.filter((x) => !p.recurrente || (p.hasta && fechaBase(x).slice(0, 7) > p.hasta));
    sobran.forEach((x) => S.eliminar('pago', x.id));
    const cambios = [];
    siguientes.filter((x) => !sobran.includes(x)).forEach((x) => {
      const n = Object.assign({}, x, {
        concepto: p.concepto, categoria: p.categoria, avisos: p.avisos, variable: p.variable, hasta: p.hasta, recurrente: p.recurrente,
        dia: p.dia, referencia: p.referencia || '',
      });
      // Un mes que postergaste conserva su nueva fecha; solo se pone al día la fecha límite original.
      const nf = R.sumarMeses(fechaBase(x).slice(0, 7) + '-01', 0, p.dia);
      if (x.postergadoDe) n.postergadoDe = nf; else n.fecha = nf;
      if (p.fechaCargo) {
        const a1 = F.aFecha(nf), a0 = F.aFecha(fechaBase(p));
        const meses = (a1.getFullYear() - a0.getFullYear()) * 12 + a1.getMonth() - a0.getMonth();
        n.diaCargo = p.diaCargo; n.fechaCargo = R.sumarMeses(p.fechaCargo, meses, p.diaCargo);
      } else { n.fechaCargo = ''; n.diaCargo = 0; }
      if (JSON.stringify(n) !== JSON.stringify(x)) cambios.push(n);
    });
    if (cambios.length) S.upsertVarios('pago', cambios);
    if (sobran.length) setTimeout(() => toast(sobran.length === 1 ? 'Se borró 1 mes siguiente que ya estaba creado' : 'Se borraron ' + sobran.length + ' meses siguientes que ya estaban creados'), 50);
  }

  // Al cambiar el valor de un pago mensual fijo, pregunta si es solo este mes o de aquí en adelante.
  function mostrarPreguntaValor() {
    const box = document.getElementById('p-aplicar');
    const f = document.getElementById('form-pago');
    if (!box || !f) return;
    const previo = pagos().find((x) => x.id === f.elements.id.value);
    const n = F.leerMonto(f.elements.monto.value);
    box.hidden = !previo || !n || n === Number(previo.monto) || f.elements.variable.checked;
  }

  function etiquetaMonto() {
    const l = document.getElementById('p-monto-lbl'), v = document.getElementById('p-var');
    if (l && v) l.textContent = v.checked ? 'Valor aproximado (opcional)' : 'Monto';
  }

  function vacioNoEncontrado(volver) {
    return '<div class="pagina form"><p class="vacio">No se encontró este elemento. Puede que lo hayas borrado en otro dispositivo.</p><a class="btn" href="' + volver + '">Volver</a></div>';
  }

  // ---------- vista: Ajustes ----------
  let eventoInstalar = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); eventoInstalar = e; if (rutaActual().vista === 'ajustes') render(); });

  const GUIA = 'https://github.com/andresfdazav-sys/tareas-Andres/blob/main/GUIA.md';

  function vistaAjustes() {
    const c = st.cfg;
    const u = st.usuario;
    const enDispositivo = S.conectado() ? S.datosEnDispositivo() : 0;
    let cuenta;
    if (!S.configurado()) {
      cuenta = '<p class="ayuda">Falta conectar Firebase para que el celular, la tablet y el PC vean lo mismo y te lleguen los avisos por correo. Los pasos están en la <a href="' + GUIA + '" target="_blank" rel="noopener">guía</a>.</p>';
    } else if (u) {
      cuenta = '<div class="cuenta">' +
        (u.foto ? '<img class="cuenta-foto" src="' + h(u.foto) + '" alt="" referrerpolicy="no-referrer">' : '<span class="cuenta-foto inicial" aria-hidden="true">' + h((u.nombre || u.correo || '?').charAt(0).toUpperCase()) + '</span>') +
        '<div class="crece"><p class="cuenta-nombre">' + h(u.nombre || 'Tu cuenta') + '</p><p class="meta">' + h(u.correo) + '</p></div></div>' +
        '<p class="estado-sync" role="status"></p>' +
        '<div class="pie-form"><button type="button" class="btn secundario" data-accion="salir">Cerrar sesión</button></div>' +
        (enDispositivo ? '<p class="ayuda">Este dispositivo tiene ' + enDispositivo + (enDispositivo === 1 ? ' elemento guardado' : ' elementos guardados') + ' de antes de entrar con Google. Ya se pasaron solos a tu cuenta; si falta algo, súbelos otra vez (no se duplican).</p>' +
          '<div class="pie-form"><button type="button" class="btn secundario" data-accion="pasar-datos">Subir datos de este dispositivo</button></div>' : '');
    } else {
      cuenta = '<p class="ayuda">No has entrado con tu cuenta de Google.</p><div class="pie-form"><button type="button" class="btn" data-accion="entrar">Entrar con Google</button></div>';
    }
    return '<div class="pagina form">' +
      '<header class="cab-form"><a href="#/hoy" class="enlace" data-atras>Volver</a><h1>Ajustes</h1><span class="relleno"></span></header>' +
      '<form id="form-ajustes" class="formulario" novalidate>' +
      '<div class="campo-grupo"><label class="lbl" for="a-nombre">Tu nombre</label><input id="a-nombre" name="nombre" class="campo" maxlength="40" value="' + h(c.nombre) + '" placeholder="' + h(u && u.nombre ? u.nombre.split(' ')[0] : 'Ej.: Andrés') + '"></div>' +
      '<div class="dos"><div class="campo-grupo"><label class="lbl" for="a-q1">Primera quincena</label><input id="a-q1" name="q1" type="number" inputmode="numeric" min="1" max="31" class="campo" value="' + diasQ()[0] + '"></div>' +
      '<div class="campo-grupo"><label class="lbl" for="a-q2">Segunda quincena</label><input id="a-q2" name="q2" type="number" inputmode="numeric" min="1" max="31" class="campo" value="' + (diasQ()[1] || '') + '"></div></div>' +
      '<p class="ayuda-campo">Días del mes en que recibes tu pago. Si cae en sábado, domingo o festivo, la app lo pasa al día hábil anterior. Un 30 en febrero es el último día del mes.</p>' +
      '<p class="error-form" role="alert"></p>' +
      '<div class="pie-form"><button type="submit" class="btn grande">Guardar</button></div>' +
      '</form>' +
      seccionDiasPagoPersonas() +
      seccionCategorias() +
      seccionApariencia() +
      '<section class="bloque"><h2 class="h-sub">Cuenta y sincronización</h2>' + cuenta + '</section>' +
      seccionPush() +
      '<section class="bloque"><h2 class="h-sub">Exportar a Excel</h2>' +
      '<p class="ayuda">Descarga un archivo de Excel con todas tus tareas, pagos, cuotas, préstamos y tarjetas, cada uno en su hoja y con filtros en los títulos.</p>' +
      '<div class="pie-form"><button type="button" class="btn secundario" data-accion="excel">Descargar en Excel</button></div></section>' +
      '<section class="bloque"><h2 class="h-sub">Copia de seguridad</h2><div class="pie-form">' +
      '<button type="button" class="btn secundario" data-accion="exportar">Descargar copia</button>' +
      '<label class="btn secundario" for="importar">Restaurar copia</label><input id="importar" type="file" accept="application/json,.json" class="oculto"></div></section>' +
      (eventoInstalar ? '<section class="bloque"><h2 class="h-sub">Instalar</h2><button type="button" class="btn" data-accion="instalar">Instalar Mis tareas</button></section>' : '') +
      '</div>';
  }

  // Notificaciones push en este dispositivo.
  let pushOcupado = false;
  function seccionPush() {
    if (!S.configurado()) return '';
    const e = S.estadoPush();
    const textos = {
      'sin-soporte': 'Este navegador no permite notificaciones. En Android usa Chrome; en el PC, Chrome o Edge.',
      'instalar-iphone': 'En iPhone las notificaciones solo funcionan con la app instalada: en Safari toca Compartir ▸ Agregar a inicio, ábrela desde ese ícono y vuelve aquí.',
      'falta-clave': 'Falta un paso en Firebase para poder activarlas (paso 8 de la <a href="' + GUIA + '#8-activar-las-notificaciones-en-el-celular" target="_blank" rel="noopener">guía</a>).',
      'sin-cuenta': 'Entra con Google para activarlas.',
      bloqueadas: 'Las notificaciones están bloqueadas para esta app. Actívalas en los ajustes del navegador (candado o ⓘ junto a la dirección ▸ Permisos ▸ Notificaciones) y vuelve aquí.',
      activas: 'Activadas en este dispositivo. Cada mañana, entre las 8 y las 9 a. m., te llega un aviso con los pagos que vencen en 3 días, mañana y hoy, lo vencido, las entregas y el día de quincena.',
      apagadas: 'Recibe en este dispositivo los mismos avisos del correo de las 8 a. m. Actívalas en cada celular, tablet o PC donde las quieras.',
    };
    let botones = '';
    if (e === 'apagadas') botones = '<button type="button" class="btn" data-accion="push-activar"' + (pushOcupado ? ' disabled' : '') + '>' + (pushOcupado ? 'Activando…' : 'Activar notificaciones') + '</button>';
    if (e === 'activas') botones = '<button type="button" class="btn secundario" data-accion="push-probar">Probar</button>' +
      '<button type="button" class="btn secundario" data-accion="push-desactivar"' + (pushOcupado ? ' disabled' : '') + '>Desactivar</button>';
    return '<section class="bloque" id="push"><h2 class="h-sub">Notificaciones</h2><p class="ayuda">' + textos[e] + '</p>' +
      (botones ? '<div class="pie-form">' + botones + '</div>' : '') + '</section>';
  }
  function refrescarPush() {
    const sec = document.getElementById('push');
    if (sec) sec.outerHTML = seccionPush();
  }
  async function accionPush(accion) {
    if (accion === 'push-probar') {
      S.probarNotificacion().catch((e) => toast('No se pudo mostrar: ' + (e && e.message ? e.message : e)));
      return;
    }
    pushOcupado = true; refrescarPush();
    try {
      if (accion === 'push-activar') {
        const r = await S.activarPush();
        toast(r === 'activas' ? 'Notificaciones activadas en este dispositivo' : r === 'bloqueadas' ? 'Bloqueaste las notificaciones' : 'No se activaron');
      } else {
        await S.desactivarPush();
        toast('Notificaciones desactivadas en este dispositivo');
      }
    } catch (e) {
      toast(e && e.message ? e.message : String(e));
    } finally {
      pushOcupado = false; refrescarPush();
    }
  }

  // Modo oscuro: la preferencia es de cada dispositivo (localStorage), la aplica el script del <head>.
  function seccionApariencia() {
    const actual = window.temaApp ? window.temaApp.pref() : 'sistema';
    const op = [['sistema', 'Como el sistema'], ['claro', 'Claro'], ['oscuro', 'Oscuro']];
    return '<section class="bloque"><fieldset class="campo-grupo cats-elegir"><legend class="h-sub">Apariencia</legend><div class="chips">' +
      op.map(([v, t]) => '<label class="chip-radio"><input type="radio" name="tema-app" value="' + v + '"' + (v === actual ? ' checked' : '') + '><span>' + t + '</span></label>').join('') +
      '</div><p class="ayuda-campo">“Como el sistema” cambia solo entre claro y oscuro según tu celular o PC.</p></fieldset></section>';
  }

  // Ajustes no se redibuja entero (para no borrar lo que estés escribiendo): solo la lista de categorías.
  function refrescarCategorias() {
    const sec = document.getElementById('categorias');
    if (!sec) return;
    const act = document.activeElement;
    if (act && act.dataset && act.dataset.cat) return; // está cambiando un nombre
    const nueva = document.getElementById('cat-nueva');
    const texto = nueva ? nueva.value : '';
    const conFoco = act === nueva;
    const err = document.getElementById('cat-error');
    const msg = err ? err.textContent : '';
    sec.outerHTML = seccionCategorias();
    const n2 = document.getElementById('cat-nueva');
    n2.value = texto;
    document.getElementById('cat-error').textContent = msg;
    if (conFoco) n2.focus();
  }

  function seccionCategorias() {
    const propias = categoriasPropias();
    const cuantos = (c) => pagos().filter((p) => catDe(p) === c).length;
    const meta = (c) => { const n = cuantos(c); return n ? n + (n === 1 ? ' pago' : ' pagos') : 'Sin pagos'; };
    const fila = (c, i) => '<li class="fila-cat-aj">' +
      '<label class="oculto" for="cat-' + i + '">Nombre de la categoría ' + h(c) + '</label>' +
      '<input id="cat-' + i + '" class="campo" data-cat="' + h(c) + '" value="' + h(c) + '" maxlength="40" autocomplete="off">' +
      '<span class="meta">' + meta(c) + '</span>' +
      '<button type="button" class="btn-icono plano" data-accion="cat-subir" data-valor="' + h(c) + '" aria-label="Subir ' + h(c) + '"' + (i === 0 ? ' disabled' : '') + '>' + icono('arriba', 18) + '</button>' +
      '<button type="button" class="btn-icono plano" data-accion="cat-bajar" data-valor="' + h(c) + '" aria-label="Bajar ' + h(c) + '"' + (i === propias.length - 1 ? ' disabled' : '') + '>' + icono('abajo', 18) + '</button>' +
      '<button type="button" class="btn-x" data-accion="cat-borrar" data-valor="' + h(c) + '" aria-label="Borrar ' + h(c) + '">' + icono('x', 16) + '</button></li>';
    return '<section class="bloque" id="categorias"><h2 class="h-sub">Categorías de pagos</h2>' +
      '<p class="ayuda">Son las que eliges al crear un pago. Para cambiar un nombre, edítalo y sal del campo: sus pagos se actualizan solos. Al borrar una, sus pagos pasan a Otros.</p>' +
      '<ul class="lista-cats-aj">' + propias.map(fila).join('') +
      '<li class="fila-cat-aj fija"><span class="crece">Otros</span><span class="meta">' + meta('Otros') + ' · siempre disponible</span></li></ul>' +
      '<div class="agregar-cat"><label class="oculto" for="cat-nueva">Nueva categoría</label><input id="cat-nueva" class="campo" maxlength="40" autocomplete="off" placeholder="Nueva categoría, ej.: Salud">' +
      '<button type="button" class="btn secundario" data-accion="cat-agregar">Agregar</button></div>' +
      '<p class="error-form" id="cat-error" role="alert"></p></section>';
  }

  // Pantalla de bienvenida cuando falta entrar con Google.
  function vistaEntrar() {
    const cargando = st.sesion === 'cargando';
    return '<div class="entrada">' +
      '<div class="entrada-caja">' +
      '<img src="icons/icon.svg" alt="" width="72" height="72" class="entrada-logo">' +
      '<h1>Mis tareas</h1>' +
      '<p class="sub">Tus tareas laborales y pagos del mes, iguales en el celular, la tablet y el PC.</p>' +
      (cargando ? '<p class="ayuda" role="status">Cargando…</p>' :
        '<button type="button" class="btn grande btn-google" data-accion="entrar"' + (st.entrando ? ' disabled' : '') + '>' +
        '<svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>' +
        (st.entrando ? 'Entrando…' : 'Entrar con Google') + '</button>') +
      '<p class="error-form" role="alert">' + h(st.error || '') + '</p>' +
      '<p class="ayuda entrada-nota">Solo tú ves tus datos. Si tenías algo guardado en este dispositivo, se pasa solo a tu cuenta al entrar.</p>' +
      '</div></div>';
  }

  const cambiosTxt = (n) => n + (n === 1 ? ' cambio' : ' cambios');

  // Franja arriba (también en el celular, donde no se ve la barra lateral) cuando no hay señal
  // o quedan cambios hechos sin señal por subir a la nube.
  function pintarAvisoRed() {
    const el = document.getElementById('aviso-red');
    if (!el) return;
    let txt = '';
    let clase = 'aviso-red';
    if (S.conectado() && st.sinConexion) {
      txt = st.porEnviar ? 'Sin conexión · ' + cambiosTxt(st.porEnviar) + ' por enviar' : 'Sin conexión · Puedes seguir usando la app';
    } else if (S.configurado() && !S.conectado() && st.sinConexion) {
      txt = 'Sin conexión';
    } else if (S.conectado() && st.cargado && st.pendientes) {
      txt = 'Enviando ' + cambiosTxt(st.porEnviar || 1) + '…';
      clase += ' enviando';
    }
    el.hidden = !txt;
    el.className = clase;
    if (el.textContent !== txt) el.textContent = txt;
    document.body.classList.toggle('con-aviso-red', !!txt);
  }

  function textoEstadoSync() {
    if (!S.conectado()) return 'Modo local: los datos solo viven en este dispositivo.';
    if (st.error) return st.error;
    if (!st.cargado) return 'Cargando tus datos…';
    if (st.sinConexion) return 'Sin conexión. Puedes ver, crear y marcar tareas y pagos: quedan guardados en este dispositivo y se envían solos al volver la señal.' + (st.porEnviar ? ' Por enviar: ' + cambiosTxt(st.porEnviar) + '.' : '');
    if (st.pendientes) return 'Enviando ' + cambiosTxt(st.porEnviar || 1) + '…';
    return 'Todo sincronizado' + (st.ultimoSync ? ' · ' + new Date(st.ultimoSync).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' }) : '');
  }

  // ---------- vista: Gráficas (gastos por mes y categoría, y cómo bajan las deudas) ----------
  const claveMes = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  const mesCorto = (k) => { const [a2, m2] = k.split('-').map(Number); return F.MESES[m2 - 1].slice(0, 3) + (a2 !== new Date().getFullYear() ? ' ' + String(a2).slice(2) : ''); };
  const mesLargo = (k) => { const [a2, m2] = k.split('-').map(Number); return F.mesAnio(a2, m2 - 1); };
  // Monto corto para los ejes: $850 mil, $1,2 M.
  function dineroCorto(n) {
    const v = Math.round(Number(n) || 0);
    if (v >= 1e6) return '$' + String(Math.round(v / 1e5) / 10).replace('.', ',') + ' M';
    if (v >= 1e3) return '$' + Math.round(v / 1e3) + ' mil';
    return '$' + v;
  }
  // Tope "redondo" para el eje (1, 1,5, 2, 3, 4, 5, 6 u 8 por una potencia de 10).
  function topeEje(max) {
    if (max <= 0) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(max)));
    return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map((x) => x * p).find((x) => x >= max);
  }
  function mesesGraficas() {
    const n = ui.grRango, hoyD = new Date(), l = [];
    for (let i = n - 1; i >= 0; i--) l.push(claveMes(new Date(hoyD.getFullYear(), hoyD.getMonth() - i, 1)));
    return l;
  }
  // Todas las cuotas de lo que debes (compras a cuotas y préstamos que debes), con las que aún no existen
  // en las compras del extracto (se proyectan desde el saldo).
  function cuotasDeuda() {
    const l = [];
    planes('compra').concat(planes('deuda')).forEach((x) => {
      const nombre = x.tipo === 'deuda' ? x.contraparte || x.nombre : x.contraparte || nombreSinFecha(x);
      if (x.rodante) {
        x.l.filter((c) => c.pagado).forEach((c) => l.push({ fecha: c.fecha, monto: Number(c.monto) || 0, pagado: true, nombre }));
        x.proyeccion.forEach((c) => l.push({ fecha: c.fecha, monto: c.monto, pagado: false, nombre }));
      } else x.l.forEach((c) => l.push({ fecha: c.fecha, monto: Number(c.monto) || 0, pagado: !!c.pagado, nombre }));
    });
    return l;
  }
  // Lo que faltaba (o faltará) por pagar al empezar cada mes.
  function serieDeuda(cuotas) {
    const hoyD = new Date(), actual = claveMes(hoyD);
    const pend = cuotas.filter((c) => !c.pagado);
    if (!pend.length) return null;
    const ultima = pend.map((c) => c.fecha).sort().pop();
    const l = [];
    for (let i = -5; i <= 60; i++) {
      const d = new Date(hoyD.getFullYear(), hoyD.getMonth() + i, 1), k = claveMes(d), ini = k + '-01';
      if (ini > ultima && l.length && l[l.length - 1].valor === 0) break;
      // Del mes actual en adelante: lo que no se ha pagado y vence ese mes o después (lo vencido se suma al mes actual).
      const valor = k < actual ? cuotas.filter((c) => c.fecha >= ini).reduce((s, c) => s + c.monto, 0)
        : pend.filter((c) => c.fecha >= ini || (k === actual)).reduce((s, c) => s + c.monto, 0);
      l.push({ k, valor, futuro: k > actual, actual: k === actual });
    }
    return { l, ultima };
  }

  function graficaMeses(meses, sel) {
    const datos = meses.map((k) => {
      const delMes = pagos().filter((p) => String(p.fecha).slice(0, 7) === k);
      const pagado = sumaMontos(delMes.filter((p) => p.pagado));
      return { k, pagado, falta: sumaMontos(delMes) - pagado };
    });
    if (!datos.some((x) => x.pagado + x.falta > 0)) return vacio('No hay pagos en estos meses.');
    const max = topeEje(Math.max(...datos.map((x) => x.pagado + x.falta)));
    const pct = (v) => (v / max * 100).toFixed(2) + '%';
    const x = datos.find((d) => d.k === sel) || datos[datos.length - 1];
    return '<div class="gr-leyenda"><span><i class="gr-c-pagado"></i>Pagado</span><span><i class="gr-c-falta"></i>Por pagar</span></div>' +
      '<div class="gr-plot gr-barras">' +
        [1, 0.5, 0].map((f) => '<span class="gr-linea" style="bottom:' + f * 100 + '%"><em>' + dineroCorto(max * f) + '</em></span>').join('') +
        '<div class="gr-cols">' + datos.map((d) => '<button type="button" class="gr-col' + (d.k === x.k ? ' activo' : '') + '" data-accion="gr-mes" data-valor="' + d.k + '" aria-pressed="' + (d.k === x.k) + '" aria-label="' + h(mesLargo(d.k) + ': pagado ' + F.dinero(d.pagado) + ', por pagar ' + F.dinero(d.falta)) + '">' +
          '<span class="gr-pila">' + (d.falta > 0 ? '<span class="gr-falta" style="height:' + pct(d.falta) + '"></span>' : '') +
            (d.pagado > 0 ? '<span class="gr-pagado ' + (d.falta > 0 ? 'junta' : 'tope') + '" style="height:' + pct(d.pagado) + '"></span>' : '') + '</span></button>').join('') + '</div>' +
      '</div>' +
      '<div class="gr-ejex">' + datos.map((d) => '<span' + (d.k === x.k ? ' class="activo"' : '') + '>' + h(mesCorto(d.k)) + '</span>').join('') + '</div>' +
      '<p class="gr-detalle"><strong>' + h(mesLargo(x.k)) + '</strong> · total ' + F.dinero(x.pagado + x.falta) + ' · pagado ' + F.dinero(x.pagado) + (x.falta > 0 ? ' · por pagar ' + F.dinero(x.falta) : '') + '</p>';
  }

  function graficaCategorias(lista) {
    const mapa = {};
    lista.forEach((p) => { const c = catDe(p); mapa[c] = (mapa[c] || 0) + Number(p.monto || 0); });
    const filas = Object.keys(mapa).map((c) => ({ c, v: mapa[c] })).filter((x) => x.v > 0).sort((a2, b2) => b2.v - a2.v);
    if (!filas.length) return vacio('No hay pagos en este periodo.');
    const total = filas.reduce((s, x) => s + x.v, 0), max = filas[0].v;
    return '<div class="gr-cats">' + filas.map((x) => '<div class="gr-cat"><span class="fila-cat-cab"><span class="crece">' + h(x.c) + '</span><strong>' + F.dinero(x.v) + '</strong><span class="meta gr-pct">' + Math.round(x.v / total * 100) + ' %</span></span>' +
      '<span class="barra-cat" aria-hidden="true"><span style="width:' + Math.max(2, x.v / max * 100).toFixed(1) + '%"></span></span></div>').join('') + '</div>';
  }

  function graficaDeuda(serie, sel) {
    const l = serie.l, n = l.length;
    const max = topeEje(Math.max(...l.map((x) => x.valor)));
    const X = (i) => n > 1 ? i / (n - 1) * 100 : 50, Y = (v) => 100 - v / max * 100;
    const pts = l.map((x, i) => X(i).toFixed(2) + ',' + Y(x.valor).toFixed(2));
    const iAct = Math.max(0, l.findIndex((x) => x.actual));
    const pasado = pts.slice(0, iAct + 1), futuro = pts.slice(iAct);
    const area = 'M' + X(0) + ',100 L' + pts.join(' L') + ' L' + X(n - 1) + ',100 Z';
    const iSel = Math.min(n - 1, Math.max(0, sel == null ? iAct : sel)), s = l[iSel];
    // Pocas etiquetas en el eje para que no se monten: inicio, hoy, la mitad de lo que falta y el final.
    const marcas = Array.from(new Set([0, iAct, Math.round((iAct + n - 1) / 2), n - 1])).filter((i) => i === 0 || i === n - 1 || (i - 0 >= n / 6 && n - 1 - i >= n / 6) || i === iAct);
    return '<div class="gr-leyenda"><span><i class="gr-c-linea"></i>Hasta hoy</span><span><i class="gr-c-linea punteada"></i>Si sigues pagando al día</span></div>' +
      '<div class="gr-plot gr-area">' +
        [1, 0.5, 0].map((f) => '<span class="gr-linea" style="bottom:' + f * 100 + '%"><em>' + dineroCorto(max * f) + '</em></span>').join('') +
        '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' +
          '<path class="gr-relleno" d="' + area + '"/>' +
          '<polyline class="gr-trazo" points="' + pasado.join(' ') + '"/>' +
          '<polyline class="gr-trazo punteada" points="' + futuro.join(' ') + '"/>' +
          '<line class="gr-guia" x1="' + X(iSel) + '" x2="' + X(iSel) + '" y1="0" y2="100"/>' +
        '</svg>' +
        '<span class="gr-punto" style="left:' + X(iSel).toFixed(2) + '%;top:' + Y(s.valor).toFixed(2) + '%"></span>' +
        '<div class="gr-toques">' + l.map((x, i) => '<button type="button" data-accion="gr-deuda" data-valor="' + i + '" aria-label="' + h(mesLargo(x.k) + ': ' + F.dinero(x.valor)) + '"></button>').join('') + '</div>' +
      '</div>' +
      '<div class="gr-ejex linea">' + marcas.map((i) => '<span style="left:' + X(i).toFixed(2) + '%"' + (i === iAct ? ' class="activo"' : '') + '>' + (i === iAct ? 'hoy' : h(mesCorto(l[i].k))) + '</span>').join('') + '</div>' +
      '<p class="gr-detalle"><strong>' + h(mesLargo(s.k)) + '</strong> · ' + (s.futuro ? 'te faltaría ' : s.actual ? 'te falta ' : 'te faltaba ') + F.dinero(s.valor) + '</p>';
  }

  function deudaPorAcreedor(cuotas) {
    const mapa = {};
    cuotas.filter((c) => !c.pagado).forEach((c) => {
      const m = mapa[c.nombre] = mapa[c.nombre] || { nombre: c.nombre, falta: 0, fin: '' };
      m.falta += c.monto; if (c.fecha > m.fin) m.fin = c.fecha;
    });
    const filas = Object.values(mapa).sort((a2, b2) => b2.falta - a2.falta);
    const max = filas.length ? filas[0].falta : 1;
    return '<div class="gr-cats">' + filas.map((x) => '<div class="gr-cat"><span class="fila-cat-cab"><span class="crece">' + h(x.nombre || 'Sin nombre') + '</span><strong>' + F.dinero(x.falta) + '</strong></span>' +
      '<span class="barra-cat" aria-hidden="true"><span style="width:' + Math.max(2, x.falta / max * 100).toFixed(1) + '%"></span></span>' +
      '<span class="meta">Terminas en ' + h(mesLargo(x.fin.slice(0, 7)).toLowerCase()) + '</span></div>').join('') + '</div>';
  }

  function vistaGraficas() {
    const meses = mesesGraficas();
    const sel = meses.includes(ui.grMes) ? ui.grMes : meses[meses.length - 1];
    const listaCat = ui.grCatTodo ? pagos().filter((p) => meses.includes(String(p.fecha).slice(0, 7))) : pagos().filter((p) => String(p.fecha).slice(0, 7) === sel);
    const cuotas = cuotasDeuda();
    const serie = serieDeuda(cuotas);
    const totalPeriodo = sumaMontos(pagos().filter((p) => meses.includes(String(p.fecha).slice(0, 7))));
    const boton = (acc, v, txt, on) => '<button type="button" class="filtro' + (on ? ' activo' : '') + '" data-accion="' + acc + '" data-valor="' + v + '" aria-pressed="' + on + '">' + h(txt) + '</button>';
    return '<div class="pagina' + (escritorio.matches ? ' angosta' : ' movil') + ' graficas">' +
      '<header class="cab"><div class="cab-fila"><h1>Gráficas</h1></div></header>' +
      '<div class="totales"><div><p>Pagos en ' + meses.length + ' meses</p><strong>' + F.dinero(totalPeriodo) + '</strong></div>' +
        '<div><p>Promedio al mes</p><strong>' + F.dinero(totalPeriodo / meses.length) + '</strong></div></div>' +
      '<div class="filtros" role="group" aria-label="Periodo">' + boton('gr-rango', 6, 'Últimos 6 meses', ui.grRango === 6) + boton('gr-rango', 12, 'Últimos 12 meses', ui.grRango === 12) + '</div>' +
      '<section class="caja-gr"><h2>Pagos por mes</h2><p class="meta">Toca un mes para ver sus categorías.</p>' + graficaMeses(meses, sel) + '</section>' +
      '<section class="caja-gr"><h2>Por categoría</h2>' +
        '<div class="filtros" role="group" aria-label="Periodo de las categorías">' + boton('gr-cat', '', mesLargo(sel), !ui.grCatTodo) + boton('gr-cat', '1', 'Los ' + meses.length + ' meses', ui.grCatTodo) + '</div>' +
        graficaCategorias(listaCat) + '</section>' +
      '<section class="caja-gr"><h2>Cómo bajan tus deudas</h2>' +
        (serie ? '<p class="meta">Suma de las cuotas que faltan de tus compras a cuotas y préstamos que debes. Si pagas al día, quedas libre en <strong>' + h(mesLargo(serie.ultima.slice(0, 7)).toLowerCase()) + '</strong>.</p>' +
          graficaDeuda(serie, ui.grDeuda) + '<p class="seccion">Lo que falta por tarjeta o entidad</p>' + deudaPorAcreedor(cuotas)
          : vacio('No tienes cuotas pendientes. Cuando agregues compras a cuotas o préstamos que debes, aquí verás cómo bajan.')) +
      '</section></div>';
  }

  // ---------- rutas ----------
  // Los préstamos que hiciste y los créditos para otra persona se ven desde Pagos; lo tuyo, desde Deudas.
  function seccionDePlan(id) {
    const p = todos().find((x) => x.plan === id);
    return p && (p.tipo === 'cobro' || p.paraPersona) ? 'pagos' : 'deudas';
  }
  function rutaActual() {
    const partes = (location.hash || '#/hoy').replace(/^#\/?/, '').split('/');
    const [a, b] = partes;
    if (a === 'tarea') return { vista: 'form-tarea', id: b === 'nueva' ? null : decodeURIComponent(b || ''), seccion: 'laboral' };
    if (a === 'cuotas' || a === 'deudas') return { vista: 'cuotas', seccion: 'deudas' };
    if (a === 'me-deben') return { vista: 'me-deben', seccion: 'pagos' };
    if (a === 'creditos' && b === 'pegar') return { vista: 'form-creditos', seccion: 'deudas' };
    if (a === 'agregar') return { vista: 'agregar', seccion: 'pagos' };
    if (a === 'para-otros') return { vista: 'para-otros', seccion: 'pagos' };
    if (a === 'persona' && partes[2] === 'restaurar') return { vista: 'form-restaurar', nombre: decodeURIComponent(b || ''), seccion: 'pagos' };
    if (a === 'persona' && partes[2] === 'pago') return { vista: 'form-dias-pago', nombre: decodeURIComponent(b || ''), seccion: 'pagos' };
    if (a === 'persona') return { vista: 'persona', nombre: decodeURIComponent(b || ''), seccion: 'pagos' };
    if (a === 'salir-deudas') return { vista: 'plan-deudas', seccion: 'deudas' };
    if (a === 'tarjeta' && b === 'nueva') return { vista: 'form-tarjeta', nombre: null, seccion: 'deudas' };
    if (a === 'tarjeta' && partes[2] === 'pegar') return { vista: 'form-lote', nombre: decodeURIComponent(b || ''), seccion: 'deudas' };
    if (a === 'tarjeta' && partes[2] === 'editar') return { vista: 'form-tarjeta', nombre: decodeURIComponent(b || ''), seccion: 'deudas' };
    if (a === 'tarjeta') return { vista: 'tarjeta', nombre: decodeURIComponent(b || ''), seccion: 'deudas' };
    if (a === 'plan' && b === 'nuevo') return { vista: 'form-plan', tipo: ['prestamo', 'deuda', 'otro'].includes(partes[2]) ? partes[2] : 'compra', id: null, vinculo: decodeURIComponent(partes[3] || ''), seccion: ['prestamo', 'otro'].includes(partes[2]) ? 'pagos' : 'deudas' };
    if (a === 'plan' && partes[2] === 'editar') return { vista: 'form-plan', id: decodeURIComponent(b || ''), seccion: seccionDePlan(decodeURIComponent(b || '')) };
    if (a === 'plan') return { vista: 'plan', id: decodeURIComponent(b || ''), seccion: seccionDePlan(decodeURIComponent(b || '')) };
    if (a === 'pago') return { vista: 'form-pago', id: b === 'nuevo' ? null : decodeURIComponent(b || ''), seccion: 'pagos' };
    if (['hoy', 'laboral', 'pagos', 'graficas', 'calendario', 'ajustes'].includes(a)) return { vista: a, seccion: a };
    return { vista: 'hoy', seccion: 'hoy' };
  }

  let ultimaVista = null;
  function render() {
    const r = rutaActual();
    const sinSesion = st.sesion === 'cargando' || st.sesion === 'fuera';
    document.body.classList.toggle('sin-sesion', sinSesion);
    if (sinSesion) {
      $vista.innerHTML = vistaEntrar();
      ultimaVista = null;
      document.title = 'Mis tareas';
      pintarAvisoRed();
      return;
    }
    const enfocado = document.activeElement && document.activeElement.id;
    const selPos = enfocado && document.activeElement.selectionStart;
    const esForm = r.vista.startsWith('form') || r.vista === 'ajustes';
    // No redibujar un formulario abierto cuando llegan datos de la sincronización.
    if (esForm && ultimaVista === location.hash && $vista.querySelector('form')) {
      if (r.vista === 'ajustes') { refrescarCategorias(); refrescarPush(); }
      actualizarMarco(r);
      return;
    }
    const minimoEscrito = ultimaVista === location.hash && document.getElementById('tj-minimo') ? document.getElementById('tj-minimo').value : null;
    let html;
    try {
    switch (r.vista) {
      case 'laboral': html = vistaLaboral(); break;
      case 'pagos': html = vistaPagos(); break;
      case 'calendario': html = vistaCalendario(); break;
      case 'form-tarea': html = vistaFormTarea(r.id); break;
      case 'form-pago': html = vistaFormPago(r.id); break;
      case 'cuotas': html = vistaCuotas(); break;
      case 'me-deben': html = vistaMeDeben(); break;
      case 'para-otros': html = vistaParaOtros(); break;
      case 'agregar': html = vistaAgregar(); break;
      case 'form-creditos': html = vistaPegarCreditos(); break;
      case 'persona': html = vistaPersona(r.nombre); break;
      case 'form-dias-pago': html = vistaFormDiasPago(r.nombre); break;
      case 'form-restaurar': html = vistaRestaurar(r.nombre); break;
      case 'graficas': html = vistaGraficas(); break;
      case 'plan-deudas': html = vistaPlanDeudas(); break;
      case 'tarjeta': html = vistaTarjeta(r.nombre); break;
      case 'form-tarjeta': html = vistaFormTarjeta(r.nombre); break;
      case 'form-lote': html = vistaLote(r.nombre); break;
      case 'plan': html = vistaPlan(r.id); break;
      case 'form-plan': html = vistaFormPlan(r.id, r.tipo, r.vinculo); break;
      case 'ajustes': html = vistaAjustes(); break;
      default: html = vistaHoy();
    }
    } catch (e) {
      // Si una vista falla con algún dato, se muestra un aviso en vez de dejar la pantalla en blanco.
      console.error(e);
      html = '<div class="pagina"><p class="vacio">Algo falló al mostrar esta pantalla. Tus datos están bien.<br><span class="meta">' + h(e && e.message || e) + '</span></p>' +
        '<p style="text-align:center"><a class="btn" href="#/hoy" onclick="setTimeout(function(){location.reload()},50)">Volver a Hoy</a></p></div>';
    }
    $vista.innerHTML = html;
    if (minimoEscrito !== null && document.getElementById('tj-minimo')) document.getElementById('tj-minimo').value = minimoEscrito;
    if (ultimaVista !== location.hash) { window.scrollTo(0, 0); $vista.scrollTop = 0; }
    ultimaVista = location.hash;
    if (enfocado) {
      const el = document.getElementById(enfocado);
      if (el && el.tagName === 'INPUT') { el.focus(); try { el.setSelectionRange(selPos, selPos); } catch (e) { /* tipo sin selección */ } }
    }
    actualizarMarco(r);
    activarKanban();
    if (r.vista === 'form-creditos') mostrarCreditos();
    if (r.vista === 'form-plan') { cuotaAutomatica(); mostrarCalculoIntereses(); mostrarDiferenciaCuotas(); }
    if (r.vista === 'form-lote') mostrarLote();
    if (r.vista === 'form-tarea') pintarListas();
  }

  function actualizarMarco(r) {
    document.body.classList.toggle('en-form', r.vista.startsWith('form') || r.vista === 'ajustes');
    document.querySelectorAll('[data-nav]').forEach((a) => {
      const on = a.getAttribute('data-nav') === r.seccion;
      a.classList.toggle('activo', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    const ind = document.getElementById('estado-conexion');
    if (ind) {
      ind.textContent = !S.conectado() ? 'Modo local' : st.error ? 'Sin sincronizar' : !st.cargado ? 'Cargando…' : st.sinConexion ? 'Sin conexión' + (st.porEnviar ? ' · ' + st.porEnviar + ' por enviar' : '') : st.pendientes ? 'Enviando cambios…' : 'Sincronizado';
      ind.className = 'estado-conexion ' + (!S.conectado() || !st.cargado || st.sinConexion || st.pendientes ? 'local' : st.error ? 'error' : 'ok');
    }
    pintarAvisoRed();
    const es = $vista.querySelector('.estado-sync');
    if (es) { es.textContent = textoEstadoSync(); es.classList.toggle('t-urgente', !!(st.error && S.conectado())); }
    const titulos = { hoy: 'Hoy', laboral: 'Laboral', pagos: 'Pagos', calendario: 'Calendario', ajustes: 'Ajustes', 'form-tarea': 'Tarea', 'form-pago': 'Pago', cuotas: 'Deudas', graficas: 'Gráficas', 'plan-deudas': 'Plan de préstamos', plan: 'Cuotas', 'form-plan': 'Cuotas', tarjeta: 'Tarjeta', 'form-tarjeta': 'Tarjeta', 'form-lote': 'Pegar compras' };
    document.title = (titulos[r.vista] || 'Hoy') + ' · Mis tareas';
  }

  // ---------- eventos ----------
  $vista.addEventListener('click', (e) => {
    const el = e.target.closest('[data-accion]');
    if (!el) return;
    const acc = el.getAttribute('data-accion');
    const id = el.getAttribute('data-id');
    const valor = el.getAttribute('data-valor');
    switch (acc) {
      case 'editar-tarea': location.hash = '#/tarea/' + encodeURIComponent(id); break;
      case 'ver-plan': location.hash = '#/plan/' + encodeURIComponent(id); break;
      case 'metodo-deudas': S.guardarCfg({ planDeudas: Object.assign(cfgDeudas(), { metodo: valor === 'bola' ? 'bola' : 'avalancha' }) }); break;
      case 'abrir-pdf': cargarExtracto(null, document.getElementById('lt-clave').value); break;
      case 'ver-tarjeta': location.hash = '#/tarjeta/' + encodeURIComponent(valor); break;
      case 'mes-tj': { const [a2, m2] = el.getAttribute('data-mes').split('-').map(Number); const d = new Date(a2, m2 - 1 + Number(valor), 1); ui.tjMes = { nombre: id, mes: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') }; render(); break; }
      case 'compra-tj': ui.tjPre = valor; location.hash = '#/plan/nuevo/compra'; break;
      case 'quitar-cuadre': { const fd = new FormData(); fd.set('tarjeta', valor); fd.set('disponible', ''); guardarCuadre(fd); break; }
      case 'borrar-tj': if (confirmarBorrado(el)) { S.guardarTarjetas(tjConfig().filter((t) => !mismaTj(t.nombre, valor))); volverTras('#/deudas', '#/tarjeta/' + encodeURIComponent(valor)); toast('Cupo quitado'); } break;
      case 'borrar-plan': if (confirmarBorrado(el)) {
        todos().filter((x) => x.vinculo === id).forEach((x) => S.upsert('pago', Object.assign({}, x, { vinculo: '' })));
        cuotasDe(id).forEach((x) => S.eliminar('pago', x.id)); volverTras('#/deudas', '#/plan/' + encodeURIComponent(id)); toast('Eliminado'); } break;
      case 'editar-pago': location.hash = '#/pago/' + encodeURIComponent(id); break;
      case 'pagado': {
        const p = todos().find((x) => x.id === id);
        if (p && p.variable) pedirValorReal(p); else marcarPagado(id);
        break;
      }
      case 'postergar': postergar(String(valor).split(',').filter(Boolean), el.getAttribute('data-nombre') || 'Pago'); break;
      case 'quitar-postergado': quitarPostergado(id); volverTras('#/pagos'); break;
      case 'pagado-grupo': marcarPagadoGrupo(String(valor).split(',').filter(Boolean), el.getAttribute('data-nombre') || 'Pago'); break;
      case 'ver-grupo': ui.entAbiertas[valor] = !ui.entAbiertas[valor]; render(); break;
      case 'avisos': ui.verAvisos = !ui.verAvisos; render(); break;
      case 'filtro': ui.laboralFiltro = valor; render(); break;
      case 'buscar': ui.buscando = !ui.buscando; if (!ui.buscando) ui.busqueda = ''; render(); if (ui.buscando) { const b = document.getElementById('buscar'); if (b) b.focus(); } break;
      case 'filtro-cat': ui.pagosCat = valor || ''; render(); break;
      case 'desmarcar-cuota': {
        const c = todos().find((x) => x.id === id);
        if (c && c.pagado) { S.upsert('pago', Object.assign({}, c, { pagado: false, pagadoEl: '' })); toast('Desmarcada la cuota ' + c.cuota, { texto: 'Deshacer', fn: () => S.upsert('pago', c) }); }
        break;
      }
      case 'repone-igual': {
        const p = cuotasDe(id)[0];
        if (crearEspejo(id)) toast('Listo: te paga lo mismo, en las mismas fechas' + (p && diasPagoDe(p.paraPersona) ? '. Si te paga en sus días de pago, cámbialo en su página' : ''));
        break;
      }
      case 'plan-a-dias': { const n = moverCuotasADiasPago(valor, id); toast(n ? n + (n === 1 ? ' cuota pasó' : ' cuotas pasaron') + ' a sus días de pago' : 'Ya está en sus días de pago'); break; }
      case 'deshacer-fechas': { const n = deshacerFechas(id); toast(n ? n + (n === 1 ? ' cuota volvió' : ' cuotas volvieron') + ' a la fecha que tenía' + (n === 1 ? '' : 'n') : 'No hay nada que deshacer'); break; }
      case 'plan-a-entidad': { const n = cuotasAFechasEntidad(id); toast(n ? n + (n === 1 ? ' cuota volvió' : ' cuotas volvieron') + ' a las fechas de la entidad' : 'Ya está en las fechas de la entidad'); break; }
      case 'quitar-dias-pago':
        S.guardarPersonasPago(personasPagoCfg().filter((x) => clavePersona(x.nombre) !== clavePersona(valor)));
        volverTras('#/persona/' + encodeURIComponent(valor));
        toast('Listo: sin días de pago anotados. Las cuotas no cambian.');
        break;
      case 'compartir-persona': compartirPersona(valor, false); break;
      case 'copiar-persona': compartirPersona(valor, true); break;
      case 'copiar-ref': copiarReferencia(valor); break;
      case 'buscar-pagos': ui.pagosBuscando = !ui.pagosBuscando; if (!ui.pagosBuscando) { ui.pagosBusqueda = ''; ui.pagosEstado = ''; } render(); if (ui.pagosBuscando) { const b = document.getElementById('buscar-pagos'); if (b) b.focus(); } break;
      case 'estado-pagos': ui.pagosEstado = ui.pagosEstado === valor ? '' : valor; render(); break;
      case 'limpiar-pagos': ui.pagosBusqueda = ''; ui.pagosEstado = ''; ui.pagosCat = ''; render(); break;
      case 'limpiar-laboral': ui.busqueda = ''; ui.temaFiltro = ''; ui.prioFiltro = ''; render(); break;
      case 'excel-pagos': exportarExcel('pagos'); break;
      case 'excel-tareas': exportarExcel('tareas'); break;
      case 'excel': exportarExcel(); break;
      case 'gr-rango': ui.grRango = Number(valor) || 6; render(); break;
      case 'gr-mes': ui.grMes = valor; ui.grCatTodo = false; render(); break;
      case 'gr-cat': ui.grCatTodo = !!valor; render(); break;
      case 'gr-deuda': ui.grDeuda = Number(valor); render(); break;
      case 'cat-agregar': agregarCategoria(); break;
      case 'cat-borrar': if (confirmarBorrado(el)) borrarCategoria(valor); break;
      case 'cat-subir': moverCategoria(valor, -1); break;
      case 'cat-bajar': moverCategoria(valor, 1); break;
      case 'mes-pagos': { const d = new Date(ui.pagosMes.a, ui.pagosMes.m + Number(valor), 1); ui.pagosMes = { a: d.getFullYear(), m: d.getMonth() }; render(); break; }
      case 'mes-cal': { const d = new Date(ui.calMes.a, ui.calMes.m + Number(valor), 1); ui.calMes = { a: d.getFullYear(), m: d.getMonth() }; render(); break; }
      case 'cal-hoy': { const d = new Date(); ui.calMes = { a: d.getFullYear(), m: d.getMonth() }; ui.calDia = F.hoyIso(); render(); break; }
      case 'dia': { ui.calDia = valor; const d = F.aFecha(valor); if (d.getMonth() !== ui.calMes.m) ui.calMes = { a: d.getFullYear(), m: d.getMonth() }; render(); break; }
      case 'usar-tema': { const i = document.getElementById('t-tema'); i.value = valor; el.parentNode.querySelectorAll('.chip').forEach((c) => c.classList.toggle('activo', c === el)); break; }
      case 'borrar-tarea': if (confirmarBorrado(el)) { S.eliminar('tarea', id); volverTras('#/laboral'); toast('Tarea eliminada'); } break;
      case 'borrar-pago': if (confirmarBorrado(el)) { borrarPago(id); volverTras('#/pagos'); } break;
      case 'sub-agregar': agregarSubtarea(); break;
      case 'sub-borrar': borrador.subtareas = borrador.subtareas.filter((x) => x.id !== valor); guardarListas(); break;
      case 'sg-agregar': agregarSeguimiento(); break;
      case 'sg-borrar': if (confirmarBorrado(el, '')) { borrador.seguimientos = borrador.seguimientos.filter((x) => x.id !== valor); guardarListas(); } break;
      case 'entrar': S.entrar(); break;
      case 'salir': S.salir().then(() => toast('Sesión cerrada')); break;
      case 'pasar-datos': el.disabled = true; S.pasarDatosDelDispositivo().finally(() => { el.disabled = false; }); break;
      case 'exportar': exportar(); break;
      case 'instalar': if (eventoInstalar) { eventoInstalar.prompt(); eventoInstalar = null; } break;
      case 'push-activar': case 'push-desactivar': case 'push-probar': accionPush(acc); break;
      default: break;
    }
  });

  // Borrado en dos toques (sin ventanas emergentes del navegador).
  function confirmarBorrado(el) {
    if (el.dataset.confirmar === '1') return true;
    const antes = el.innerHTML;
    el.dataset.confirmar = '1';
    el.classList.add('confirmando');
    el.textContent = el.classList.contains('btn-x') ? '¿Borrar?' : '¿Seguro? Toca otra vez';
    setTimeout(() => { if (el.isConnected) { el.dataset.confirmar = ''; el.classList.remove('confirmando'); el.innerHTML = antes; } }, 4000);
    return false;
  }

  $vista.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'buscar') { ui.busqueda = t.value; render(); }
    if (t.id === 'buscar-pagos') { ui.pagosBusqueda = t.value; render(); }
    if (t.dataset && t.dataset.dinero) {
      const n = F.leerMonto(t.value);
      t.value = n ? n.toLocaleString('es-CO').replace(/,/g, '.') : '';
    }
    if (t.id === 'pd-extra') S.guardarCfg({ planDeudas: Object.assign(cfgDeudas(), { extra: F.leerMonto(t.value) }) });
    if (t.id === 'pl-quien' && t.form && t.form.elements.tipo.value === 'prestamo') {
      const fr = document.getElementById('pl-frec');
      if (fr) { const antes = fr.value; fr.innerHTML = opcionesFrecuencia(antes === 'mensual' && diasPagoDe(t.value) ? 'persona' : antes, t.value, t.form.elements.vinculo.value); if (fr.value !== antes) rehacerFilasCuotas(); }
    }
    if (t.id === 'pl-quien') {
      const sel = document.getElementById('pl-cupo');
      const tj = nombresTarjetas().find((n) => mismaTj(n, t.value));
      if (sel && !sel.dataset.tocado) sel.value = tj || '';
    }
    if (t.id === 'pl-cupo') t.dataset.tocado = '1';
    if (t.id === 'pl-cuota') { if (F.leerMonto(t.value)) t.dataset.manual = '1'; else delete t.dataset.manual; }
    if (t.closest && t.closest('#form-plan')) { cuotaAutomatica(); mostrarCalculoIntereses(); mostrarDiferenciaCuotas(); }
    if (t.closest && t.closest('#form-lote')) mostrarLote();
    if (t.id === 'rs-txt') mostrarRestaurar();
    if (t.closest && t.closest('#form-creditos')) mostrarCreditos();
    if (t.id === 'p-monto') {
      const n = F.leerMonto(t.value);
      t.value = n ? n.toLocaleString('es-CO').replace(/,/g, '.') : '';
      mostrarPreguntaValor();
    }
  });

  // Recuerda qué grupos de compras están abiertos para que no se cierren al pagar una cuota.
  $vista.addEventListener('toggle', (e) => {
    const g = e.target.dataset && e.target.dataset.grupo;
    if (g) { if (e.target.open) ui.gruposAbiertos.add(g); else ui.gruposAbiertos.delete(g); }
  }, true);
  $vista.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'tema-filtro') { ui.temaFiltro = t.value; render(); }
    if (t.id === 'prio-filtro') { ui.prioFiltro = t.value; render(); }
    if (t.id === 'cat-buscar') { ui.pagosCat = t.value; render(); }
    if (t.name === 'tema-app' && window.temaApp) window.temaApp.elegir(t.value);
    if (t.dataset && t.dataset.cat) renombrarCategoria(t.dataset.cat, t.value);
    if (t.type === 'radio' && t.closest('.segmentado')) {
      t.closest('.segmentado').querySelectorAll('.seg').forEach((l) => {
        const on = l.querySelector('input').checked;
        l.className = 'seg' + (on ? ' activo' + (t.name === 'prioridad' ? ' prio-' + l.querySelector('input').value : '') : '');
      });
    }
    if (t.id === 't-entrega') document.getElementById('t-entrega-ayuda').textContent = textoEnDias(t.value);
    if (t.id === 'p-var') { t.dataset.tocado = '1'; etiquetaMonto(); mostrarPreguntaValor(); }
    // Los servicios (luz, agua, gas…) cambian de valor cada mes: en un pago nuevo se activa "Valor variable".
    if (t.name === 'categoria' && t.closest('#form-pago')) {
      const f = t.form, v = document.getElementById('p-var');
      if (v && !f.elements.id.value && !v.dataset.tocado && E.clave(t.value) === E.clave('Servicios')) { v.checked = true; etiquetaMonto(); }
    }
    if (t.name === 'frecPago') {
      const mes = t.value === 'mes';
      document.getElementById('dp-2-grupo').hidden = mes;
      document.getElementById('dp-1-lbl').textContent = mes ? 'Día del mes' : 'Primera quincena';
    }
    if (t.id === 'p-rec') document.getElementById('p-hasta-grupo').hidden = !t.checked;
    if (t.id === 'pl-n' || t.id === 'pl-frec') { rehacerFilasCuotas(); mostrarDiferenciaCuotas(); }
    if (t.name === 'clase') {
      const esDeuda = t.value === 'deuda';
      document.getElementById('pl-nombre-opc').hidden = !esDeuda;
    }
    if (t.dataset && t.dataset.int) mostrarCalculoIntereses();
    if (t.id === 'pl-fecha') rehacerFilasCuotas('primera');
    if (t.id === 'p-fecha' && t.value) document.getElementById('p-rec-ayuda').textContent = 'El día ' + F.aFecha(t.value).getDate() + ' de cada mes';
    if (t.id === 'importar' && t.files && t.files[0]) importar(t.files[0]);
    if (t.id === 'lt-archivo' && t.files && t.files[0]) cargarExtracto(t.files[0]);
    if (t.dataset && t.dataset.sub && borrador) {
      const x = borrador.subtareas.find((s) => s.id === t.dataset.sub);
      if (x) { x.hecha = t.checked; guardarListas(); }
    }
  });

  // Enter en "Agregar subactividad" agrega en vez de enviar el formulario.
  $vista.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    if (e.target.id === 'sub-nueva') { e.preventDefault(); agregarSubtarea(); }
    if (e.target.id === 'cat-nueva') { e.preventDefault(); agregarCategoria(); }
    if (e.target.dataset && e.target.dataset.cat) { e.preventDefault(); e.target.blur(); }
    if (e.target.id === 'sg-texto' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); agregarSeguimiento(); }
  });

  $vista.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const err = f.querySelector('.error-form');
    const fd = new FormData(f);
    // Ojo: f.id devolvería el campo oculto name="id"; por eso usamos getAttribute.
    const formId = f.getAttribute('id');
    if (formId === 'form-tarea') {
      const titulo = String(fd.get('titulo') || '').trim();
      const entrega = fd.get('entrega');
      if (!titulo) { err.textContent = 'Escribe un título.'; f.titulo.focus(); return; }
      if (!entrega) { err.textContent = 'Elige la fecha de entrega.'; f.entrega.focus(); return; }
      const id = fd.get('id');
      const previa = id ? tareas().find((t) => t.id === id) : null;
      const estado = fd.get('estado') || 'pendiente';
      const t = Object.assign({}, previa || {}, {
        id: id || S.nuevoId(), titulo, tema: String(fd.get('tema') || '').trim(),
        inicio: fd.get('inicio') || F.hoyIso(), entrega, prioridad: fd.get('prioridad') || 'media', estado,
        avisar: !!fd.get('avisar'), notas: String(fd.get('notas') || '').trim(),
        subtareas: borrador ? borrador.subtareas : listaDe(previa && previa.subtareas),
        seguimientos: borrador ? borrador.seguimientos : listaDe(previa && previa.seguimientos),
      });
      // Si quedó texto escrito sin tocar "Agregar", no lo perdemos.
      const pendienteSub = document.getElementById('sub-nueva').value.trim();
      if (pendienteSub) t.subtareas = t.subtareas.concat([{ id: S.nuevoId(), texto: pendienteSub, hecha: false }]);
      const pendienteSg = document.getElementById('sg-texto').value.trim();
      if (pendienteSg) t.seguimientos = t.seguimientos.concat([{ id: S.nuevoId(), fecha: document.getElementById('sg-fecha').value || F.hoyIso(), texto: pendienteSg, creado: new Date().toISOString() }]);
      if (estado === 'hecha' && !(previa && previa.estado === 'hecha')) t.hechaEl = F.hoyIso();
      if (estado !== 'hecha') t.hechaEl = '';
      S.upsert('tarea', t);
      volverTras('#/laboral');
      toast(previa ? 'Tarea actualizada' : 'Tarea creada');
    } else if (formId === 'form-pago') {
      const monto = F.leerMonto(fd.get('monto'));
      const concepto = String(fd.get('concepto') || '').trim();
      const fecha = fd.get('fecha');
      const variable = !!fd.get('variable');
      if (!monto && !variable) { err.textContent = 'Escribe el monto (o activa "Valor variable" si cambia cada mes).'; f.monto.focus(); return; }
      if (!concepto) { err.textContent = 'Escribe el concepto.'; f.concepto.focus(); return; }
      if (!fecha) { err.textContent = 'Elige la fecha límite.'; f.fecha.focus(); return; }
      const fechaCargo = fd.get('fechaCargo') || '';
      if (fechaCargo && fechaCargo > fecha) { err.textContent = 'La fecha de cargo debe ser antes de la fecha límite.'; f.fechaCargo.focus(); return; }
      const recurrente = !!fd.get('recurrente');
      const hasta = recurrente ? String(fd.get('hasta') || '').trim() : '';
      if (hasta && !/^\d{4}-\d{2}$/.test(hasta)) { err.textContent = 'Escribe el mes final como AAAA-MM (ej.: 2027-06).'; f.hasta.focus(); return; }
      const id = fd.get('id');
      const previo = id ? pagos().find((p) => p.id === id) : null;
      // Si estaba postergado y no le cambiaste la fecha, sigue postergado (su mes y su día son los de antes).
      const postergadoDe = previo && previo.postergadoDe && fecha === previo.fecha ? previo.postergadoDe : '';
      const base = postergadoDe || fecha;
      if (hasta && hasta < base.slice(0, 7)) { err.textContent = 'El mes final no puede ser antes de este pago.'; f.hasta.focus(); return; }
      const pagado = previo ? !!fd.get('pagado') : false;
      const p = Object.assign({}, previo || {}, {
        id: id || S.nuevoId(), concepto, monto, fecha, recurrente, hasta,
        dia: F.aFecha(base).getDate(), avisos: fd.getAll('aviso').join(','), pagado,
        categoria: String(fd.get('categoria') || 'Otros'),
        pagadoEl: pagado ? ((previo && previo.pagadoEl) || F.hoyIso()) : '',
        fechaCargo, diaCargo: fechaCargo ? F.aFecha(fechaCargo).getDate() : 0, variable,
        referencia: String(fd.get('referencia') || '').trim(),
      });
      if (postergadoDe) p.postergadoDe = postergadoDe; else delete p.postergadoDe;
      if (!p.serie) p.serie = p.id;
      // Valor fijo del pago mensual: cambia solo si el nuevo valor es "de aquí en adelante".
      const cambioValor = previo && monto !== Number(previo.monto);
      if (!previo || p.variable) p.montoBase = monto;
      else if (cambioValor && (fd.get('aplicar') === 'solo' || previo.pagado || !p.recurrente)) p.montoBase = Number(previo.montoBase) || Number(previo.monto);
      else if (cambioValor) {
        p.montoBase = monto;
        // Los meses siguientes que ya existen y no se han pagado también toman el nuevo valor.
        pagos().filter((x) => x.id !== p.id && (x.serie || x.id) === p.serie && !x.pagado && fechaBase(x) > fechaBase(p))
          .forEach((x) => S.upsert('pago', Object.assign({}, x, { monto, montoBase: monto })));
      }
      if (previo && !previo.pagado && pagado) {
        // Usa la misma lógica del botón "Pagado" para crear el próximo mes.
        S.upsert('pago', Object.assign({}, p, { pagado: false, pagadoEl: '' }));
        marcarPagado(p.id);
      } else {
        S.upsert('pago', p);
        toast(previo ? 'Pago actualizado' : 'Pago creado');
      }
      // Después de guardar este mes (que es la plantilla), para que no se vuelvan a crear los que se borran.
      if (previo && R.esMensual(p) && (previo.recurrente || p.recurrente)) actualizarMesesSiguientes(p);
      volverTras('#/pagos');
    } else if (formId === 'form-plan') {
      guardarPlan(f, fd, err);
    } else if (formId === 'form-restaurar') {
      guardarRestaurar(f, fd, err);
    } else if (formId === 'form-dias-pago') {
      guardarDiasPago(f, fd, err);
    } else if (formId === 'form-tarjeta') {
      guardarTarjeta(f, fd, err);
    } else if (formId === 'form-creditos') {
      guardarCreditos(f, fd, err);
    } else if (formId === 'form-lote') {
      guardarLote(f, fd, err);
    } else if (formId === 'form-minimo') {
      guardarMinimo(fd);
    } else if (formId === 'form-cuadre') {
      guardarCuadre(fd);
    } else if (formId === 'form-ajustes') {
      const q = [Number(fd.get('q1')), Number(fd.get('q2'))].filter((x) => x >= 1 && x <= 31);
      if (Number(fd.get('q1')) && !q.includes(Number(fd.get('q1')))) { err.textContent = 'La quincena debe ser un día entre 1 y 31.'; return; }
      if (Number(fd.get('q2')) && !q.includes(Number(fd.get('q2')))) { err.textContent = 'La quincena debe ser un día entre 1 y 31.'; return; }
      const dias = Array.from(new Set(q)).sort((a, b) => a - b);
      if (dias.join() !== diasQ().join()) S.guardarQuincenas(dias.length ? dias : [15, 30]);
      S.guardarCfg({ nombre: String(fd.get('nombre') || '').trim() });
      toast('Guardado');
    }
  });

  function exportar() {
    const blob = new Blob([JSON.stringify(Object.assign({}, st.datos, { tarjetas: tjConfig(), personasPago: personasPagoCfg() }), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'mis-tareas-' + F.hoyIso() + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  // ---------- Exportar a Excel ----------
  const siNo = (v) => (v ? 'Sí' : 'No');
  function estadoPago(p) {
    if (p.pagado) return p.tipo === 'cobro' ? 'Recibido' : 'Pagado';
    if (p.fecha && F.diasHasta(p.fecha) < 0) return 'Vencido';
    return p.tipo === 'cobro' ? 'Por recibir' : 'Por pagar';
  }
  function hojaTareas(l) {
    return {
      nombre: 'Tareas',
      columnas: [{ t: 'Tarea', ancho: 36 }, { t: 'Tema o cliente', ancho: 20 }, { t: 'Estado', ancho: 12 }, { t: 'Prioridad', ancho: 11 },
        { t: 'Inicio', tipo: 'fecha', ancho: 12 }, { t: 'Entrega', tipo: 'fecha', ancho: 12 }, { t: 'Terminada el', tipo: 'fecha', ancho: 13 },
        { t: 'Subactividades hechas', ancho: 12 }, { t: 'Subactividades', ancho: 40 }, { t: 'Último seguimiento', ancho: 40 }, { t: 'Notas', ancho: 40 }],
      filas: l.slice().sort(porFecha('entrega')).map((t) => {
        const a = avanceSub(t), u = ultimoSeguimiento(t);
        return [t.titulo, t.tema, ESTADO[t.estado] || t.estado, ({ alta: 'Alta', media: 'Media', baja: 'Baja' })[t.prioridad] || '', t.inicio, t.entrega,
          t.estado === 'hecha' ? t.hechaEl || '' : '', a.total ? a.hechas + ' de ' + a.total : '',
          listaDe(t.subtareas).map((x) => (x.hecha ? '✓ ' : '• ') + x.texto).join('\n'),
          u ? F.aTextoUsuario(u.fecha) + ': ' + u.texto : '', t.notas];
      }),
    };
  }
  function hojaPagos(l, nombre) {
    return {
      nombre: nombre || 'Pagos',
      columnas: [{ t: 'Concepto', ancho: 34 }, { t: 'Categoría', ancho: 16 }, { t: 'Valor', tipo: 'dinero', ancho: 14 }, { t: 'Fecha límite', tipo: 'fecha', ancho: 13 },
        { t: 'Estado', ancho: 11 }, { t: 'Pagado el', tipo: 'fecha', ancho: 12 }, { t: 'Cuota', ancho: 9 }, { t: 'Tarjeta, entidad o persona', ancho: 24 },
        { t: 'Tipo', ancho: 20 }, { t: 'Mensual', ancho: 9 }, { t: 'Valor variable', ancho: 9 }, { t: 'Referencia', ancho: 18 }, { t: 'Notas', ancho: 30 }],
      filas: l.slice().sort(porFecha('fecha')).map((p) => [
        p.plan ? p.planNombre : p.concepto, p.tipo === 'cobro' ? '' : catDe(p), Math.round(Number(p.monto) || 0), p.fecha, estadoPago(p), p.pagado ? p.pagadoEl || '' : '',
        p.plan ? p.cuota + ' de ' + p.cuotas : '', p.contraparte || '',
        p.tipo === 'cobro' ? 'Préstamo que hiciste' : p.planTipo === 'deuda' ? 'Préstamo que debes' : p.plan ? 'Compra a cuotas' : 'Pago',
        siNo(p.recurrente), siNo(p.variable), p.referencia || '', p.notas]),
    };
  }
  function hojaPlanes() {
    const l = planes('compra').concat(planes('deuda'), planes('prestamo'));
    const tipoTxt = { compra: 'Compra a cuotas', deuda: 'Préstamo que debes', prestamo: 'Préstamo que hiciste' };
    return {
      nombre: 'Cuotas y préstamos',
      columnas: [{ t: 'Nombre', ancho: 34 }, { t: 'Tipo', ancho: 20 }, { t: 'Tarjeta, entidad o persona', ancho: 24 }, { t: 'Cuotas pagadas', tipo: 'numero', ancho: 10 },
        { t: 'Cuotas en total', tipo: 'numero', ancho: 10 }, { t: 'Valor total', tipo: 'dinero', ancho: 14 }, { t: 'Falta por pagar', tipo: 'dinero', ancho: 14 },
        { t: 'Próxima cuota', tipo: 'fecha', ancho: 13 }, { t: 'Valor próxima', tipo: 'dinero', ancho: 14 }],
      filas: l.map((x) => [nombreSinFecha(x) || x.nombre, tipoTxt[x.tipo] || '', x.contraparte || '', x.pagadas, x.cuotas, Math.round(x.total || 0),
        Math.round(x.falta || 0), x.proxima ? x.proxima.fecha : '', x.proxima ? Math.round(Number(x.proxima.monto) || 0) : '']),
    };
  }
  function hojaTarjetas() {
    return {
      nombre: 'Tarjetas y cupos',
      columnas: [{ t: 'Nombre', ancho: 24 }, { t: 'Cupo', tipo: 'dinero', ancho: 14 }, { t: 'Día de corte', tipo: 'numero', ancho: 11 },
        { t: 'Día de pago', tipo: 'numero', ancho: 11 }, { t: 'Tasa E.A. (%)', ancho: 12 }],
      filas: tjConfig().map((t) => [t.nombre, Number(t.cupo) || '', t.diaCorte || '', t.diaPago || '', t.tasaEA ? String(t.tasaEA).replace('.', ',') : '']),
    };
  }
  function exportarExcel(que) {
    if (!window.Excel) { toast('No se pudo cargar el exportador. Recarga la app.'); return; }
    let hojas, nombre;
    if (que === 'pagos') {
      const l = resultadosPagos();
      hojas = [hojaPagos(l, 'Pagos filtrados')];
      nombre = 'pagos-filtrados';
    } else if (que === 'tareas') {
      hojas = [hojaTareas(filtrarBusqueda(tareas()))];
      nombre = hayFiltroLaboral() ? 'tareas-filtradas' : 'tareas';
    } else {
      hojas = [hojaTareas(tareas()), hojaPagos(pagos()), hojaPagos(cobros(), 'Te deben'), hojaPlanes()];
      if (tjConfig().length) hojas.push(hojaTarjetas());
      nombre = 'mis-tareas';
    }
    try {
      window.Excel.descargar(nombre + '-' + F.hoyIso() + '.xlsx', hojas);
      toast('Archivo de Excel descargado');
    } catch (e) { toast('No se pudo crear el archivo: ' + e.message); }
  }

  function importar(archivo) {
    const lector = new FileReader();
    lector.onload = () => {
      try {
        const d = JSON.parse(lector.result);
        if (!Array.isArray(d.tareas) || !Array.isArray(d.pagos)) throw new Error('formato');
        if (Array.isArray(d.tarjetas)) S.guardarTarjetas(d.tarjetas);
        if (Array.isArray(d.personasPago)) S.guardarPersonasPago(d.personasPago);
        S.reemplazarTodo(d)
          .then(() => toast('Copia restaurada: ' + d.tareas.length + ' tareas y ' + d.pagos.length + ' pagos'))
          .catch((e) => toast('No se pudo restaurar: ' + e.message));
      } catch (e) { toast('Ese archivo no es una copia válida'); }
    };
    lector.readAsText(archivo);
  }

  // Arrastrar y soltar en el tablero (escritorio).
  function activarKanban() {
    const tablero = $vista.querySelector('.kanban');
    if (!tablero) return;
    let arrastrando = null;
    tablero.querySelectorAll('.tk').forEach((tk) => {
      tk.addEventListener('dragstart', (e) => { arrastrando = tk.dataset.id; tk.classList.add('arrastrando'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', arrastrando); });
      tk.addEventListener('dragend', () => { tk.classList.remove('arrastrando'); tablero.querySelectorAll('.sobre').forEach((c) => c.classList.remove('sobre')); });
    });
    tablero.querySelectorAll('.columna-k').forEach((col) => {
      col.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; col.classList.add('sobre'); });
      col.addEventListener('dragleave', (e) => { if (!col.contains(e.relatedTarget)) col.classList.remove('sobre'); });
      col.addEventListener('drop', (e) => {
        e.preventDefault();
        col.classList.remove('sobre');
        const id = e.dataTransfer.getData('text/plain') || arrastrando;
        if (id) cambiarEstadoTarea(id, col.dataset.estado);
      });
    });
  }

  // ---------- arranque ----------
  window.addEventListener('hashchange', () => { anotarPaso(); ui.verAvisos = false; render(); });
  // "Cancelar" y "Volver" regresan un solo paso (a donde venías), no al menú.
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[data-atras]');
    if (!a || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    atras(a.getAttribute('href'));
  });
  escritorio.addEventListener('change', render);
  // Si se crean pagos mensuales, el guardado ya vuelve a dibujar la pantalla.
  const alCambiarDatos = () => { if (!crearRecurrentes() && !revisarAjustesTj()) render(); };
  S.alCambiar(alCambiarDatos);
  S.alMensaje((m) => toast(m));
  // Al volver a la app, redibuja (p. ej. cambia "hoy" si pasó la medianoche).
  document.addEventListener('visibilitychange', () => { if (!document.hidden) alCambiarDatos(); });
  alCambiarDatos();

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('./sw.js').catch(() => { /* sin modo sin conexión */ });
  }
})();
