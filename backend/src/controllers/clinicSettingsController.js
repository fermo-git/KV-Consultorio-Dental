import { pool } from "../config/db.js";
import { asyncHandler } from "../middleware/errorHandler.js";

const DAY_NAMES = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

// GET /api/clinic-settings — público, lo consume el home y el footer del sitio.
// Solo expone lo que un visitante del sitio puede ver de todas formas (nombre,
// contacto, horario); nunca datos operativos internos como booking_advance_days.
export const getClinicSettings = asyncHandler(async (req, res) => {
  const [[settings]] = await pool.query(
    "SELECT clinic_name, dentist_name, phone, email, address FROM clinic_settings WHERE id = 1"
  );

  const [workingHours] = await pool.query(
    "SELECT day_of_week, start_time, end_time, is_active FROM working_hours ORDER BY day_of_week"
  );

  res.json({
    clinicName: settings?.clinic_name || null,
    dentistName: settings?.dentist_name || null,
    phone: settings?.phone || null,
    email: settings?.email || null,
    address: settings?.address || null,
    workingHours: workingHours.map(w => ({
      dayOfWeek: w.day_of_week,
      dayName: DAY_NAMES[w.day_of_week],
      startTime: w.start_time.slice(0, 5),
      endTime: w.end_time.slice(0, 5),
      isActive: !!w.is_active,
    })),
  });
});
