// Genera los horarios de inicio posibles (ej. cada 30 min) entre start y end.
function generateTimeGrid(startTime, endTime, stepMinutes) {
  const [sh, sm] = startTime.split(":").map(Number);
  const [eh, em] = endTime.split(":").map(Number);

  const slots = [];
  let minutes = sh * 60 + sm;
  const endMinutes = eh * 60 + em;

  while (minutes + stepMinutes <= endMinutes) {
    const h = String(Math.floor(minutes / 60)).padStart(2, "0");
    const m = String(minutes % 60).padStart(2, "0");
    slots.push(`${h}:${m}:00`);
    minutes += stepMinutes;
  }
  return slots;
}

export function toMinutes(time) {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

/**
 * Revisa si un rango [newStart, newEnd) (en minutos desde medianoche) se
 * traslapa con alguna cita existente ese día. Misma regla que usa
 * computeAvailableSlots para pintar los horarios como "booked" — se reutiliza
 * aquí para aplicar la MISMA validación al momento de guardar en la base de
 * datos (no solo al momento de mostrar disponibilidad), ya que el índice
 * único de la tabla `appointments` (appointment_date, start_time) solo evita
 * horarios idénticos, no traslapes entre tratamientos de duración distinta.
 *
 * @param {number} newStart
 * @param {number} newEnd
 * @param {{start_time:string,end_time:string}[]} existingAppointments
 * @returns {boolean}
 */
export function hasOverlap(newStart, newEnd, existingAppointments) {
  return existingAppointments.some(appt => {
    const apptStart = toMinutes(appt.start_time);
    const apptEnd = toMinutes(appt.end_time);
    return newStart < apptEnd && newEnd > apptStart;
  });
}

/**
 * Calcula los horarios disponibles para una fecha y un tratamiento dados.
 *
 * @param {object} params
 * @param {string} params.date - 'YYYY-MM-DD'
 * @param {number} params.treatmentDurationMinutes
 * @param {number} params.slotDurationMinutes - tamaño de la rejilla (ej. 30)
 * @param {{start_time:string,end_time:string,is_active:boolean}|null} params.workingHoursForDay
 * @param {{is_closed:boolean,custom_start_time:string|null,custom_end_time:string|null}|null} params.exception
 * @param {{start_time:string,end_time:string}[]} params.existingAppointments - citas activas ese día
 * @returns {{time:string, available:boolean, reason:('booked'|'closes_before_done'|null)}[]}
 */
export function computeAvailableSlots({
  treatmentDurationMinutes,
  slotDurationMinutes,
  workingHoursForDay,
  exception,
  existingAppointments,
}) {
  // Día cerrado por horario semanal o por excepción (festivo/vacaciones)
  if (exception?.is_closed) return [];
  if (!workingHoursForDay || !workingHoursForDay.is_active) return [];

  const start = exception?.custom_start_time || workingHoursForDay.start_time;
  const end = exception?.custom_end_time || workingHoursForDay.end_time;

  const grid = generateTimeGrid(start, end, slotDurationMinutes);

  return grid.map(time => {
    const slotStart = toMinutes(time);
    const slotEnd = slotStart + treatmentDurationMinutes;

    // Un slot solo es válido si el tratamiento completo cabe antes de que cierre la agenda
    const dayEnd = toMinutes(end);
    if (slotEnd > dayEnd) {
      return { time: time.slice(0, 5), available: false, reason: "closes_before_done" };
    }

    // No debe solaparse con ninguna cita ya existente ese día
    const overlaps = hasOverlap(slotStart, slotEnd, existingAppointments);

    return { time: time.slice(0, 5), available: !overlaps, reason: overlaps ? "booked" : null };
  });
}
