import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { env } from "./config/env.js";
import { errorHandler } from "./middleware/errorHandler.js";

import authRoutes from "./routes/authRoutes.js";
import treatmentsRoutes from "./routes/treatmentsRoutes.js";
import availabilityRoutes from "./routes/availabilityRoutes.js";
import appointmentsRoutes from "./routes/appointmentsRoutes.js";
import clinicSettingsRoutes from "./routes/clinicSettingsRoutes.js";
import fcmRoutes from "./routes/fcmRoutes.js";

export const app = express();

// Solo confía en el header X-Forwarded-For si de verdad hay un reverse proxy
// (nginx) delante. Sin esto, el rate-limit por IP se puede burlar falsificando
// ese header directamente contra Node (A05 — mala configuración de seguridad).
if (env.nodeEnv === "production") {
  app.set("trust proxy", 1);
}

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'none'"], // esta API solo devuelve JSON, no sirve HTML/JS propio
        frameAncestors: ["'none'"],
      },
    },
    crossOriginResourcePolicy: { policy: "same-site" },
  })
);

app.use(
  cors({
    origin: env.corsOrigin,
    methods: ["GET", "POST", "PATCH"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

// Límite de tamaño de body: nadie tiene por qué mandar más de 20kb a estos endpoints.
// Frena ataques de agotamiento de memoria/DoS con payloads gigantes (A04/A05).
app.use(express.json({ limit: "20kb" }));

// morgan no imprime el body ni las cabeceras (incluida Authorization) con estos formatos,
// así que el token JWT y las contraseñas nunca terminan en los logs.
app.use(morgan(env.nodeEnv === "development" ? "dev" : "combined"));

app.get("/api/health", (req, res) => res.json({ status: "ok" }));

app.use("/api/auth", authRoutes);
app.use("/api/treatments", treatmentsRoutes);
app.use("/api/availability", availabilityRoutes);
app.use("/api/appointments", appointmentsRoutes);
app.use("/api/clinic-settings", clinicSettingsRoutes);
app.use("/api/fcm", fcmRoutes);

app.use((req, res) => res.status(404).json({ error: "Ruta no encontrada." }));

// Siempre al final: captura errores lanzados por cualquier controlador.
app.use(errorHandler);
