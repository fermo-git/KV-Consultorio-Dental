import cron from "node-cron";
import { pool } from "../config/db.js";
import { sendAppointmentReminderAlert } from "../services/notificationService.js";

const SELECT_APPOINTMENT_FOR_REMINDER = `
  SELECT a.id, a.treatment_id, a.appointment_date, a.start_time, a.notes,
         p.full_name, p.phone, p.email
  FROM appointments a
  JOIN patients p ON p.id = a.patient_id
  WHERE a.status IN ('pendiente', 'confirmada')
    AND a.reminder_sent_at IS NULL
    AND TIMESTAMP(a.appointment_date, a.start_time) BETWEEN ? AND ?
`;

async function checkAndSendReminders() {
  // Ventana de 10 minutos centrada en "dentro de 1 hora". El cron corre cada
  // 5 min, así que esta ventana siempre atrapa cada cita al menos una vez,
  // aunque el reloj del cron no caiga exacto en el minuto 60.
  const now = new Date();
  const windowStart = new Date(now.getTime() + 55 * 60 * 1000);
  const windowEnd = new Date(now.getTime() + 65 * 60 * 1000);

  const fmt = d => d.toISOString().slice(0, 19).replace("T", " ");

  try {
    const [rows] = await pool.query(SELECT_APPOINTMENT_FOR_REMINDER, [fmt(windowStart), fmt(windowEnd)]);

    for (const row of rows) {
      const appointment = {
        id: row.id,
        patientName: row.full_name,
        phone: row.phone,
        treatment: row.treatment_id,
        time: row.start_time.slice(0, 5),
        notes: row.notes,
      };

      try {
        await sendAppointmentReminderAlert(appointment);
      } catch (err) {
        // No debe tumbar el cron si UNA cita falla; sigue con las demás.
        console.error(`No se pudo enviar el recordatorio de la cita #${row.id}:`, err);
      } finally {
        // Se marca como enviado el intento (exitoso o no) para no reintentar
        // en bucle cada 5 minutos si el proveedor está caído — el resultado
        // real de cada canal ya queda en notification_log para revisar.
        await pool.query("UPDATE appointments SET reminder_sent_at = NOW() WHERE id = ?", [row.id]);
      }
    }
  } catch (err) {
    console.error("Error revisando recordatorios de citas:", err);
  }
}

// Corre cada 5 minutos. Es una separación intencional del resto de la app:
// si este job falla, nunca debe afectar la creación/consulta de citas.
export function startReminderJob() {
  cron.schedule("*/5 * * * *", checkAndSendReminders);
  console.log("✔ Job de recordatorios (1h antes) programado cada 5 minutos");
}

// Exportado aparte para poder probarlo manualmente sin esperar al cron,
// ej. desde una consola de Node: import('./src/jobs/reminderJob.js').then(m => m.checkAndSendReminders())
export { checkAndSendReminders };
