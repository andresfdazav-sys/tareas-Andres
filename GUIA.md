# Guía para activar Mis tareas con Firebase

Con esta versión ya **no hay que copiar URL ni claves en cada dispositivo**. Entras con tu
cuenta de Google y listo: el celular, la tablet y el PC ven lo mismo, al instante, y la app
sigue funcionando sin internet (los cambios se envían solos cuando vuelve la señal).

Todo es **gratis** (plan Spark de Firebase, sin tarjeta de crédito). Toma unos 20 minutos y
se hace **una sola vez**.

Lo que vas a hacer:

1. Crear el proyecto en Firebase.
2. Registrar la app web y copiar sus datos.
3. Activar el inicio de sesión con Google.
4. Crear la base de datos (Firestore) y pegar las reglas de seguridad.
5. Poner los datos de Firebase en la app (una sola vez, en GitHub).
6. Entrar en cada dispositivo (empieza por la tablet que tiene el arriendo guardado).
7. Activar el correo diario de las 8 a. m.

> 💡 Usa **la misma cuenta de Google** en todos los pasos (Firebase, Apps Script y para entrar a la app).

---

## 1. Crear el proyecto en Firebase

1. Entra a **https://console.firebase.google.com** con tu cuenta de Google.
2. Toca **Crear un proyecto** (o **Agregar proyecto**).
3. Nombre: `Mis tareas`. Acepta las condiciones y toca **Continuar**.
4. Cuando pregunte por **Google Analytics**, desactívalo (no hace falta) y toca **Crear proyecto**.
5. Espera a que diga que está listo y toca **Continuar**.

No tienes que cambiar de plan: el proyecto queda en el plan gratuito **Spark**. Si en algún
momento te ofrece "Actualizar" o pide tarjeta, **no lo aceptes**; esta app no lo necesita.

## 2. Registrar la app web

1. En la pantalla principal del proyecto, toca el icono **`</>`** (Web).
2. Apodo de la app: `Mis tareas web`. **No** marques "Firebase Hosting". Toca **Registrar app**.
3. Aparece un bloque de código. Busca la parte que empieza con `const firebaseConfig = {`
   y termina con `};`. Se ve así (con tus propios valores):

   ```js
   const firebaseConfig = {
     apiKey: "AIza...",
     authDomain: "mis-tareas-xxxxx.firebaseapp.com",
     projectId: "mis-tareas-xxxxx",
     storageBucket: "mis-tareas-xxxxx.firebasestorage.app",
     messagingSenderId: "1234567890",
     appId: "1:1234567890:web:abc123"
   };
   ```

4. **Cópiala** y guárdala en una nota; la usas en el paso 5. Toca **Ir a la consola**.

> Estos datos no son una contraseña: están hechos para ir dentro de la página. Lo que protege
> tu información es el inicio de sesión con Google y las reglas del paso 4.

Si la cierras sin querer, la encuentras en ⚙️ **Configuración del proyecto ▸ General ▸ Tus apps**.

## 3. Activar el inicio de sesión con Google

1. En el menú de la izquierda: **Compilación ▸ Authentication** (o "Seguridad ▸ Authentication") y toca **Comenzar**.
2. En la pestaña **Método de acceso**, elige **Google**.
3. Activa el interruptor **Habilitar**, elige tu correo en "Correo electrónico de asistencia" y toca **Guardar**.
4. Ve a la pestaña **Configuración ▸ Dominios autorizados ▸ Agregar dominio** y escribe:

   ```
   andresfdazav-sys.github.io
   ```

   Toca **Agregar**. (Sin esto, al entrar sale "Este sitio aún no está autorizado".)

## 4. Crear la base de datos y pegar las reglas

1. En el menú de la izquierda: **Compilación ▸ Firestore Database** y toca **Crear base de datos**.
2. Si pregunta por la edición, deja **Standard**.
3. Ubicación: elige **`southamerica-east1 (São Paulo)`** (la más cercana a Colombia) o deja la que
   sugiere. ⚠️ Esto no se puede cambiar después.
4. Elige **Comenzar en modo de producción** y toca **Crear**.
5. Cuando abra la base de datos, ve a la pestaña **Reglas**.
6. Borra todo lo que hay y pega el contenido del archivo
   [`firestore.rules`](firestore.rules) de este repositorio (ábrelo, toca el botón de copiar ⧉ arriba a la derecha).
7. Toca **Publicar**.

Estas reglas hacen que **cada cuenta solo pueda ver y cambiar sus propios datos**. Si alguien más
entra a la app con su Google, ve su propia lista vacía, nunca la tuya.

## 5. Poner los datos de Firebase en la app

Esto se hace **una sola vez** en GitHub; después todos los dispositivos lo reciben solos.

**Opción fácil:** pégale a Claude, en el chat del proyecto, el bloque `const firebaseConfig = {…};`
del paso 2 y él lo pone en el archivo por ti.

**O hazlo tú:**

1. En GitHub abre el archivo [`js/firebase-config.js`](js/firebase-config.js) y toca el lápiz ✏️ (Edit).
2. Reemplaza el bloque que dice `PEGA_AQUI` (desde `const firebaseConfig = {` hasta `};`) por el que copiaste.
3. Toca **Commit changes** ▸ **Commit changes**.
4. Espera 1 o 2 minutos a que GitHub Pages publique el cambio.

## 6. Entrar en cada dispositivo

1. **Empieza por la tablet** que tiene el arriendo guardado. Abre la app
   (https://andresfdazav-sys.github.io/tareas-Andres/). Si la tenías abierta, ciérrala y ábrela
   de nuevo para que se actualice.
2. Verás la pantalla **Entrar con Google**. Tócala y elige tu cuenta.
3. La app pasa sola a tu cuenta lo que había en ese dispositivo y muestra un aviso como
   *"Listo: pasamos a tu cuenta 1 pago de este dispositivo"*.
4. Repite en el celular y en el PC: solo **Entrar con Google**. Ya no hay que pegar nada.

Notas:

- Lo que estaba guardado en el dispositivo no se borra (queda como respaldo). Si algo no se pasó,
  en **Ajustes ▸ Cuenta y sincronización** está el botón **Subir datos de este dispositivo**
  (no duplica nada).
- Si ese dispositivo estaba conectado antes a la Hoja de Google, también trae lo último de la Hoja.
- En **Ajustes** ves con qué cuenta entraste y si todo está sincronizado. También puedes
  **Cerrar sesión**.
- Para pasar todo de una vez desde un archivo: **Ajustes ▸ Copia de seguridad ▸ Restaurar copia**.

Para tenerla como app en la pantalla de inicio:

- **Android (Chrome):** menú ⋮ ▸ **Instalar app** (o **Agregar a la pantalla principal**).
- **iPhone (Safari):** botón **Compartir** ▸ **Agregar a inicio**.
- **PC (Chrome o Edge):** ícono de instalar al final de la barra de direcciones, o **Ajustes ▸ Instalar Mis tareas**.

## 7. Activar el correo diario de las 8 a. m.

El correo lo envía un pequeño programa de Google (Apps Script) que lee tus datos de Firebase
cada mañana. De paso, copia tus tareas y pagos a una Hoja de Google para que tengas un respaldo
fácil de ver.

**Si ya tenías la Hoja "Mis tareas (datos)" con Apps Script** (versión anterior), úsala. Si no,
crea una Hoja nueva en https://sheets.new y ponle de nombre `Mis tareas (datos)`.

1. En la Hoja: **Extensiones ▸ Apps Script**.
2. Toca el engranaje ⚙️ **Configuración del proyecto** (a la izquierda) y marca
   **Mostrar el archivo de manifiesto "appsscript.json" en el editor**.
3. Vuelve al editor `< >`. Abre **appsscript.json**, borra todo y pega el contenido de
   [`apps-script/appsscript.json`](apps-script/appsscript.json).
4. Abre **Código.gs** (o `Code.gs`), borra todo y pega el contenido de
   [`apps-script/Code.gs`](apps-script/Code.gs).
5. Arriba, `FIREBASE_PROYECTO` ya trae tu proyecto (`tareas-andres-9262d`); no lo cambies.
   Opcional: en `URL_APP` pega el enlace de la app para que el correo traiga el botón
   "Abrir Mis tareas".
6. Toca 💾 **Guardar**.
7. En la lista de funciones de arriba elige **instalar** y toca **▶ Ejecutar**.
8. Google pide permisos: **Revisar permisos ▸** tu cuenta **▸ Configuración avanzada ▸ Ir a
   Mis tareas (no seguro) ▸ Permitir**. (Sale "no seguro" porque el programa es tuyo y no está
   publicado; es normal.)
9. Abajo, en el registro, debe decir **"Conexión con Firebase correcta"**, **"Aviso diario programado"**
   y **"Copia a la Hoja programada cada 2 horas"**.
10. Para probar, elige **probarCorreo** y toca **▶ Ejecutar**. Te debe llegar un correo.
11. Vuelve a la Hoja y recárgala. Verás las pestañas **Tareas**, **Pagos** y **Estado**, y un menú
    nuevo **Mis tareas ▸ Copiar ahora desde la app** para ponerla al día cuando quieras.

**Importante:** la app guarda en Firebase al instante; la Hoja es una **copia** que se actualiza
cada 2 horas (o al instante con el menú). La pestaña **Estado** dice cuándo fue la última copia y, si
falló, el motivo.

**Cada vez que se actualice `Code.gs` en el repositorio**, repite los pasos 3, 4, 6 y 7
(pegar los dos archivos, guardar y ejecutar `instalar`).

Cada mañana, entre las 8 y las 9 a. m. (hora de Bogotá), te llega un correo con los pagos que
vencen en 3 días, mañana y hoy, lo vencido sin pagar y las tareas con aviso. Si no hay nada,
no llega correo.

**Si venías de la versión anterior:** cuando ya hayas entrado con Google en todos tus
dispositivos, puedes apagar la API vieja en Apps Script: **Implementar ▸ Gestionar
implementaciones ▸ Archivar**. Ya no se necesita la clave secreta.

### Opciones del correo (en `CONFIG`, arriba en Code.gs)

| Ajuste | Qué hace |
| --- | --- |
| `CORREO` | A qué correo llegan los avisos. Vacío = el de tu cuenta de Google. |
| `HORA_AVISO` | Hora del correo (0 a 23). Si la cambias, ejecuta `instalar` otra vez. |
| `COPIA_EN_HOJA` | `true` = copia tus datos a esta Hoja (pestañas Tareas, Pagos y Estado). Para copiar ya mismo, usa el menú **Mis tareas ▸ Copiar ahora** de la Hoja. |
| `COPIA_CADA_HORAS` | Cada cuántas horas se copia a la Hoja (1, 2, 4, 6, 8 o 12). Si lo cambias, ejecuta `instalar` otra vez. |
| `CALENDARIO_PAGOS` / `CALENDARIO_TAREAS` | `true` = crea eventos en tu Google Calendar. |
| `URL_APP` | Enlace de la app para el botón del correo. |

## 8. Activar las notificaciones en el celular

Además del correo, el mismo programa de las 8 a. m. puede mandar una notificación a tu celular
(o tablet o PC) con los pagos que vencen, lo vencido, las entregas y el día de quincena. Usa
Firebase Cloud Messaging, que es gratis en el plan Spark. Necesitas haber hecho el paso 7.

**En Firebase (una sola vez):**

1. Abre https://console.firebase.google.com, entra a tu proyecto y toca ⚙ **Configuración del
   proyecto ▸ Cloud Messaging**.
2. Baja hasta **Configuración web ▸ Certificados push web** y toca **Generar par de claves**.
3. Copia la clave que aparece (un texto largo que empieza con `B`).
4. En GitHub abre [`js/firebase-config.js`](js/firebase-config.js), toca el lápiz ✏️, cambia
   `PEGA_AQUI` (al final, en `FCM_VAPID_KEY`) por esa clave y guarda (**Commit changes**).
   También puedes pegarle la clave a Claude en el chat para que la ponga.
5. Espera 1 o 2 minutos a que GitHub Pages publique el cambio.
6. Revisa que la API esté encendida: abre
   https://console.cloud.google.com/apis/library/fcm.googleapis.com, elige tu proyecto arriba y,
   si sale el botón **Habilitar**, tócalo. (Si dice **Administrar**, ya está.)

**En Apps Script (una sola vez):**

7. Pega otra vez [`apps-script/appsscript.json`](apps-script/appsscript.json) y
   [`apps-script/Code.gs`](apps-script/Code.gs) como en el paso 7.3 y 7.4 (vuelve a poner tu
   `FIREBASE_PROYECTO` y `URL_APP`), guarda y ejecuta **instalar**. Google pide un permiso nuevo
   ("Enviar mensajes a través de Firebase Cloud Messaging"): acéptalo.

**En cada celular, tablet o PC:**

8. Abre la app, ve a **Ajustes ▸ Notificaciones ▸ Activar notificaciones** y toca **Permitir**.
   Con **Probar** ves cómo se ve una.
   - **iPhone:** solo funciona con la app instalada en la pantalla de inicio (iOS 16.4 o más
     nuevo). Instálala (paso 6), ábrela desde el ícono y actívalas allí.
9. Para probar el envío real, en Apps Script elige **probarNotificacion** y toca **▶ Ejecutar**.
   En el registro debe decir "Notificación de prueba enviada a 1 de 1 dispositivo".

Desde ese día, cada mañana entre las 8 y las 9 a. m. te llega la notificación (solo si hay algo que
avisar). Al tocarla se abre la app. Para dejar de recibirlas en un dispositivo: **Ajustes ▸
Notificaciones ▸ Desactivar**. Para apagarlas en todos: en Code.gs pon `NOTIFICACIONES: false`.

---

## Si algo falla

| Lo que ves | Qué hacer |
| --- | --- |
| La app no pide entrar con Google y en Ajustes dice "Falta conectar Firebase" | El paso 5 no está hecho o GitHub aún no publicó el cambio. Espera 2 minutos, cierra y abre la app. |
| "Este sitio aún no está autorizado en Firebase" | Falta el dominio `andresfdazav-sys.github.io` (paso 3.4). |
| "Falta activar «Google» como método de acceso" | Paso 3.1 a 3.3. |
| "Firebase no dejó guardar…" o "no deja leer tus datos" | Las reglas no están publicadas o se pegaron mal (paso 4.5 a 4.7). |
| En la app instalada del iPhone no abre la ventana de Google | Abre la app en Safari, entra con Google allí y luego vuelve a abrir la app instalada. |
| Apps Script: "Falta el ID de tu proyecto de Firebase" | Paso 7.5. |
| La Hoja no cambia | Mira la pestaña **Estado**. Si no existe, el paso 7 no se ha hecho con el `Code.gs` nuevo. Si dice ERROR, sigue lo que indique el detalle. |
| "Falta el permiso para leer Firebase" | No se pegó `appsscript.json` (pasos 7.2 y 7.3). Pégalo y ejecuta `instalar` otra vez. |
| Apps Script: "Firebase no dio permiso" | Abre Apps Script con la misma cuenta de Google con la que creaste el proyecto de Firebase. |
| Apps Script: "No se encontró el proyecto o la base de datos" | Revisa el ID del proyecto (paso 7.5) y que hayas creado Firestore (paso 4). |
| Ajustes dice "Falta un paso en Firebase" en Notificaciones | Falta la clave del paso 8.1 a 8.5. |
| Apps Script: "Falta activar la API Firebase Cloud Messaging API" | Paso 8.6. |
| Apps Script: "Google no dio permiso para enviar notificaciones" | Paso 8.7: pega el `appsscript.json` nuevo y ejecuta `instalar` otra vez. |
| La notificación no llega al celular | Revisa que en Ajustes diga "Activadas en este dispositivo" y que el celular no tenga la app en ahorro de batería. Ejecuta `probarNotificacion` y mira el registro. |
| No llega el correo | Revisa Spam. En Apps Script ▸ Ejecuciones mira si `enviarRecordatorios` dio error. Recuerda que si no hay nada que avisar, no llega correo. |

### ¿Cuánto cuesta?

Nada. El plan gratuito de Firebase permite 50.000 lecturas y 20.000 escrituras al día y 1 GB de
datos; esta app usa una mínima parte. Apps Script y GitHub Pages también son gratis.
