import mysql from "mysql2/promise";
import { env } from "./env.js";

// Pool de conexiones: reutiliza conexiones en vez de abrir una por request,
// que es lo que de verdad importa para rendimiento en producción.
export const pool = mysql.createPool({
  host: env.db.host,
  port: env.db.port,
  user: env.db.user,
  password: env.db.password,
  database: env.db.database,
  waitForConnections: true,
  connectionLimit: env.db.connectionLimit,
  queueLimit: 0,
  dateStrings: false,
  timezone: "Z",
});

// Refuerza sql_mode estricto en cada conexión nueva del pool: sin esto, un valor
// que exceda el largo de una columna se trunca en silencio en vez de dar error.
// Esto es defensa en profundidad junto con los CHECK constraints del esquema (A04).
pool.on("connection", connection => {
  connection.query(
    "SET SESSION sql_mode = 'STRICT_TRANS_TABLES,NO_ZERO_DATE,NO_ZERO_IN_DATE,ERROR_FOR_DIVISION_BY_ZERO'"
  );
});

export async function checkDbConnection() {
  const conn = await pool.getConnection();
  try {
    await conn.query("SELECT 1");
  } finally {
    conn.release();
  }
}
