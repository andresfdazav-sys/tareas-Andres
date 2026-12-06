// ============================================================================
//  Configuración de Firebase (se hace UNA sola vez, aquí en el repositorio)
// ============================================================================
//  1. En la consola de Firebase, abre ⚙ Configuración del proyecto ▸ General ▸
//     "Tus apps" y copia el bloque que empieza con  const firebaseConfig = {
  apiKey: "AIzaSyC0T40UH4sRU0H6s-vEHeRanbhxdkNbosk",
  authDomain: "tareas-andres-9262d.firebaseapp.com",
  projectId: "tareas-andres-9262d",
  storageBucket: "tareas-andres-9262d.firebasestorage.app",
  messagingSenderId: "272563414799",
  appId: "1:272563414799:web:b687e7003fa522f33cc07a",
  measurementId: "G-22BTDL7E0Z"
};")
//     por el que copiaste. Guarda el archivo (Commit changes).
//
//  Estos datos NO son una contraseña: Firebase los muestra para que vayan en la
//  página. Lo que protege tus datos son el inicio de sesión con Google y las
//  reglas de Firestore (archivo firestore.rules).
//
//  Mientras diga PEGA_AQUI, la app funciona en "modo local" (solo este navegador).
// ============================================================================

const firebaseConfig = {
  apiKey: "PEGA_AQUI",
  authDomain: "PEGA_AQUI",
  projectId: "PEGA_AQUI",
  storageBucket: "PEGA_AQUI",
  messagingSenderId: "PEGA_AQUI",
  appId: "PEGA_AQUI"
};

window.FIREBASE_CONFIG = firebaseConfig;
