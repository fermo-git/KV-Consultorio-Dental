import { pool } from "../config/db.js";
import { asyncHandler } from "../middleware/errorHandler.js";

// GET /api/treatments — público, lo consume la página de reserva
export const listTreatments = asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT id, name, description, duration_minutes AS duration, price, icon, color
     FROM treatments
     WHERE is_active = TRUE
     ORDER BY display_order ASC, name ASC`
  );
  res.json(rows);
});
