# Mis tareas

App personal para organizar **tareas laborales** y **pagos del mes** (Colombia, COP), con avisos
por correo 3 días antes, 1 día antes y el mismo día.

- **App web instalable (PWA)** en HTML, CSS y JavaScript, sin dependencias. Se publica con GitHub Pages.
- **Firebase (plan gratuito):** entras con tu cuenta de Google y **Firestore** guarda los datos y los
  sincroniza al instante entre el celular, la tablet y el PC. Funciona sin conexión: puedes ver, crear y marcar
  tareas y pagos sin señal; arriba sale "Sin conexión · N cambios por enviar" y todo se sube solo al volver la red.
  (Hay que abrir la app con internet al menos una vez en cada dispositivo.)
- **Google Apps Script** lee Firestore cada mañana y envía el correo de avisos (8 a. m. Bogotá);
  además copia los datos a una Hoja de Google como respaldo. Opcionalmente crea eventos en Google Calendar.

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
js/firebase-config.js Datos del proyecto de Firebase (se pegan una vez)
js/fechas.js          Fechas, dinero y urgencia
js/store.js           Inicio de sesión con Google, Firestore y paso de datos locales
js/app.js             Pantallas y acciones
sw.js                 Funciona sin conexión
manifest.webmanifest  Datos para instalarla
firestore.rules       Reglas de seguridad: cada cuenta solo ve sus datos
apps-script/Code.gs   Correo diario leyendo Firestore, copia en la Hoja y Calendar
pruebas/              Pruebas de la lógica de avisos (node pruebas/avisos.test.js)
```

## Probar en el PC sin Google

```
python3 -m http.server 8000
```

y abre http://localhost:8000. Mientras `js/firebase-config.js` diga `PEGA_AQUI`, la app funciona en
**modo local** (los datos quedan solo en ese navegador). Con Firebase configurado también se puede
entrar desde `localhost` (Firebase lo autoriza de entrada).
