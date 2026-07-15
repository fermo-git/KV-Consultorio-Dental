import { pool } from "../config/db.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import { sendUrgentAppointmentAlert } from "../services/notificationService.js";
import { hasOverlap, toMinutes } from "../utils/slots.js";

function minutesToTimeString(totalMinutes) {
  const h = String(Math.floor(totalMinutes / 60) % 24).padStart(2, "0");
  const m = String(totalMinutes % 60).padStart(2, "0");
  return `${h}:${m}:00`;
}

const VALID_STATUSES = ["pendiente", "confirmada", "completada", "cancelada"];

const SELECT_APPOINTMENT = `
  SELECT a.id, a.treatment_id, a.appointment_date, a.start_time, a.notes, a.status,
         a.is_urgent, a.created_at,
         p.full_name, p.phone, p.email
  FROM appointments a
  JOIN patients p ON p.id = a.patient_id
`;

function mapRow(row) {
  return {
    id: row.id,
    patientName: row.full_name,
    phone: row.phone,
    email: row.email,
    treatment: row.treatment_id,
    date: row.appointment_date,
    time: row.start_time.slice(0, 5),
    notes: row.notes,
    status: row.status,
    isUrgent: !!row.is_urgent,
    createdAt: row.created_at,
  };
}

// GET /api/appointments — protegido, lo usa el panel de administración
export const listAppointments = asyncHandler(async (req, res) => {
  const { status, treatmentId } = req.query;

  const conditions = [];
  const params = [];

  if (status && VALID_STATUSES.includes(status)) {
    conditions.push("a.status = ?");
    params.push(status);
  }
  if (treatmentId) {
    conditions.push("a.treatment_id = ?");
    params.push(treatmentId);
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  // Las urgentes primero, luego por fecha/hora — para que la doctora las vea
  // de inmediato al abrir el panel sin tener que buscarlas.
  const [rows] = await pool.query(
    `${SELECT_APPOINTMENT}
     ${where}
     ORDER BY a.is_urgent DESC, a.appointment_date DESC, a.start_time DESC`,
    params
  );

  res.json(rows.map(mapRow));
});

// POST /api/appointments — público, lo usa el flujo de reserva del paciente
export const createAppointment = asyncHandler(async (req, res) => {
  const { patientName, phone, email, treatment, date, time, notes, isUrgent } = req.body;

  if (!patientName || !phone || !treatment || !date || !time) {
    throw new HttpError(400, "Faltan datos obligatorios de la cita.");
  }

  const conn = await pool.getConnection();
  let insertedId;
  try {
    await conn.beginTransaction();

    // Defensa en profundidad: revalida las reglas de negocio del consultorio aquí también,
    // por si alguien llama a este endpoint sin pasar antes por /api/availability (A04).
    const [[settings]] = await conn.query(
      "SELECT booking_advance_days, min_booking_notice_hours FROM clinic_settings WHERE id = 1"
    );
    const requestedDateTime = new Date(`${date}T${time}:00`);
    const earliestAllowed = new Date(Date.now() + settings.min_booking_notice_hours * 60 * 60 * 1000);
    const maxDate = new Date(); maxDate.setHours(0, 0, 0, 0);
    maxDate.setDate(maxDate.getDate() + settings.booking_advance_days);

    if (requestedDateTime < earliestAllowed) {
      throw new HttpError(400, `Se requieren al menos ${settings.min_booking_notice_hours} horas de anticipación para agendar.`);
    }
    if (new Date(`${date}T00:00:00`) > maxDate) {
      throw new HttpError(400, `Solo se puede agendar hasta ${settings.booking_advance_days} días a futuro.`);
    }

    // Busca al paciente por teléfono; si no existe, lo crea. Así se conserva
    // el historial cuando el mismo paciente agenda varias veces.
    const [existing] = await conn.query(
      "SELECT id FROM patients WHERE phone = ? LIMIT 1",
      [phone]
    );

    let patientId;
    if (existing.length) {
      patientId = existing[0].id;
      await conn.query(
        "UPDATE patients SET full_name = ?, email = ? WHERE id = ?",
        [patientName, email || null, patientId]
      );
    } else {
      const [result] = await conn.query(
        "INSERT INTO patients (full_name, phone, email) VALUES (?, ?, ?)",
        [patientName, phone, email || null]
      );
      patientId = result.insertId;
    }

    // Regla de negocio: un paciente no puede tener más de una cita activa a
    // la vez (pendiente o confirmada). Si quiere otra, primero debe resolverse
    // la que ya tiene (la doctora la marca completada/cancelada, o el propio
    // paciente la reprograma por teléfono). Esto evita que alguien acumule
    // varios horarios reservados "por si acaso".
    const [activeAppointments] = await conn.query(
      `SELECT id, appointment_date, start_time FROM appointments
       WHERE patient_id = ? AND status IN ('pendiente', 'confirmada')
       LIMIT 1`,
      [patientId]
    );
    if (activeAppointments.length) {
      const existingAppt = activeAppointments[0];
      throw new HttpError(
        409,
        `Ya tienes una cita agendada para el ${existingAppt.appointment_date.toISOString().slice(0, 10)} a las ${existingAppt.start_time.slice(0, 5)}. Contáctanos si necesitas cambiarla antes de agendar otra.`
      );
    }

    const [[treatmentRow]] = await conn.query(
      "SELECT duration_minutes FROM treatments WHERE id = ? AND is_active = TRUE",
      [treatment]
    );
    if (!treatmentRow) {
      throw new HttpError(400, "El tratamiento seleccionado no existe o ya no está disponible.");
    }

    // Defensa en profundidad (de nuevo): el índice único de la tabla solo evita
    // horarios idénticos, no traslapes entre tratamientos de duración distinta
    // (ej. una endodoncia de 90 min a las 10:00 choca con una limpieza a las
    // 10:15, aunque no empiecen a la misma hora). SELECT ... FOR UPDATE bloquea
    // las citas de ese día para que dos reservas simultáneas no pasen ambas la
    // validación antes de que la otra haga commit.
    const [dayAppointments] = await conn.query(
      `SELECT start_time, end_time FROM appointments
       WHERE appointment_date = ? AND status IN ('pendiente', 'confirmada')
       FOR UPDATE`,
      [date]
    );
    const newStart = toMinutes(time);
    const newEnd = newStart + treatmentRow.duration_minutes;
    if (hasOverlap(newStart, newEnd, dayAppointments)) {
      throw new HttpError(409, "Ese horario ya no está disponible, se traslapa con otra cita. Elige otro horario.");
    }

    // end_time lo calcula el trigger trg_appointments_before_insert según la duración del tratamiento.
    const [result] = await conn.query(
      `INSERT INTO appointments (patient_id, treatment_id, appointment_date, start_time, notes, status, is_urgent)
       VALUES (?, ?, ?, ?, ?, 'pendiente', ?)`,
      [patientId, treatment, date, `${time}:00`, notes || null, !!isUrgent]
    );
    insertedId = result.insertId;

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err; // ER_DUP_ENTRY (horario ya tomado) lo traduce errorHandler a 409
  } finally {
    conn.release();
  }

  const [rows] = await pool.query(`${SELECT_APPOINTMENT} WHERE a.id = ?`, [insertedId]);
  const appointment = mapRow(rows[0]);

  // Best-effort: si la cita se marcó urgente, avisa a la doctora por correo y
  // push. A propósito NO se hace `await` aquí — el paciente ya tiene su cita
  // guardada, no debe esperar a que el correo/push terminen de mandarse (que
  // pueden tardar varios segundos, o más si el SMTP está lento/mal
  // configurado). Sigue teniendo su propio try/catch interno para que un
  // fallo de notificación nunca aparezca como error en los logs sin contexto.
  if (appointment.isUrgent) {
    sendUrgentAppointmentAlert(appointment).catch(err => {
      console.error("No se pudo procesar la alerta de cita urgente:", err);
    });
  }

  res.status(201).json(appointment);
});

// PATCH /api/appointments/:id/status — protegido, lo usa el panel de administración
export const updateAppointmentStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;
  // La validez de `status` y que `id` sea numérico ya se garantizó en el validador de la ruta.

  const timestampColumn = { confirmada: "confirmed_at", completada: "completed_at", cancelada: "cancelled_at" }[status];

  const [result] = await pool.query(
    `UPDATE appointments
     SET status = ? ${timestampColumn ? `, ${timestampColumn} = NOW()` : ""}
     WHERE id = ?`,
    [status, id]
  );

  if (result.affectedRows === 0) {
    throw new HttpError(404, "No se encontró la cita que intentas actualizar.");
  }

  // Auditoría con la identidad real de quién hizo el cambio (A09). El trigger de la
  // base de datos ya deja un registro genérico en appointment_status_history; esto
  // añade el "quién" al log de seguridad, que es lo que el trigger no puede saber.
  await pool.query(
    `INSERT INTO security_log (event_type, admin_email, ip_address, user_agent, details)
     VALUES ('status_change', ?, ?, ?, ?)`,
    [req.admin?.email || null, req.ip, (req.get("user-agent") || "").slice(0, 255), `cita #${id} → ${status}`]
  );

  const [rows] = await pool.query(`${SELECT_APPOINTMENT} WHERE a.id = ?`, [id]);
  res.json(mapRow(rows[0]));
});

// PATCH /api/appointments/:id/reschedule — protegido; la doctora mueve una cita
// (típicamente para hacerle espacio a una urgente) a otra fecha/hora.
export const rescheduleAppointment = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { date, time } = req.body;

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [[existing]] = await conn.query(
      "SELECT id, treatment_id, status FROM appointments WHERE id = ? FOR UPDATE",
      [id]
    );
    if (!existing) throw new HttpError(404, "No se encontró la cita que intentas reprogramar.");
    if (existing.status === "cancelada" || existing.status === "completada") {
      throw new HttpError(400, `No se puede reprogramar una cita ${existing.status}.`);
    }

    // end_time se recalcula igual que en la creación, según la duración del tratamiento.
    const [[treatment]] = await conn.query(
      "SELECT duration_minutes FROM treatments WHERE id = ?",
      [existing.treatment_id]
    );
    const newStart = toMinutes(time);
    const newEnd = newStart + treatment.duration_minutes;
    const endTime = minutesToTimeString(newEnd);

    // Misma defensa en profundidad que en createAppointment: bloquea las citas
    // del día destino (excluyendo la propia cita que se está moviendo) y
    // revisa traslapes reales, no solo choques de start_time exacto.
    const [dayAppointments] = await conn.query(
      `SELECT start_time, end_time FROM appointments
       WHERE appointment_date = ? AND status IN ('pendiente', 'confirmada') AND id != ?
       FOR UPDATE`,
      [date, id]
    );
    if (hasOverlap(newStart, newEnd, dayAppointments)) {
      throw new HttpError(409, "Ese horario ya no está disponible, se traslapa con otra cita. Elige otro horario.");
    }

    await conn.query(
      "UPDATE appointments SET appointment_date = ?, start_time = ?, end_time = ?, reminder_sent_at = NULL WHERE id = ?",
      [date, `${time}:00`, endTime, id]
    );

    await conn.query(
      `INSERT INTO security_log (event_type, admin_email, ip_address, user_agent, details)
       VALUES ('appointment_rescheduled', ?, ?, ?, ?)`,
      [req.admin?.email || null, req.ip, (req.get("user-agent") || "").slice(0, 255), `cita #${id} → ${date} ${time}`]
    );

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err; // ER_DUP_ENTRY: el horario destino ya está ocupado por otra cita
  } finally {
    conn.release();
  }

  const [rows] = await pool.query(`${SELECT_APPOINTMENT} WHERE a.id = ?`, [id]);
  res.json(mapRow(rows[0]));
});
