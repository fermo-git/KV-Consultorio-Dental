import dns from "node:dns";
import { app } from "./src/app.js";
import { env } from "./src/config/env.js";
import { checkDbConnection } from "./src/config/db.js";
import { startReminderJob } from "./src/jobs/reminderJob.js";

// Node 18+ intenta IPv4 e IPv6 casi al mismo tiempo al conectar ("Happy
// Eyeballs"), y en Windows eso a veces se cuelga esperando una respuesta
// IPv6 que nunca llega (adaptadores de VPN/Docker/Hyper-V confunden al
// resolutor), aunque el IPv4 esté perfectamente disponible — así se ve el
// típico "queryA ETIMEDOUT" al mandar el correo de alerta por SMTP. Forzar
// IPv4 primero evita ese cuelgue. No afecta nada en el VPS (Linux no tiene
// este problema), es puramente una salvaguarda para desarrollo en Windows.
dns.setDefaultResultOrder("ipv4first");

async function start() {
  try {
    await checkDbConnection();
    console.log("✔ Conexión a MySQL verificada");
  } catch (err) {
    console.error("✘ No se pudo conectar a MySQL. Revisa tu .env:", err.message);
    process.exit(1);
  }

  startReminderJob();

  app.listen(env.port, () => {
    console.log(`✔ API escuchando en http://localhost:${env.port}`);
  });
}

start();
