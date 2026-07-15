// firebase-messaging-sw.js
//
// Service worker que le permite al navegador recibir pushes de FCM incluso
// con la web cerrada o en segundo plano. Vive en /public (NO en /src) porque
// tiene que servirse tal cual desde la raíz del sitio (/firebase-messaging-sw.js),
// sin pasar por el bundler de Vite.
//
// Usa el SDK "compat" de Firebase vía importScripts porque los service
// workers no soportan imports de ES modules de terceros de forma sencilla
// (y este archivo no pasa por Vite, así que no hay npm install que valga
// aquí dentro).
//
// La configuración de Firebase (apiKey, projectId, etc. — valores públicos,
// no secretos) NO se puede leer de import.meta.env porque este archivo no
// se procesa con Vite. Por eso src/app/push.ts se la pasa como querystring
// al registrar el service worker, y aquí se lee de self.location.search.
importScripts("https://www.gstatic.com/firebasejs/10.13.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.13.0/firebase-messaging-compat.js");

const params = new URLSearchParams(self.location.search);
const firebaseConfig = {
  apiKey: params.get("apiKey"),
  authDomain: params.get("authDomain"),
  projectId: params.get("projectId"),
  storageBucket: params.get("storageBucket"),
  messagingSenderId: params.get("messagingSenderId"),
  appId: params.get("appId"),
};

// Si por alguna razón el service worker se registró sin la config completa
// (ej. cache viejo de un registro anterior), no truena — simplemente no
// podrá mostrar notificaciones en segundo plano hasta que se re-registre.
if (firebaseConfig.apiKey && firebaseConfig.projectId) {
  firebase.initializeApp(firebaseConfig);
  const messaging = firebase.messaging();

  // Notificaciones con la web cerrada / en segundo plano. Con la web
  // abierta y en foco, en cambio, las maneja onForegroundMessage en
  // src/app/push.ts — así evitamos mostrarla dos veces.
  messaging.onBackgroundMessage(payload => {
    const title = payload.data?.title || "Agenda Dental";
    const options = {
      body: payload.data?.body || "",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      data: payload.data || {},
    };
    self.registration.showNotification(title, options);
  });
}

// Al hacer clic en la notificación, enfoca una pestaña ya abierta del panel
// si existe, o abre una nueva en /admin.
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const targetUrl = new URL("/admin", self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(clientList => {
      for (const client of clientList) {
        if (client.url.startsWith(self.location.origin) && "focus" in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
