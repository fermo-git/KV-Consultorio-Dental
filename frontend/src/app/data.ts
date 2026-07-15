// El catálogo de tratamientos y los horarios disponibles ya NO viven aquí —
// se administran en las tablas `treatments` y `working_hours` de MySQL, y se
// consumen vía GET /api/treatments y GET /api/availability (ver api.ts y
// context.tsx). Esto evita tener el mismo dato duplicado y desincronizado
// entre el frontend y la base de datos.

export const MONTHS = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];
export const DAYS = ["Lu", "Ma", "Mi", "Ju", "Vi", "Sá", "Do"];
