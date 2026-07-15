-- =====================================================================
-- Migración: soporte de Web Push (FCM) — SOLO para admin_users (la doctora)
-- =====================================================================
-- No se crea ninguna tabla para pacientes todavía (esa parte del doc de
-- Gemini queda para una fase futura). Se liga a `admin_id` en vez de
-- asumir un único usuario fijo porque `admin_users` ya soporta más de
-- una cuenta (role 'owner'/'assistant'), y un mismo usuario puede tener
-- varios dispositivos (celular + tablet), así que la llave única es
-- (admin_id, fcm_token) a través del propio token, no un campo único
-- por admin.
--
-- Corre esto contra tu base `agenda_dental` ya existente (no es parte
-- del script de reconstrucción completa).
-- =====================================================================

CREATE TABLE `admin_fcm_tokens` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `admin_id` int unsigned NOT NULL,
  -- Los tokens FCM no tienen un largo fijo garantizado por Google; 255
  -- cubre con margen los que emite el SDK web actual.
  `fcm_token` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  -- Para que la doctora pueda identificar sus dispositivos si algún día
  -- se agrega una pantalla de "administrar dispositivos" (ej. "Samsung A54").
  -- Se captura del user-agent al registrar, no la escribe el usuario.
  `device_label` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  -- Se actualiza cada vez que el frontend reconfirma el token (ver
  -- fcmController.registerToken) y cada vez que se usa para mandar un
  -- push exitoso — así se puede purgar en el futuro lo que lleve mucho
  -- sin usarse, sin necesidad de esperar a que Firebase lo invalide.
  `last_used_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_admin_fcm_token` (`fcm_token`),
  KEY `idx_admin_fcm_admin` (`admin_id`),
  CONSTRAINT `fk_admin_fcm_admin` FOREIGN KEY (`admin_id`) REFERENCES `admin_users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- `notification_log.channel` necesita el nuevo canal 'push', además de
-- los que ya existía (email, whatsapp, sms).
ALTER TABLE `notification_log`
  MODIFY COLUMN `channel` enum('email','whatsapp','sms','push') COLLATE utf8mb4_unicode_ci NOT NULL;

-- `security_log.event_type` necesita dos eventos nuevos para auditar
-- cuándo la doctora activa/retira notificaciones en un dispositivo.
ALTER TABLE `security_log`
  MODIFY COLUMN `event_type` enum(
    'login_success','login_failed','account_locked','password_changed',
    'status_change','rate_limit_hit','appointment_rescheduled',
    'urgent_alert_sent','urgent_alert_failed','reminder_sent','reminder_failed',
    'push_token_registered','push_token_removed'
  ) COLLATE utf8mb4_unicode_ci NOT NULL;
