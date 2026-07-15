import { Router } from "express";
import { getClinicSettings } from "../controllers/clinicSettingsController.js";

const router = Router();

router.get("/", getClinicSettings);

export default router;
