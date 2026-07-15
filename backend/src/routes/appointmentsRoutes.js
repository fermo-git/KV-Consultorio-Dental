import { Router } from "express";
import rateLimit from "express-rate-limit";
import {
  listAppointments,
  createAppointment,
  updateAppointmentStatus,
  rescheduleAppointment,
} from "../controllers/appointmentsController.js";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import {
  createAppointmentValidators,
  listAppointmentsValidators,
  updateStatusValidators,
  rescheduleValidators,
} from "../validators/appointmentValidators.js";

const router = Router();

// Limita cuántas citas puede crear una misma IP en poco tiempo (evita spam del formulario público)
const bookingLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Demasiadas solicitudes de reserva. Inténtalo más tarde." },
});

router.get("/", requireAuth, listAppointmentsValidators, validate, listAppointments);
router.post("/", bookingLimiter, createAppointmentValidators, validate, createAppointment);
router.patch("/:id/status", requireAuth, updateStatusValidators, validate, updateAppointmentStatus);
router.patch("/:id/reschedule", requireAuth, rescheduleValidators, validate, rescheduleAppointment);

export default router;
