// La URL del backend se toma de una variable de entorno de Vite
// (definida en .env como VITE_API_URL) para no dejarla hardcodeada,
// y así poder apuntar a un backend distinto en dev/staging/producción
// sin tocar código.
export const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:4000/api";

// Configuración de Firebase para notificaciones push (FCM) — SOLO se usa en
// el panel de administración (botón "Activar notificaciones"). Estos valores
// NO son secretos (Firebase los expone en el propio bundle del cliente por
// diseño; la seguridad real vive en las reglas de Firebase y en que el
// backend exige `requireAuth` para registrar un token), así que no hay
// problema en que viajen en el .env del frontend / en el build final.
export const FIREBASE_CONFIG = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "",
};

// La VAPID key (clave pública web push) se genera aparte en Firebase Console
// → Configuración del proyecto → Cloud Messaging → "Certificados push web".
export const FIREBASE_VAPID_KEY = import.meta.env.VITE_FIREBASE_VAPID_KEY || "";

// true solo si TODOS los valores necesarios están presentes — así el botón
// de notificaciones puede ocultarse limpiamente en vez de fallar a medias
// si alguien todavía no ha llenado el .env con las credenciales de Firebase.
export const FIREBASE_ENABLED = Boolean(
  FIREBASE_CONFIG.apiKey &&
    FIREBASE_CONFIG.projectId &&
    FIREBASE_CONFIG.messagingSenderId &&
    FIREBASE_CONFIG.appId &&
    FIREBASE_VAPID_KEY
);
