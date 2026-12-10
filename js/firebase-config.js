// ============================================================================
//  Configuración de Firebase (se hace UNA sola vez, aquí en el repositorio)
// ============================================================================
//  1. En la consola de Firebase, abre ⚙ Configuración del proyecto ▸ General ▸
//     "Tus apps" y copia el bloque que empieza con  const firebaseConfig = {
//  2. Reemplaza el bloque de abajo (desde "const firebaseConfig" hasta "};")
//     por el que copiaste. Guarda el archivo (Commit changes).
//
//  Estos datos NO son una contraseña: Firebase los muestra para que vayan en la
//  página. Lo que protege tus datos son el inicio de sesión con Google y las
//  reglas de Firestore (archivo firestore.rules).
//
//  Mientras diga PEGA_AQUI, la app funciona en "modo local" (solo este navegador).
// ============================================================================

const firebaseConfig = {
  apiKey: "AIzaSyC0T40UH4sRU0H6s-vEHeRanbhxdkNbosk",
  authDomain: "tareas-andres-9262d.firebaseapp.com",
  projectId: "tareas-andres-9262d",
  storageBucket: "tareas-andres-9262d.firebasestorage.app",
  messagingSenderId: "272563414799",
  appId: "1:272563414799:web:b687e7003fa522f33cc07a",
  measurementId: "G-22BTDL7E0Z"
};

window.FIREBASE_CONFIG = firebaseConfig;

// ============================================================================
//  Notificaciones en el celular (opcional, gratis). Guía: paso 8.
//  En Firebase: ⚙ Configuración del proyecto ▸ Cloud Messaging ▸ "Certificados
//  push web" ▸ Generar par de claves. Copia la clave (empieza con "B…") y pégala
//  en lugar de PEGA_AQUI. Tampoco es una contraseña: es pública.
// ============================================================================
window.FCM_VAPID_KEY = 'BMZvVWJ77ZW6JboJ7WcQFb3V0tb_5MTng-0ocJNeonVVZ_bYy7LPHyGkU1-_hf8vcK65dfrh2UH_n-af7PDsfgA';
