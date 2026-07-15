import nodemailer from "nodemailer";
import { env } from "../config/env.js";
import { pool } from "../config/db.js";
import { getMessaging } from "../config/firebase.js";

let transporter = null;
function getTransporter() {
  if (!env.smtp.host || !env.smtp.user || !env.smtp.password) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.port === 465,
      auth: { user: env.smtp.user, pass: env.smtp.password },
      // Nodemailer no resuelve DNS por su cuenta — delega la conexión a
      // net/tls de Node, así que hereda el mismo bug de "Happy Eyeballs" de
      // Windows que ya se corrige de forma global en server.js
      // (dns.setDefaultResultOrder). Esto es un refuerzo puntual: fuerza
      // IPv4 directo en ESTA conexión sin depender de en qué orden se
      // hayan cargado los módulos.
      family: 4,
      // Sin esto, si la conexión termina resolviendo/conectando por la IP
      // directa (por el `family: 4` de arriba, o por cómo Node maneje la
      // resolución en ese momento), la verificación TLS puede terminar
      // usando esa IP como nombre esperado en el certificado — y como el
      // certificado de Gmail está emitido para el nombre, no para la IP,
      // la validación falla con "Hostname/IP does not match certificate's
      // altnames". Fijar el servername explícito elimina esa ambigüedad.
      tls: { servername: env.smtp.host },
      // Sin esto, un SMTP mal configurado (host/puerto/credenciales
      // incorrectas, firewall bloqueando el puerto saliente) puede tardar
      // minutos en fallar en vez de avisar rápido. 10s es de sobra para
      // conectar/saludar/mandar a cualquier proveedor real.
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 10_000,
    });
  }
  return transporter;
}

async function sendEmailAlert({ to, subject, text }) {
  const t = getTransporter();
  if (!t) throw new Error("SMTP no configurado (faltan SMTP_HOST/SMTP_USER/SMTP_PASSWORD en .env)");
  await t.sendMail({ from: env.smtp.from, to, subject, text });
}

/**
 * Manda un push a TODOS los dispositivos de la doctora que hayan activado
 * notificaciones (tabla admin_fcm_tokens). A diferencia de correo, que tiene
 * un solo destino configurado en clinic_settings, aquí puede haber 0, 1 o
 * varios dispositivos — se manda a todos con un solo multicast.
 *
 * Devuelve un resumen tipo "enviado a 2/3 dispositivo(s)". Si algún token
 * resulta inválido (la doctora desinstaló la PWA, revocó el permiso, etc.),
 * Firebase lo reporta en la respuesta y aquí se borra de la tabla de una
 * vez, en vez de esperar a que alguien note que dejaron de llegarle avisos.
 */
async function sendPushAlert({ title, body, appointmentId }) {
  const [tokenRows] = await pool.query("SELECT id, fcm_token FROM admin_fcm_tokens");
  if (!tokenRows.length) {
    throw new Error("no hay dispositivos con notificaciones activadas");
  }

  const messaging = await getMessaging();
  if (!messaging) {
    throw new Error("FCM no configurado (falta FIREBASE_SERVICE_ACCOUNT_BASE64 en .env)");
  }

  const response = await messaging.sendEachForMulticast({
    tokens: tokenRows.map(t => t.fcm_token),
    // A propósito NO se usa el campo `notification` aquí (data-only). Con
    // `notification`, el navegador puede mostrarla automáticamente además de
    // que nuestro propio código la muestre — resultando en 2 notificaciones
    // duplicadas cuando la pestaña del panel está abierta pero no enfocada.
    // Mandando solo `data`, SIEMPRE es nuestro código (push.ts /
    // firebase-messaging-sw.js) el que decide mostrarla, una sola vez.
    data: {
      title,
      body,
      appointmentId: String(appointmentId),
    },
    // Al hacer clic en la notificación, abre directo el panel de
    // administración. FCM exige un link ABSOLUTO aquí, por eso se arma con
    // env.corsOrigin (el origen del frontend) en vez de solo "/admin".
    //
    // `Urgency: "high"` es importante: al mandar el push como "solo datos"
    // (arriba) se pierde la prioridad alta que los mensajes con `notification`
    // traen implícita, y sin esto el navegador/SO puede retrasar la entrega
    // por ahorro de batería — apareciendo "enviado" en los logs de inmediato,
    // pero llegando al dispositivo varios minutos después.
    webpush: {
      headers: { Urgency: "high" },
      fcmOptions: { link: `${env.corsOrigin.replace(/\/$/, "")}/admin` },
    },
  });

  const invalidIds = [];
  response.responses.forEach((r, i) => {
    if (!r.success) {
      const code = r.error?.code;
      if (code === "messaging/registration-token-not-registered" || code === "messaging/invalid-argument") {
        invalidIds.push(tokenRows[i].id);
      }
    }
  });
  if (invalidIds.length) {
    await pool.query("DELETE FROM admin_fcm_tokens WHERE id IN (?)", [invalidIds]);
  }

  if (response.successCount === 0) {
    throw new Error(`ningún dispositivo lo recibió (${response.failureCount} fallidos)`);
  }

  const removedNote = invalidIds.length ? `, ${invalidIds.length} token(s) inválido(s) eliminado(s)` : "";
  return `enviado a ${response.successCount}/${tokenRows.length} dispositivo(s)${removedNote}`;
}

/**
 * Envía un mensaje a la doctora por correo y push, y deja constancia en
 * notification_log/security_log de qué pasó con cada canal. Es "best-effort":
 * si un canal falla (o no está configurado), no lanza — solo lo registra.
 * Usado tanto por la alerta de cita urgente como por el recordatorio de 1h antes.
 */
async function notifyDoctor({ appointmentId, subject, message, sentEventType, failedEventType }) {
  const [[settings]] = await pool.query("SELECT email FROM clinic_settings WHERE id = 1");

  const results = { email: null, push: null };

  if (settings?.email) {
    try {
      await sendEmailAlert({ to: settings.email, subject, text: message });
      results.email = "enviado";
    } catch (err) {
      results.email = `fallido: ${err.message}`;
    }
  } else {
    results.email = "omitido: no hay email configurado en clinic_settings";
  }

  // Push (FCM) — a diferencia de email, aquí no hay nada que revisar en
  // clinic_settings: el destino son los dispositivos que la propia doctora
  // activó desde el panel (ver fcmController.js).
  const OMITIDO_MESSAGES = ["no hay dispositivos con notificaciones activadas", "FCM no configurado"];
  try {
    results.push = await sendPushAlert({ title: subject, body: message, appointmentId });
  } catch (err) {
    const isOmitido = OMITIDO_MESSAGES.some(m => err.message.includes(m));
    results.push = isOmitido ? `omitido: ${err.message}` : `fallido: ${err.message}`;
  }

  // sent_at usa NOW() del propio MySQL en vez de pasar un Date de JS como
  // parámetro — el pool está configurado con timezone:"Z" (UTC), así que un
  // Date de JS se convertiría a UTC al guardarse, mientras que
  // `scheduled_for` (arriba) usa NOW() en la hora local del servidor MySQL.
  // Mezclar los dos en la misma fila hacía ver un "retraso" de varias horas
  // que en realidad nunca existió — solo eran dos husos horarios distintos
  // para el mismo instante.
  await pool.query(
    `INSERT INTO notification_log (appointment_id, channel, status, scheduled_for, sent_at, error_message)
     VALUES (?, 'email', ?, NOW(), ${results.email === "enviado" ? "NOW()" : "NULL"}, ?)`,
    [
      appointmentId,
      results.email === "enviado" ? "enviado" : "fallido",
      results.email === "enviado" ? null : results.email,
    ]
  );

  // A diferencia de email, el estado "enviado" de push no es un string fijo
  // (incluye cuántos dispositivos lo recibieron), así que se detecta con
  // startsWith en vez de comparar igualdad exacta.
  const pushSent = results.push.startsWith("enviado");
  await pool.query(
    `INSERT INTO notification_log (appointment_id, channel, status, scheduled_for, sent_at, error_message)
     VALUES (?, 'push', ?, NOW(), ${pushSent ? "NOW()" : "NULL"}, ?)`,
    [
      appointmentId,
      pushSent ? "enviado" : "fallido",
      pushSent ? null : results.push,
    ]
  );

  await pool.query(
    `INSERT INTO security_log (event_type, details) VALUES (?, ?)`,
    [
      results.email === "enviado" || pushSent ? sentEventType : failedEventType,
      `cita #${appointmentId} — email: ${results.email} · push: ${results.push}`,
    ]
  );

  return results;
}

/**
 * Notifica a la doctora que se agendó una cita urgente, por correo y push.
 */
export async function sendUrgentAppointmentAlert(appointment) {
  const subject = `⚠ Cita urgente agendada — ${appointment.patientName}`;
  const message =
    `Se agendó una cita marcada como URGENTE.\n\n` +
    `Paciente: ${appointment.patientName}\n` +
    `Teléfono: ${appointment.phone}\n` +
    `Tratamiento: ${appointment.treatment}\n` +
    `Fecha: ${appointment.date} a las ${appointment.time}\n` +
    (appointment.notes ? `Notas: ${appointment.notes}\n` : "") +
    `\nPuedes reprogramarla desde el panel de administración si es necesario.`;

  return notifyDoctor({
    appointmentId: appointment.id,
    subject,
    message,
    sentEventType: "urgent_alert_sent",
    failedEventType: "urgent_alert_failed",
  });
}

/**
 * Recordatorio ~1 hora antes de cada cita: le avisa a la doctora que debe
 * llamar al paciente para confirmar que sí va a asistir. Lo dispara el cron
 * en src/jobs/reminderJob.js, no la creación de la cita. Por los mismos
 * canales que la alerta urgente: correo y push.
 */
export async function sendAppointmentReminderAlert(appointment) {
  const subject = `📞 Llamar para confirmar — ${appointment.patientName} en 1 hora`;
  const message =
    `Recordatorio: tienes una cita en aproximadamente 1 hora.\n\n` +
    `Paciente: ${appointment.patientName}\n` +
    `Teléfono: ${appointment.phone}\n` +
    `Tratamiento: ${appointment.treatment}\n` +
    `Hora: ${appointment.time}\n` +
    `\nTe sugerimos llamarlo para confirmar que va a asistir.`;

  return notifyDoctor({
    appointmentId: appointment.id,
    subject,
    message,
    sentEventType: "reminder_sent",
    failedEventType: "reminder_failed",
  });
}
