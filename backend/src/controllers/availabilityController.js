import { pool } from "../config/db.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import { computeAvailableSlots } from "../utils/slots.js";

// GET /api/availability?date=YYYY-MM-DD&treatmentId=limpieza — público
export const getAvailability = asyncHandler(async (req, res) => {
  const { date, treatmentId } = req.query;

  if (!date || !treatmentId) {
    throw new HttpError(400, "Debes indicar 'date' y 'treatmentId'.");
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new HttpError(400, "El formato de 'date' debe ser YYYY-MM-DD.");
  }

  const [[settings]] = await pool.query(
    "SELECT slot_duration_minutes, booking_advance_days, min_booking_notice_hours FROM clinic_settings WHERE id = 1"
  );

  const [[treatment]] = await pool.query(
    "SELECT duration_minutes FROM treatments WHERE id = ? AND is_active = TRUE",
    [treatmentId]
  );
  if (!treatment) throw new HttpError(404, "Tratamiento no encontrado.");

  const requestedDate = new Date(`${date}T00:00:00`);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const maxDate = new Date(today);
  maxDate.setDate(maxDate.getDate() + settings.booking_advance_days);

  if (requestedDate > maxDate) {
    throw new HttpError(400, `Solo se puede agendar hasta ${settings.booking_advance_days} días a futuro.`);
  }

  const dayOfWeek = requestedDate.getDay();

  const [[workingHours]] = await pool.query(
    "SELECT start_time, end_time, is_active FROM working_hours WHERE day_of_week = ?",
    [dayOfWeek]
  );

  const [[exception]] = await pool.query(
    "SELECT is_closed, custom_start_time, custom_end_time FROM schedule_exceptions WHERE exception_date = ?",
    [date]
  );

  const [existingAppointments] = await pool.query(
    `SELECT start_time, end_time FROM appointments
     WHERE appointment_date = ? AND status IN ('pendiente', 'confirmada')`,
    [date]
  );

  let slots = computeAvailableSlots({
    treatmentDurationMinutes: treatment.duration_minutes,
    slotDurationMinutes: settings.slot_duration_minutes,
    workingHoursForDay: workingHours || null,
    exception: exception || null,
    existingAppointments,
  });

  // Descarta horarios que no cumplen la antelación mínima configurada (ej. no
  // dejar agendar para dentro de 20 minutos si min_booking_notice_hours = 12).
  const earliestAllowed = new Date(Date.now() + settings.min_booking_notice_hours * 60 * 60 * 1000);
  slots = slots.map(slot => {
    const slotDateTime = new Date(`${date}T${slot.time}:00`);
    return slotDateTime < earliestAllowed ? { ...slot, available: false, reason: "past" } : slot;
  });

  res.json({ date, slots });
});

// GET /api/availability/next?treatmentId=limpieza — público. Busca el próximo
// horario libre a partir de ahora, avanzando día por día. Si se omite
// treatmentId, usa la duración base del consultorio (slot_duration_minutes)
// como referencia genérica — es lo que consume el teaser del home, que no
// depende de un tratamiento en particular.
export const getNextAvailability = asyncHandler(async (req, res) => {
  const { treatmentId } = req.query;

  const [[settings]] = await pool.query(
    "SELECT slot_duration_minutes, booking_advance_days, min_booking_notice_hours FROM clinic_settings WHERE id = 1"
  );

  let durationMinutes = settings.slot_duration_minutes;
  if (treatmentId) {
    const [[treatment]] = await pool.query(
      "SELECT duration_minutes FROM treatments WHERE id = ? AND is_active = TRUE",
      [treatmentId]
    );
    if (treatment) durationMinutes = treatment.duration_minutes;
  }

  const earliestAllowed = new Date(Date.now() + settings.min_booking_notice_hours * 60 * 60 * 1000);
  const maxDaysToScan = Math.min(settings.booking_advance_days, 30); // tope razonable para no escanear meses en un teaser

  for (let offset = 0; offset <= maxDaysToScan; offset++) {
    const day = new Date();
    day.setHours(0, 0, 0, 0);
    day.setDate(day.getDate() + offset);
    const dateStr = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;

    const [[workingHours]] = await pool.query(
      "SELECT start_time, end_time, is_active FROM working_hours WHERE day_of_week = ?",
      [day.getDay()]
    );
    const [[exception]] = await pool.query(
      "SELECT is_closed, custom_start_time, custom_end_time FROM schedule_exceptions WHERE exception_date = ?",
      [dateStr]
    );
    const [existingAppointments] = await pool.query(
      `SELECT start_time, end_time FROM appointments
       WHERE appointment_date = ? AND status IN ('pendiente', 'confirmada')`,
      [dateStr]
    );

    const slots = computeAvailableSlots({
      treatmentDurationMinutes: durationMinutes,
      slotDurationMinutes: settings.slot_duration_minutes,
      workingHoursForDay: workingHours || null,
      exception: exception || null,
      existingAppointments,
    });

    const firstAvailable = slots.find(slot => {
      if (!slot.available) return false;
      const slotDateTime = new Date(`${dateStr}T${slot.time}:00`);
      return slotDateTime >= earliestAllowed;
    });

    if (firstAvailable) {
      return res.json({ date: dateStr, time: firstAvailable.time });
    }
  }

  // No hay nada libre en el horizonte escaneado — el frontend debe manejar
  // este caso con un mensaje genérico en vez de una fecha/hora.
  res.json({ date: null, time: null });
});
