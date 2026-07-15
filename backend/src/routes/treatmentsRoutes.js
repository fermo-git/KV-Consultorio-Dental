import { Router } from "express";
import { listTreatments } from "../controllers/treatmentsController.js";

const router = Router();

router.get("/", listTreatments);

export default router;
