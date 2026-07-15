import { Router } from "express";
import rateLimit from "express-rate-limit";
import { login, me } from "../controllers/authController.js";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { loginValidators } from "../validators/authValidators.js";

const router = Router();

// Máximo 10 intentos de login cada 15 min por IP, para frenar fuerza bruta
// contra la contraseña de administración. Esto es ADEMÁS del bloqueo por
// cuenta (ver authController) — uno frena por IP, el otro por usuario.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Demasiados intentos. Espera unos minutos e inténtalo de nuevo." },
});

router.post("/login", loginLimiter, loginValidators, validate, login);
router.get("/me", requireAuth, me);

export default router;
