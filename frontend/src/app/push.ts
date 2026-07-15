// ─────────────────────────────────────────────────────────────────────────
// push.ts — Notificaciones push (FCM) para el panel de administración.
//
// SOLO para la doctora (admin_users). No hay nada aquí para pacientes; esa
// es una idea que POSIBLEMENTE se integre a futuro, pero requeriría su
// propia tabla/flujo de opt-in en el backend, así que ni siquiera se deja
// un "gancho" a medias por ahora.
//
// El token de FCM se re-obtiene con getToken() en cada sesión en vez de
// guardarse en localStorage — mismo criterio que el JWT en auth.tsx: no
// hay nada que un script inyectado (XSS) pueda robar entre recargas.
// getToken() no vuelve a pedir permiso si el navegador ya lo concedió;
// devuelve el mismo token (o uno nuevo si Firebase lo rotó), así que esto
// no le cuesta nada a la doctora en la práctica.
// ─────────────────────────────────────────────────────────────────────────
import { initializeApp, getApps, getApp } from "firebase/app";
import { getMessaging, getToken, deleteToken, onMessage, isSupported, type Messaging } from "firebase/messaging";
import { FIREBASE_CONFIG, FIREBASE_VAPID_KEY, FIREBASE_ENABLED } from "./config";
import { registerFcmToken, unregisterFcmToken } from "./api";

function getFirebaseApp() {
  return getApps().length ? getApp() : initializeApp(FIREBASE_CONFIG);
}

// Registra (o reutiliza, si ya estaba registrado) el service worker de
// mensajería, pasándole la config de Firebase por querystring — ver la
// nota al respecto en public/firebase-messaging-sw.js.
async function registerMessagingServiceWorker(): Promise<ServiceWorkerRegistration> {
  const params = new URLSearchParams({
    apiKey: FIREBASE_CONFIG.apiKey,
    authDomain: FIREBASE_CONFIG.authDomain,
    projectId: FIREBASE_CONFIG.projectId,
    storageBucket: FIREBASE_CONFIG.storageBucket,
    messagingSenderId: FIREBASE_CONFIG.messagingSenderId,
    appId: FIREBASE_CONFIG.appId,
  });
  const registration = await navigator.serviceWorker.register(`/firebase-messaging-sw.js?${params.toString()}`);
  await waitUntilActive(registration);
  return registration;
}

// navigator.serviceWorker.register() resuelve en cuanto el worker empieza a
// instalarse, NO cuando ya está activo — y PushManager.subscribe() (usado
// por getToken() más abajo) exige que ya esté activo. Sin esto, activar
// notificaciones podía fallar con "Subscription failed - no active Service
// Worker" la primera vez (justo la ventana entre "instalando" y "activo"),
// y funcionar "por casualidad" en el segundo intento porque para entonces
// ya había alcanzado a activarse solo.
function waitUntilActive(registration: ServiceWorkerRegistration): Promise<void> {
  if (registration.active) return Promise.resolve();

  const worker = registration.installing || registration.waiting;
  if (!worker) return Promise.resolve(); // caso raro, pero no bloquear si ya no hay nada que esperar

  return new Promise(resolve => {
    // Límite de seguridad: si por algo el worker nunca llega a "activated"
    // (ej. falló su instalación), no dejamos el botón colgado esperando para
    // siempre — se libera y getToken() más adelante dará su propio error.
    const timeout = setTimeout(resolve, 8_000);
    worker.addEventListener("statechange", () => {
      if (worker.state === "activated") {
        clearTimeout(timeout);
        resolve();
      }
    });
  });
}

let messagingInstance: Messaging | null = null;
async function getMessagingInstance(): Promise<Messaging | null> {
  if (messagingInstance) return messagingInstance;
  if (!(await isSupported())) return null; // ej. Safari viejo, navegadores sin Push API
  messagingInstance = getMessaging(getFirebaseApp());
  return messagingInstance;
}

// true si el navegador actual puede en principio recibir push (independiente
// de si la doctora ya lo activó o no). Se usa para ocultar el botón en vez
// de mostrarlo y que falle al presionarlo.
export function isPushSupportedByBrowser(): boolean {
  return FIREBASE_ENABLED && "Notification" in window && "serviceWorker" in navigator;
}

export type PushActivationResult = { token: string };

// Pide permiso al navegador (si aún no se ha pedido), obtiene el token de
// FCM de este dispositivo y lo registra en el backend. Lanza un Error con
// mensaje ya listo para mostrar en la UI si algo no se puede completar.
export async function activatePushOnThisDevice(authToken: string): Promise<PushActivationResult> {
  if (!isPushSupportedByBrowser()) {
    throw new Error("Este navegador no soporta notificaciones push, o Firebase no está configurado.");
  }

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error(
      permission === "denied"
        ? "Bloqueaste el permiso de notificaciones para este sitio. Actívalo desde los ajustes del navegador si cambias de opinión."
        : "No se concedió el permiso de notificaciones."
    );
  }

  const registration = await registerMessagingServiceWorker();
  const messaging = await getMessagingInstance();
  if (!messaging) {
    throw new Error("Este navegador no soporta notificaciones push.");
  }

  const fcmToken = await getToken(messaging, {
    vapidKey: FIREBASE_VAPID_KEY,
    serviceWorkerRegistration: registration,
  });
  if (!fcmToken) {
    throw new Error("No se pudo obtener el token de notificaciones. Inténtalo de nuevo.");
  }

  await registerFcmToken(fcmToken, authToken);
  return { token: fcmToken };
}

// Desactiva el push en ESTE dispositivo: lo borra del backend y también
// localmente (así, si la doctora lo vuelve a activar después, Firebase le
// da un token fresco en vez de reutilizar uno que el backend ya no conoce).
export async function deactivatePushOnThisDevice(authToken: string): Promise<void> {
  const messaging = await getMessagingInstance();
  if (!messaging) return;

  const fcmToken = await getToken(messaging, { vapidKey: FIREBASE_VAPID_KEY }).catch(() => null);
  if (!fcmToken) return;

  await unregisterFcmToken(fcmToken, authToken);
  await deleteToken(messaging).catch(() => {
    // No es crítico si esto falla — el backend ya no tiene el token, que es
    // lo que de verdad importa para dejar de recibir alertas.
  });
}

// Notificaciones con la pestaña abierta y en foco: el navegador NO las
// muestra solo (eso es responsabilidad del propio sitio), así que aquí se
// escucha el mensaje y se muestra una notificación nativa manualmente, para
// que la doctora vea lo mismo sin importar si la pestaña estaba abierta o no.
export async function listenForegroundPushMessages(onMessageReceived?: (title: string, body: string) => void) {
  const messaging = await getMessagingInstance();
  if (!messaging) return () => {};

  return onMessage(messaging, payload => {
    const title = payload.data?.title || "Agenda Dental";
    const body = payload.data?.body || "";
    if (Notification.permission === "granted") {
      new Notification(title, { body, icon: "/icon-192.png" });
    }
    onMessageReceived?.(title, body);
  });
}
