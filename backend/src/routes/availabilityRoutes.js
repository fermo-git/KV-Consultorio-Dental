import { Router } from "express";
import { getAvailability, getNextAvailability } from "../controllers/availabilityController.js";
import { validate } from "../middleware/validate.js";
import { availabilityValidators } from "../validators/appointmentValidators.js";

const router = Router();

router.get("/next", getNextAvailability);
router.get("/", availabilityValidators, validate, getAvailability);

export default router;
