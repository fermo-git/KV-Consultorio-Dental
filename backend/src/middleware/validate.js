import { validationResult } from "express-validator";

// Se coloca después de las cadenas de validación en cada ruta.
// Si algo falló, corta antes de llegar al controlador (A03/A04: nunca confiar
// en input del cliente, sea el formulario público o el panel de administración).
export function validate(req, res, next) {
  const result = validationResult(req);
  if (result.isEmpty()) return next();

  const firstError = result.array({ onlyFirstError: true })[0];
  res.status(400).json({
    error: firstError.msg,
    field: firstError.path,
  });
}
