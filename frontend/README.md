
  # Interfaz de agenda web odontológica

  This is a code bundle for Interfaz de agenda web odontológica. The original project is available at https://www.figma.com/design/a6LuBdlK8LwB1jLex1XyhK/Interfaz-de-agenda-web-odontol%C3%B3gica.

  ## Running the code

  Run `npm i` to install the dependencies.

  Run `npm run dev` to start the development server.

  ## Notificaciones push (FCM) — solo panel de administración

  El botón "Activar avisos" del panel (`/admin`, header) le permite a la
  doctora recibir notificaciones push de citas urgentes/recordatorios en
  este dispositivo. Para que aparezca, llena en `.env` (ver `.env.example`):

  - `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`,
    `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`
    — se copian de Firebase Console → Configuración del proyecto → tus apps → app Web.
  - `VITE_FIREBASE_VAPID_KEY` — Firebase Console → Configuración del proyecto →
    Cloud Messaging → "Certificados push web".

  Si se dejan vacías, el botón simplemente no aparece — el resto del sitio
  sigue funcionando igual.

  El backend correspondiente (`FIREBASE_SERVICE_ACCOUNT_BASE64`, tabla
  `admin_fcm_tokens`) se documenta en `backend/README.md`.

  Opcional: agrega un ícono en `public/icon-192.png` (192×192) para que las
  notificaciones se vean con el logo del consultorio en vez del ícono
  genérico del navegador.
  