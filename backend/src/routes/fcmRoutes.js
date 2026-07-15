import { Router } from "express";
import { registerToken, removeToken, listTokenCount } from "../controllers/fcmController.js";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { registerTokenValidators } from "../validators/fcmValidators.js";

const router = Router();

// Todo este router es solo para la doctora (panel de administración) — el
// flujo de reserva del paciente no toca estos endpoints.
router.use(requireAuth);

router.get("/status", listTokenCount);
router.post("/register", registerTokenValidators, validate, registerToken);
// POST en vez de DELETE a propósito: el resto de la API (y el CORS
// configurado en app.js) solo permite GET/POST/PATCH.
router.post("/unregister", registerTokenValidators, validate, removeToken);

export default router;
