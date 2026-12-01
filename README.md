# Mis tareas

App personal para organizar **tareas laborales** y **pagos del mes** (Colombia, COP), con avisos
por correo 3 días antes, 1 día antes y el mismo día.

- **App web instalable (PWA)** en HTML, CSS y JavaScript, sin dependencias. Se publica con GitHub Pages.
- **Google Apps Script + Google Sheets** guarda los datos (el celular y el PC ven lo mismo) y envía
  el correo diario con Gmail. Opcionalmente crea eventos en Google Calendar.

👉 **Para ponerla a funcionar, sigue la [guía paso a paso](GUIA.md).**

## Pantallas

- **Hoy:** lo que vence hoy y mañana, resumen de la semana y de los pagos del mes.
- **Laboral:** tareas con título, tema o cliente, fecha de inicio (automática), fecha de entrega,
  prioridad y estado, más **subactividades** (lista para marcar con su avance) y **seguimientos**
  (notas fechadas de avances, llamadas o acuerdos). En el PC es un tablero Pendiente / En curso / Hecha donde se arrastran las tarjetas.
- **Pagos:** concepto, monto, fecha, si se repite cada mes y botón **Pagado** (crea el del mes siguiente).
- **Calendario:** todo en un mes, con colores por urgencia.

Colores: rojo = vencido u hoy, naranja = 1 a 3 días, azul = con tiempo, verde = hecho o pagado.

## Estructura

```
index.html            Página de la app
css/app.css           Estilos
js/fechas.js          Fechas, dinero y urgencia
js/store.js           Datos locales y sincronización con Apps Script
js/app.js             Pantallas y acciones
sw.js                 Funciona sin conexión
manifest.webmanifest  Datos para instalarla
apps-script/Code.gs   Servidor en Google (API, correo diario, Calendar)
pruebas/              Pruebas de la lógica de avisos (node pruebas/avisos.test.js)
```

## Probar en el PC sin Google

```
python3 -m http.server 8000
```

y abre http://localhost:8000. Sin URL en Ajustes la app funciona en **modo local** (los datos
quedan solo en ese navegador).
