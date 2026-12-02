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
  apiKey: "PEGA_AQUI",
  authDomain: "PEGA_AQUI",
  projectId: "PEGA_AQUI",
  storageBucket: "PEGA_AQUI",
  messagingSenderId: "PEGA_AQUI",
  appId: "PEGA_AQUI"
};

window.FIREBASE_CONFIG = firebaseConfig;
