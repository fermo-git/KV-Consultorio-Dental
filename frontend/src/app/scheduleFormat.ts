import type { ClinicWorkingHours } from "./api";

const SHORT_DAY = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

// Convierte el arreglo de working_hours en un texto corto para el footer,
// colapsando días consecutivos con el mismo horario (ej. "Lun–Sáb 10:00–19:00")
// en vez de listar los 7 días uno por uno.
export function formatWorkingHours(hours: ClinicWorkingHours[]): string {
  const active = hours.filter(h => h.isActive);
  if (active.length === 0) return "Consulta nuestro horario por teléfono";

  // Agrupa días consecutivos (en orden Lu-Ma-Mi-Ju-Vi-Sa-Do) que comparten el mismo horario.
  const orderedByWeekStart = [1, 2, 3, 4, 5, 6, 0]; // lunes primero, domingo al final
  const sorted = orderedByWeekStart
    .map(day => active.find(h => h.dayOfWeek === day))
    .filter((h): h is ClinicWorkingHours => !!h);

  if (sorted.length === 0) return "Consulta nuestro horario por teléfono";

  const groups: { days: number[]; startTime: string; endTime: string }[] = [];
  for (const h of sorted) {
    const last = groups[groups.length - 1];
    if (last && last.startTime === h.startTime && last.endTime === h.endTime) {
      last.days.push(h.dayOfWeek);
    } else {
      groups.push({ days: [h.dayOfWeek], startTime: h.startTime, endTime: h.endTime });
    }
  }

  return groups
    .map(g => {
      const label = g.days.length === 1
        ? SHORT_DAY[g.days[0]]
        : `${SHORT_DAY[g.days[0]]}–${SHORT_DAY[g.days[g.days.length - 1]]}`;
      return `${label} ${g.startTime}–${g.endTime}`;
    })
    .join(" · ");
}
