-- Migración: eliminar WhatsApp por completo (ya no se usa CallMeBot ni
-- Twilio ni ningún derivado — solo quedan correo y notificaciones push).
--
-- Corre esto contra tu base `agenda_dental` ya existente. Es seguro
-- correrlo aunque `notification_log` no tenga ninguna fila con esos
-- canales (es el caso normal, ya que nunca se llegó a usar en producción).

-- =====================================================================
-- PASO 1 — Preservar el número de contacto antes de borrar la columna.
-- `whatsapp_phone` traía el número real de la doctora (ej. para
-- CallMeBot); `phone` es el que de verdad se muestra en el sitio público.
-- Si `phone` está vacío, se rescata desde `whatsapp_phone` para no perder
-- el dato — si ya tiene algo, se deja como está.
-- =====================================================================
UPDATE clinic_settings
SET phone = whatsapp_phone
WHERE phone IS NULL
  AND whatsapp_phone IS NOT NULL;

-- =====================================================================
-- PASO 2 — Quitar la columna, ya no la usa ningún endpoint.
-- =====================================================================
ALTER TABLE clinic_settings
  DROP COLUMN whatsapp_phone;

-- =====================================================================
-- PASO 3 — Limpieza defensiva de notification_log: por si alguna vez se
-- alcanzó a registrar algo con estos canales (no debería haber filas,
-- pero si las hay, hay que borrarlas antes de que el PASO 4 falle).
-- =====================================================================
DELETE FROM notification_log WHERE channel IN ('whatsapp', 'sms');

-- =====================================================================
-- PASO 4 — Simplificar el ENUM: ya solo existen los canales email y push.
-- =====================================================================
ALTER TABLE notification_log
  MODIFY COLUMN channel enum('email','push') COLLATE utf8mb4_unicode_ci NOT NULL;
