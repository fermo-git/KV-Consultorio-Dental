// Manejador de errores centralizado. Cualquier `next(err)` o excepción
// dentro de un controlador async (ver asyncHandler) termina aquí.
export function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  console.error(err);

  // Choque con el UNIQUE(appointment_date, start_time): alguien más tomó ese horario primero.
  if (err.code === "ER_DUP_ENTRY") {
    return res.status(409).json({
      error: "Ese horario ya no está disponible. Por favor elige otro.",
    });
  }

  // FK inválida (ej. treatment_id que no existe) — no debe filtrar detalles del esquema.
  if (err.code === "ER_NO_REFERENCED_ROW_2" || err.code === "ER_NO_REFERENCED_ROW") {
    return res.status(400).json({ error: "Alguno de los datos enviados no es válido." });
  }

  // Cualquier CHECK constraint de la base de datos que se haya saltado la validación de la API
  // (defensa en profundidad: no debería pasar si la validación de arriba funciona bien).
  if (err.code === "ER_CHECK_CONSTRAINT_VIOLATED" || err.code === "WARN_DATA_TRUNCATED" || err.code === "ER_DATA_TOO_LONG") {
    return res.status(400).json({ error: "Alguno de los datos enviados no cumple el formato esperado." });
  }

  const status = err.status || 500;
  const message = status === 500 ? "Ocurrió un error inesperado en el servidor." : err.message;
  res.status(status).json({ error: message });
}

// Evita el try/catch repetido en cada controlador async.
export function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
