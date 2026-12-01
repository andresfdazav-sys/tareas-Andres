# Guía para poner a funcionar Mis tareas

Son dos partes y las haces una sola vez, desde el PC (unos 15 minutos):

1. **Google** (tu Hoja de cálculo + Apps Script): guarda los datos y te manda los correos de aviso.
2. **GitHub Pages**: publica la app en una dirección web para abrirla en el celular y en el PC.

Todo es gratis.

---

## Parte 1. Google Sheets + Apps Script

### 1.1 Crear la Hoja y pegar el código

1. Entra a [sheets.new](https://sheets.new) con tu cuenta de Google. Se abre una hoja en blanco.
2. Ponle nombre arriba a la izquierda, por ejemplo **Mis tareas**.
3. En el menú, ve a **Extensiones ▸ Apps Script**. Se abre el editor de código en otra pestaña.
4. Borra todo lo que aparece en `Código.gs` y pega el contenido completo del archivo
   [`apps-script/Code.gs`](apps-script/Code.gs) de este repositorio.
   (En GitHub, abre el archivo y usa el botón **Copy raw file** 📋.)
5. Haz clic en **Guardar** (el ícono del disquete).
6. En el panel izquierdo, abre **Configuración del proyecto** (⚙️) y en **Zona horaria** elige
   **(GMT-05:00) Bogotá**.

> Si quieres cambiar algo (otro correo, la hora del aviso o activar Google Calendar), edita el
> bloque `CONFIG` al inicio del código **antes** del paso 1.2. Ver la sección "Opcional" al final.

### 1.2 Ejecutar `instalar`

1. Vuelve al editor (**Editor** `<>` en el panel izquierdo).
2. Arriba, en la lista de funciones, elige **instalar** y presiona **▶ Ejecutar**.
3. Google pide permisos:
   - Clic en **Revisar permisos** y elige tu cuenta.
   - Aparece "Google no verificó esta app". Es normal porque el código es tuyo:
     clic en **Configuración avanzada** ▸ **Ir a Mis tareas (no seguro)** ▸ **Permitir**.
4. Abajo se abre el **Registro de ejecución**. Busca la línea:

   ```
   TU CLAVE SECRETA (cópiala en Ajustes de la app): 3f9c…
   ```

   **Copia esa clave** y guárdala; la necesitas en la Parte 3. (Si la pierdes, ejecuta la función
   `verClave` y vuelve a salir.)

Esto creó las pestañas **Tareas** y **Pagos** en tu Hoja y programó el correo diario de las 8:00 a. m.

### 1.3 Publicar la API (aplicación web)

1. Arriba a la derecha: **Implementar ▸ Nueva implementación**.
2. En el engranaje junto a "Seleccionar tipo", elige **Aplicación web**.
3. Llena así:
   - **Descripción:** Mis tareas
   - **Ejecutar como:** **Yo** (tu correo)
   - **Quién tiene acceso:** **Cualquier usuario** (en inglés: *Anyone*). **No** elijas
     "Cualquier usuario con una cuenta de Google": con esa opción la app no puede conectarse
     ("Failed to fetch").
4. Clic en **Implementar** y, si lo pide, autoriza otra vez.
5. Copia la **URL de la aplicación web**. Termina en `/exec`, algo como
   `https://script.google.com/macros/s/AKfy…/exec`.

> ¿Por qué "Cualquier usuario"? Para que la app pueda hablar con tu Hoja desde el celular sin
> iniciar sesión cada vez. Nadie puede leer ni cambiar tus datos sin la **clave secreta**, que solo
> está en tus dispositivos. No compartas la clave.

### 1.4 Probar el correo

En el editor, elige la función **probarCorreo** y presiona **▶ Ejecutar**. En un minuto te llega
un correo "Mis tareas: …" a tu Gmail. Si no lo ves, revisa Spam y márcalo como "No es spam".

---

## Parte 2. Publicar la app con GitHub Pages

> **Importante:** en el plan gratis de GitHub, Pages solo funciona con repositorios **públicos**.
> Tu repositorio `tareas-Andres` es privado. Hacerlo público es seguro: en el código **no hay
> datos tuyos ni claves** (tus tareas y pagos viven en tu Hoja de Google y la clave solo en tus
> dispositivos).

1. Primero, aprueba y fusiona (Merge) el Pull Request con el código de la app.
2. En GitHub, abre el repositorio ▸ **Settings** ▸ **General** ▸ baja hasta **Danger Zone** ▸
   **Change visibility** ▸ **Make public** y confirma.
3. Ve a **Settings ▸ Pages**.
4. En **Build and deployment ▸ Source** elige **Deploy from a branch**.
5. En **Branch** elige **main** y la carpeta **/ (root)**, y clic en **Save**.
6. Espera 1 o 2 minutos y recarga la página. Arriba aparece:
   **Your site is live at** `https://andresfdazav-sys.github.io/tareas-Andres/`

Esa es la dirección de tu app.

---

## Parte 3. Conectar la app y instalarla

### En el PC

1. Abre `https://andresfdazav-sys.github.io/tareas-Andres/` en Chrome o Edge.
2. Ve a **Ajustes** (menú de la izquierda).
3. Escribe tu nombre, pega la **URL /exec** (paso 1.3) y la **clave secreta** (paso 1.2).
4. Clic en **Guardar y probar**. Debe decir "Conectado con tu Hoja de Google".
5. Para instalarla como programa: clic en el ícono de instalar (🖥️⬇) al final de la barra de
   direcciones, o en Ajustes ▸ **Instalar Mis tareas**.

### En el celular

1. Abre la misma dirección en el navegador del celular.
2. Toca el engranaje ⚙️ (arriba a la derecha en **Hoy**) y repite el paso 3 y 4 de arriba.
   Truco: envíate la URL y la clave por WhatsApp a ti mismo para copiarlas fácil, y luego borra
   ese mensaje.
3. Instálala:
   - **Android (Chrome):** menú ⋮ ▸ **Instalar app** (o **Agregar a la pantalla principal**).
   - **iPhone (Safari):** botón **Compartir** ▸ **Agregar a inicio**.

Listo: lo que crees en el celular aparece en el PC y al revés. Si no hay internet, la app guarda
los cambios y los envía cuando vuelve la conexión.

---

## Cómo funcionan los avisos

- Cada mañana, cerca de las **8:00 a. m.** (hora de Colombia), Google revisa tu Hoja y te manda
  **un solo correo** con:
  - Pagos que vencen **en 3 días**, **mañana** y **hoy** (según lo que marcaste en "Recordarme").
  - Pagos **vencidos sin pagar**.
  - Tareas laborales con "Avisarme antes" que se entregan en 3 días, mañana, hoy o están vencidas.
- Si no hay nada que avisar, no llega correo.
- Cuando tocas **Pagado** en un pago mensual, la app crea sola el pago del mes siguiente.
- Para recibir el aviso como notificación en el celular, activa las notificaciones de la app de
  **Gmail**.

---

## Opcional

### Eventos en Google Calendar

1. En Apps Script, en el bloque `CONFIG` cambia `CALENDARIO_PAGOS: false` por `CALENDARIO_PAGOS: true`
   (y `CALENDARIO_TAREAS: true` si también quieres las entregas laborales).
2. Guarda y ejecuta **instalar** otra vez (pedirá permiso para el Calendario).
3. Vuelve a publicar la versión: **Implementar ▸ Gestionar implementaciones** ▸ ✏️ editar ▸
   **Versión: Nueva versión** ▸ **Implementar**. (La URL no cambia.)

Los pagos aparecen como eventos de día completo ("Pago: Arriendo ($ 1.800.000)") y cambian a
"Pagado: …" cuando los marcas.

### Otros ajustes del bloque `CONFIG`

- `CORREO`: otro correo para los avisos (vacío = tu Gmail).
- `HORA_AVISO`: hora del correo (0 a 23). Después de cambiarla, ejecuta **instalar** otra vez.
- `URL_APP`: pega aquí la dirección de GitHub Pages para que el correo traiga un botón
  "Abrir Mis tareas".

Siempre que cambies el código de Apps Script, publica una **Nueva versión** como en el punto 3 de
Calendar para que la app use los cambios (el correo diario los toma de inmediato).

---

## Actualizar el Apps Script cuando la app trae cambios

Algunas mejoras de la app (por ejemplo, subactividades y seguimientos) también necesitan el
código nuevo en Google. Cuando te lo indique:

1. Abre tu Hoja ▸ **Extensiones ▸ Apps Script**.
2. Borra todo `Código.gs` y pega otra vez el contenido de [`apps-script/Code.gs`](apps-script/Code.gs).
   Si habías cambiado algo en `CONFIG`, vuelve a ponerlo. Guarda.
3. **Implementar ▸ Gestionar implementaciones** ▸ ✏️ ▸ **Versión: Nueva versión** ▸ **Implementar**.
   Revisa que **Quién tiene acceso** siga en **Cualquier usuario**. La URL y la clave no cambian.

---

## Si algo falla

| Problema | Solución |
| --- | --- |
| "Clave secreta incorrecta" | Copia otra vez la clave (función `verClave`), sin espacios. |
| "Respuesta inesperada" | La URL debe terminar en `/exec` y el acceso ser "Cualquier usuario". |
| "Failed to fetch" | Abre la URL `/exec` en una ventana de incógnito. Si pide iniciar sesión, cambia **Quién tiene acceso** a **Cualquier usuario** (no "…con una cuenta de Google") y publica una **Nueva versión**. |
| La app no muestra cambios nuevos | Cierra y vuelve a abrir la app; se sincroniza al abrir. |
| No llegan correos | Ejecuta `probarCorreo`. En Apps Script ▸ **Activadores** (⏰) debe existir `enviarRecordatorios`. Revisa Spam. |
| Quiero empezar de cero | Borra las filas de las pestañas Tareas y Pagos (deja la fila de títulos). |
| Copia de seguridad | En la app: **Ajustes ▸ Descargar copia**. La Hoja de Google también guarda historial de versiones. |
