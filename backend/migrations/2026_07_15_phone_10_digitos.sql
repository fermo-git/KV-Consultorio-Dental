-- Migración: el teléfono del paciente debe ser SOLO dígitos, exactamente 10.
-- El consultorio opera únicamente en Sonora/Hermosillo, así que no se
-- necesita lada de país (+52), espacios, guiones ni paréntesis.
--
-- Corre esto en orden, revisando el resultado del PASO 1 antes de seguir.
-- No se aplica en una sola transacción a propósito: si el PASO 1 encuentra
-- un registro que no se puede limpiar a 10 dígitos automáticamente, hay que
-- decidir a mano qué hacer con ese paciente antes de endurecer la restricción
-- (de lo contrario el PASO 3 fallará con esos datos, lo cual es justo lo que
-- queremos: nunca aplicar una restricción nueva silenciando datos sucios).

-- =====================================================================
-- PASO 1 — Diagnóstico: ¿hay teléfonos que NO van a quedar en 10 dígitos
-- después de limpiar caracteres no numéricos? Con la data de ejemplo actual,
-- esto debería devolver 1 fila: el paciente de prueba con
-- '651312312312' (12 dígitos, dato de prueba/typo).
-- =====================================================================
SELECT id, full_name, phone,
       REGEXP_REPLACE(phone, '[^0-9]', '') AS solo_digitos,
       CHAR_LENGTH(REGEXP_REPLACE(phone, '[^0-9]', '')) AS longitud
FROM patients
WHERE deleted_at IS NULL
  AND CHAR_LENGTH(REGEXP_REPLACE(phone, '[^0-9]', '')) <> 10;

-- >>> Si el SELECT anterior devolvió filas, corrige esos registros a mano
--     antes de continuar, por ejemplo:
--     UPDATE patients SET phone = '6511234567' WHERE id = 4;  -- ejemplo, usa el número real del paciente
--     No se puede automatizar con seguridad (adivinar cuáles 10 dígitos son
--     los correctos de un número mal capturado sería inventar datos).

-- =====================================================================
-- PASO 2 — Limpieza automática: para los que SÍ tienen 10 dígitos pero
-- con formato (espacios, guiones, +52, paréntesis), los deja en solo dígitos.
-- =====================================================================
UPDATE patients
SET phone = REGEXP_REPLACE(phone, '[^0-9]', '')
WHERE deleted_at IS NULL
  AND CHAR_LENGTH(REGEXP_REPLACE(phone, '[^0-9]', '')) = 10
  AND phone <> REGEXP_REPLACE(phone, '[^0-9]', '');

-- =====================================================================
-- PASO 3 — Endurecer el esquema. Solo corre esto después de confirmar que
-- el PASO 1 ya no devuelve filas.
-- =====================================================================
ALTER TABLE patients
  DROP CONSTRAINT chk_patients_phone_fmt;

ALTER TABLE patients
  MODIFY COLUMN phone varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL;

ALTER TABLE patients
  ADD CONSTRAINT chk_patients_phone_fmt CHECK (phone REGEXP '^[0-9]{10}$');

-- Nota: `clinic_settings.phone` y `clinic_settings.whatsapp_phone` NO se
-- tocan aquí a propósito. `whatsapp_phone` alimenta la integración de
-- CallMeBot/Twilio, que normalmente espera el número en formato
-- internacional (ej. 521XXXXXXXXXX) — forzarlo a 10 dígitos rompería el
-- envío de WhatsApp a la doctora. Si también quieres estandarizar esos dos
-- campos a 10 dígitos, dímelo y ajusto la integración de WhatsApp para que
-- anteponga la lada automáticamente al armar el número destino.
--
-- ACTUALIZACIÓN: WhatsApp se eliminó por completo del proyecto. Ver
-- migrations/2026_07_15_remove_whatsapp.sql, que rescata el valor de
-- `whatsapp_phone` hacia `phone` y luego borra esa columna.
