import { env } from "./env.js";

// Inicialización perezosa y OPCIONAL de firebase-admin, siguiendo el mismo
// patrón que smtp en notificationService.js: si no está
// configurado (o falla), getMessaging() resuelve a null y quien lo llame
// simplemente omite el push — nunca debe tronar la app por esto.
//
// Es async porque firebase-admin se importa dinámicamente: así el paquete
// no se carga (ni puede fallar por credenciales mal puestas) en instalaciones
// que no configuraron FCM.
let initPromise = null;

export function getMessaging() {
  if (!env.firebase.serviceAccountBase64) {
    return Promise.resolve(null);
  }

  if (!initPromise) {
    initPromise = (async () => {
      try {
        const admin = await import("firebase-admin");
        const serviceAccountJson = Buffer.from(env.firebase.serviceAccountBase64, "base64").toString("utf-8");
        const serviceAccount = JSON.parse(serviceAccountJson);

        const app = admin.default.apps.length
          ? admin.default.app()
          : admin.default.initializeApp({
              credential: admin.default.credential.cert(serviceAccount),
            });

        return admin.default.messaging(app);
      } catch (err) {
        console.error("No se pudo inicializar Firebase Admin (FCM quedará deshabilitado):", err.message);
        return null;
      }
    })();
  }

  return initPromise;
}
