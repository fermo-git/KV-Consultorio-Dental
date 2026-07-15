import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

// Protege rutas de administración. Reemplaza al PIN "1234" hardcodeado
// del frontend: ahora el panel solo funciona con un token válido emitido
// tras un login real contra la tabla admin_users.
export function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const [scheme, token] = header.split(" ");

  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({ error: "No autenticado. Inicia sesión de nuevo." });
  }

  try {
    // algorithms fijo: sin esto, un token manipulado podría forzar un algoritmo
    // distinto (p.ej. "none") y saltarse la verificación de firma.
    const payload = jwt.verify(token, env.jwt.secret, { algorithms: ["HS256"] });
    req.admin = payload; // { id, email, role }
    next();
  } catch {
    return res.status(401).json({ error: "Sesión inválida o expirada. Inicia sesión de nuevo." });
  }
}
