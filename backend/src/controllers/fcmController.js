import { pool } from "../config/db.js";
import { asyncHandler } from "../middleware/errorHandler.js";

async function logSecurityEvent(req, { eventType, details }) {
  await pool.query(
    `INSERT INTO security_log (event_type, admin_email, ip_address, user_agent, details)
     VALUES (?, ?, ?, ?, ?)`,
    [eventType, req.admin?.email || null, req.ip, (req.get("user-agent") || "").slice(0, 255), details || null]
  );
}

// Recorta el user-agent a algo legible como etiqueta de dispositivo
// ("Chrome en Android", "Safari en iPhone"), sin guardar el string crudo
// completo (que puede ser larguísimo y no aporta nada a la doctora).
function deviceLabelFromUserAgent(userAgent) {
  if (!userAgent) return null;
  const ua = userAgent;

  let os = "Dispositivo";
  if (/android/i.test(ua)) os = "Android";
  else if (/iphone|ipad|ipod/i.test(ua)) os = "iOS";
  else if (/windows/i.test(ua)) os = "Windows";
  else if (/mac os/i.test(ua)) os = "Mac";
  else if (/linux/i.test(ua)) os = "Linux";

  let browser = "navegador";
  if (/edg\//i.test(ua)) browser = "Edge";
  else if (/chrome\//i.test(ua)) browser = "Chrome";
  else if (/firefox\//i.test(ua)) browser = "Firefox";
  else if (/safari\//i.test(ua)) browser = "Safari";

  return `${browser} en ${os}`.slice(0, 150);
}

// POST /api/fcm/register — protegido. El frontend lo llama después de que
// la doctora presiona "Activar notificaciones" y el navegador entrega un
// token de FCM. Es un upsert: si el mismo token ya existía (ej. la doctora
// vuelve a presionar el botón, o Firebase reemitió el mismo token), solo
// actualiza `last_used_at` en vez de duplicar filas.
export const registerToken = asyncHandler(async (req, res) => {
  const { fcmToken } = req.body;
  const adminId = req.admin.id;
  const deviceLabel = deviceLabelFromUserAgent(req.get("user-agent"));

  await pool.query(
    `INSERT INTO admin_fcm_tokens (admin_id, fcm_token, device_label, last_used_at)
     VALUES (?, ?, ?, NOW())
     ON DUPLICATE KEY UPDATE
       admin_id = VALUES(admin_id),
       device_label = VALUES(device_label),
       last_used_at = NOW()`,
    [adminId, fcmToken, deviceLabel]
  );

  await logSecurityEvent(req, {
    eventType: "push_token_registered",
    details: `dispositivo: ${deviceLabel || "desconocido"}`,
  });

  res.status(201).json({ ok: true });
});

// POST /api/fcm/unregister — protegido. Se usa cuando la doctora desactiva
// las notificaciones en un dispositivo (o al desinstalar/cerrar sesión, si
// el frontend decide llamarlo ahí). Solo borra el token del dispositivo
// actual, nunca los de otros dispositivos de la misma cuenta.
//
// A propósito NO lanza error si el token ya no existía (ej. se borró a
// mano desde la BD, o nunca llegó a registrarse por un fallo previo): el
// resultado que le importa a quien llama es "ya no está activo", y eso ya
// es cierto de por sí. Devolver 404 aquí solo servía para dejar al botón
// del frontend atascado en "activado" sin forma de apagarlo.
export const removeToken = asyncHandler(async (req, res) => {
  const { fcmToken } = req.body;
  const adminId = req.admin.id;

  const [result] = await pool.query(
    "DELETE FROM admin_fcm_tokens WHERE fcm_token = ? AND admin_id = ?",
    [fcmToken, adminId]
  );

  if (result.affectedRows > 0) {
    await logSecurityEvent(req, { eventType: "push_token_removed", details: null });
  }

  res.json({ ok: true });
});

// GET /api/fcm/status — protegido. Le dice al frontend si YA existe un
// token registrado desde este mismo navegador (comparando el token actual
// que reporta, si lo tiene) — útil para pintar el botón como "activado" al
// recargar la página, ya que el estado de permiso del navegador por sí solo
// no distingue "nunca lo activé" de "lo activé y luego el navegador lo revocó".
export const listTokenCount = asyncHandler(async (req, res) => {
  const [[row]] = await pool.query(
    "SELECT COUNT(*) AS total FROM admin_fcm_tokens WHERE admin_id = ?",
    [req.admin.id]
  );
  res.json({ deviceCount: row.total });
});
