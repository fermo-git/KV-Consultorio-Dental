# Agenda Dental — API (Node.js + Express + MySQL)

## 1. Preparar la base de datos

```bash
mysql -u root -p < agenda_dental_schema.sql
```

Crea un usuario de aplicación con permisos limitados (no uses `root` desde la API):

```sql
CREATE USER 'agenda_dental_app'@'%' IDENTIFIED BY 'una-contraseña-segura';
GRANT SELECT, INSERT, UPDATE, DELETE ON agenda_dental.* TO 'agenda_dental_app'@'%';
FLUSH PRIVILEGES;
```

## 2. Configurar el backend

```bash
cd backend
npm install
cp .env.example .env   # y edita los valores, sobre todo JWT_SECRET y las credenciales de DB
```

Genera el hash de la contraseña del panel de la doctora y pégalo en `admin_users.password_hash`:

```bash
node scripts/hash-password.js "laContraseñaQueElijaLaDoctora"
```

```sql
UPDATE admin_users SET password_hash = '<hash generado>' WHERE email = 'kenya@example.com';
```

## 3. Correr en desarrollo

```bash
npm run dev
```

La API queda en `http://localhost:4000`. En producción: `npm start` detrás de un proceso manager (pm2/systemd) y un reverse proxy (nginx) con HTTPS.

## Endpoints

| Método | Ruta                          | Auth   | Descripción                                    |
|--------|-------------------------------|--------|-------------------------------------------------|
| GET    | /api/health                   | No     | Chequeo de salud                                |
| POST   | /api/auth/login                | No     | Login del panel (email + contraseña) → JWT      |
| GET    | /api/auth/me                   | Sí     | Valida el token actual                          |
| GET    | /api/treatments                | No     | Catálogo de tratamientos activos                |
| GET    | /api/availability?date&treatmentId | No | Horarios disponibles para una fecha             |
| POST   | /api/appointments               | No     | Crear una cita (flujo de reserva del paciente)  |
| GET    | /api/appointments?status&treatmentId | Sí | Listar citas (panel de administración)      |
| PATCH  | /api/appointments/:id/status    | Sí     | Cambiar el estado de una cita                   |
| PATCH  | /api/appointments/:id/reschedule | Sí    | Mover una cita a otra fecha/hora                |
| GET    | /api/fcm/status                | Sí     | Cuántos dispositivos tienen push activado (la propia cuenta) |
| POST   | /api/fcm/register               | Sí     | Registrar/actualizar el token de push de este dispositivo |
| POST   | /api/fcm/unregister              | Sí     | Dar de baja el push en este dispositivo         |

## Alertas de citas urgentes (opcional)

Si el paciente marca su cita como urgente al reservar, el backend intenta avisar
a la doctora por correo (best-effort: si falla, la reserva se guarda igual,
solo queda registrado en `notification_log` y `security_log`). También manda
un push si la doctora lo tiene activado — ver la sección de notificaciones
push más abajo.

Para activar el correo, llena en `.env`:
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` — cualquier proveedor SMTP (Gmail con contraseña de aplicación, Outlook/Office365, SendGrid, Mailgun...).

Y en la base de datos, actualiza a dónde llegan las alertas:

```sql
UPDATE clinic_settings SET email = 'doctora@correo.com' WHERE id = 1;
```

Si dejas estas variables vacías, el sistema sigue funcionando normal — simplemente no manda la alerta por correo (el push, si está activado, sigue funcionando aparte).

## Recordatorio automático 1 hora antes (llamar para confirmar)

Un job interno (`src/jobs/reminderJob.js`, con `node-cron`) revisa cada 5 minutos qué
citas empiezan en la próxima hora y le avisa a la doctora — por los mismos canales
que la alerta urgente (correo + push) — para que llame al paciente y confirme
que va a asistir. No requiere configuración aparte: usa el mismo `SMTP_*` de
arriba, y el mismo `email` de `clinic_settings`. Arranca solo junto con el
servidor (`npm run dev` / `npm start`).

Si reprogramas una cita, el recordatorio se reprograma automáticamente para
la nueva hora (no se pierde ni se duplica).

## Notificaciones push (FCM) — SOLO para la doctora (opcional)

Además de correo, tanto la alerta de cita urgente como el recordatorio de 1
hora antes también intentan mandar un push nativo (estilo notificación de
app) a los dispositivos donde la doctora activó notificaciones desde el
panel. Es best-effort igual que el correo: si falla o no está configurado,
la reserva/recordatorio no se ve afectado.

**Los pacientes NO reciben push todavía** — esa parte queda para una fase
futura (la tabla `admin_fcm_tokens` es específica de `admin_users`; agregar
pacientes requeriría su propia tabla y su propio flujo de opt-in).

Para activarlo:

1. **Backend:** llena `FIREBASE_SERVICE_ACCOUNT_BASE64` en `.env` con la
   clave de servicio de tu proyecto de Firebase (ver instrucciones en
   `.env.example`). Corre la migración `migrations/2026_07_14_fcm_push_tokens.sql`
   si tu base de datos ya existía antes de este cambio (si partes de
   `agenda_dental_rebuild.sql` completo, ya viene incluida).
2. **Frontend:** llena las variables `VITE_FIREBASE_*` y `VITE_FIREBASE_VAPID_KEY`
   en `frontend/.env` (ver `frontend/README.md` para el detalle de cada una).
3. **La doctora**, ya con sesión iniciada en el panel, presiona el botón de
   notificaciones en el header (ícono de campana) y acepta el permiso del
   navegador. Ese dispositivo queda registrado en `admin_fcm_tokens` y a
   partir de ahí recibe las alertas.

Cada dispositivo se activa por separado (celular, tablet, etc. quedan como
filas independientes) y la doctora puede desactivarlo desde el mismo botón
en cualquier momento — eso solo borra el token de ESE dispositivo, no afecta
a los demás.

## Migración si ya tienes la base de datos corriendo

Si ya ejecutaste una versión anterior de `agenda_dental_schema.sql` (por ejemplo,
si ya tienes `is_urgent` de la función de citas urgentes), solo te falta la
columna nueva del recordatorio y los tipos de evento del log:

```sql
ALTER TABLE appointments
  ADD COLUMN reminder_sent_at TIMESTAMP NULL AFTER is_urgent;

ALTER TABLE security_log MODIFY event_type ENUM(
  'login_success','login_failed','account_locked','password_changed',
  'status_change','rate_limit_hit','appointment_rescheduled',
  'urgent_alert_sent','urgent_alert_failed','reminder_sent','reminder_failed',
  'push_token_registered','push_token_removed'
) NOT NULL;
```

Y para las notificaciones push específicamente, corre
`migrations/2026_07_14_fcm_push_tokens.sql` (crea `admin_fcm_tokens` y agrega
el canal `push` a `notification_log`).

Si tu base de datos todavía tiene la columna `clinic_settings.whatsapp_phone`
o el canal `whatsapp`/`sms` en `notification_log` (de una versión anterior
que sí usaba WhatsApp), corre `migrations/2026_07_15_remove_whatsapp.sql` —
preserva el número existente copiándolo a `phone` antes de borrar la columna,
y dejar `notification_log.channel` solo con `email`/`push`.

(Si partes de una base de datos completamente nueva, ignora esto — ya viene
incluido al correr `agenda_dental_schema.sql` completo.)

Las rutas protegidas requieren el header `Authorization: Bearer <token>`.

## Conectar el frontend existente

En `src/app/api.ts` reemplaza cada función simulada por un `fetch` a estos endpoints
(`fetchAppointments` → GET /api/appointments con el token guardado, `createAppointment` →
POST /api/appointments, `updateAppointmentStatus` → PATCH /api/appointments/:id/status).
El resto del frontend (`context.tsx`, páginas) no necesita cambios porque ya está escrito
contra funciones `async` con try/catch.

El login del panel (`Admin.tsx`) ya está conectado a `POST /api/auth/login` vía
`src/app/auth.tsx`, y las citas se listan/actualizan contra `/api/appointments`.
Lo único que sigue siendo estático en el frontend es el catálogo de tratamientos
y los horarios de ejemplo en `data.ts`; conectarlos a `/api/treatments` y
`/api/availability` es un buen siguiente paso, pero no afecta la seguridad del
flujo de reserva ni del panel.

## Seguridad — mapeo OWASP Top 10 (2021)

| # | Riesgo | Qué se hizo aquí |
|---|--------|-------------------|
| A01 | Control de acceso roto | `requireAuth` protege `/appointments` (GET/PATCH). El frontend ya NO carga las citas al abrir cualquier página del sitio — solo tras login (ver `AppProvider`/`AuthProvider`). |
| A02 | Fallas criptográficas | bcrypt (cost 12) para contraseñas. `JWT_SECRET` debe tener ≥32 caracteres o el servidor no arranca (`env.js`). Token nunca en `localStorage`. |
| A03 | Inyección | 100% de las queries usan parámetros (`?`) de `mysql2`, nunca concatenación de strings. `express-validator` + `escape()` en campos de texto libre. |
| A04 | Diseño inseguro | Reglas de negocio (antelación mínima/máxima) se validan en el backend, no solo en la UI. `UNIQUE` en BD evita doble-reserva aunque falle la validación de la app. |
| A05 | Configuración insegura | Helmet con CSP, `trust proxy` solo en producción, CORS restringido a un origen y métodos concretos, límite de tamaño de body (20kb). |
| A06 | Componentes vulnerables | Corre `npm audit` periódicamente y mantén las dependencias actualizadas (`npm outdated`). |
| A07 | Fallas de autenticación | Login real (ya no un PIN de 4 dígitos hardcodeado). Rate-limit por IP + bloqueo de cuenta tras 5 intentos fallidos (`admin_users.locked_until`). |
| A08 | Fallas de integridad | `jwt.verify` fija `algorithms: ['HS256']` (evita ataques de confusión de algoritmo). `sql_mode` estricto para no truncar datos silenciosamente. |
| A09 | Logging y monitoreo | Tabla `security_log`: registra logins exitosos/fallidos, bloqueos de cuenta y cambios de estado de citas, con IP y user-agent. |
| A10 | SSRF | No aplica: esta API no hace peticiones salientes a URLs provistas por el usuario. |

### Límites de caracteres (API ↔ base de datos ↔ frontend)

| Campo | Límite | Dónde se aplica |
|-------|--------|------------------|
| `patientName` | 2–150, solo letras/espacios | `appointmentValidators.js` + `patients.full_name` + input del frontend |
| `phone` | 7–20, formato teléfono | ídem + `patients.phone` (CHECK) |
| `email` | ≤150, formato email | ídem + `patients.email` (CHECK) |
| `notes` (paciente) | ≤500 | `appointments.notes` (VARCHAR) |
| `internal_notes` | ≤1000 | `appointments.internal_notes` (VARCHAR) |
| `treatment` (id) | ≤40, slug `a-z0-9-` | `treatments.id` (CHECK) |
| contraseña admin | 8–72 (bcrypt ignora lo que exceda 72 bytes) | `authValidators.js` |

La validación ocurre en tres capas: el frontend (feedback inmediato), la API (`express-validator`,
autoritativa) y la base de datos (`CHECK` constraints, la última línea de defensa si algo
llega a saltarse las dos anteriores).
