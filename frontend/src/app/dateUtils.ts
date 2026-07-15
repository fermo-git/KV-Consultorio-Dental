// ─────────────────────────────────────────────────────────────────────────
// Las fechas de citas son "fechas de calendario" (un día, sin hora asociada
// en sí mismas) — el problema es que JS Date SIEMPRE es un instante con hora
// y zona horaria. Si construimos el Date a partir del ISO en UTC que manda
// el backend (ej. "2026-07-14T00:00:00.000Z") y luego usamos .getDate() /
// .getMonth() (que son en hora LOCAL del navegador), en cualquier zona horaria
// detrás de UTC (como México, UTC-6) esa medianoche UTC cae la tarde/noche
// del día ANTERIOR en hora local — por eso una cita del 14 se mostraba como 13.
//
// La solución: nunca dejar que estas fechas "de calendario" pasen por UTC.
// Siempre se construyen y se leen en hora LOCAL del navegador.
// ─────────────────────────────────────────────────────────────────────────

// String 'YYYY-MM-DD' (o un ISO completo, se usan solo los primeros 10
// caracteres) → Date anclado a medianoche LOCAL. A partir de aquí, .getDate(),
// .getMonth(), .getFullYear(), .getDay() siempre dan el día correcto.
export function parseDateOnly(value: string): Date {
  const [y, m, d] = value.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
}

// Date → string 'YYYY-MM-DD' usando los getters LOCALES (nunca .toISOString(),
// que convierte a UTC y puede correr el día un día hacia atrás o adelante
// según la zona horaria del navegador).
export function toDateOnlyString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
