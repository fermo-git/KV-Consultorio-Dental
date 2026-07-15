import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { pool } from "../config/db.js";
import { env } from "../config/env.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

async function logSecurityEvent(conn, { eventType, email, req, details }) {
  await conn.query(
    `INSERT INTO security_log (event_type, admin_email, ip_address, user_agent, details)
     VALUES (?, ?, ?, ?, ?)`,
    [eventType, email || null, req.ip, (req.get("user-agent") || "").slice(0, 255), details || null]
  );
}

// POST /api/auth/login
export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const conn = await pool.getConnection();
  try {
    const [rows] = await conn.query(
      `SELECT id, full_name, email, password_hash, role, is_active,
              failed_login_attempts, locked_until
       FROM admin_users WHERE email = ? LIMIT 1`,
      [email]
    );
    const admin = rows[0];

    // Mensaje genérico a propósito en TODOS los casos de abajo: no revelar
    // si fue el correo, la contraseña, o un bloqueo lo que falló (A07).
    const genericError = () => new HttpError(401, "Correo o contraseña incorrectos.");

    if (!admin || !admin.is_active) {
      await logSecurityEvent(conn, { eventType: "login_failed", email, req, details: "usuario inexistente o inactivo" });
      throw genericError();
    }

    if (admin.locked_until && new Date(admin.locked_until) > new Date()) {
      await logSecurityEvent(conn, { eventType: "login_failed", email, req, details: "cuenta bloqueada temporalmente" });
      throw new HttpError(429, "Cuenta bloqueada temporalmente por varios intentos fallidos. Intenta en unos minutos.");
    }

    const valid = await bcrypt.compare(password, admin.password_hash);

    if (!valid) {
      const attempts = admin.failed_login_attempts + 1;
      const lock = attempts >= MAX_FAILED_ATTEMPTS;

      await conn.query(
        `UPDATE admin_users
         SET failed_login_attempts = ?,
             locked_until = ${lock ? "DATE_ADD(NOW(), INTERVAL ? MINUTE)" : "locked_until"}
         WHERE id = ?`,
        lock ? [attempts, LOCK_MINUTES, admin.id] : [attempts, admin.id]
      );

      await logSecurityEvent(conn, {
        eventType: lock ? "account_locked" : "login_failed",
        email, req,
        details: `intento ${attempts}/${MAX_FAILED_ATTEMPTS}`,
      });
      throw genericError();
    }

    // Login correcto: resetea contador de intentos fallidos
    await conn.query(
      "UPDATE admin_users SET failed_login_attempts = 0, locked_until = NULL, last_login_at = NOW() WHERE id = ?",
      [admin.id]
    );
    await logSecurityEvent(conn, { eventType: "login_success", email, req });

    const token = jwt.sign(
      { id: admin.id, email: admin.email, role: admin.role },
      env.jwt.secret,
      { expiresIn: env.jwt.expiresIn, algorithm: "HS256" }
    );

    res.json({
      token,
      admin: { id: admin.id, fullName: admin.full_name, email: admin.email, role: admin.role },
    });
  } finally {
    conn.release();
  }
});

// GET /api/auth/me — para que el frontend valide el token al recargar la página
export const me = asyncHandler(async (req, res) => {
  res.json({ admin: req.admin });
});
