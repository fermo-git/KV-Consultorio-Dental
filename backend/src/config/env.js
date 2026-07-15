import "dotenv/config";

function required(name, fallback) {
  const value = process.env[name] ?? fallback;
  if (value === undefined) {
    throw new Error(`Falta la variable de entorno requerida: ${name}`);
  }
  return value;
}

export const env = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || "development",
  corsOrigin: process.env.CORS_ORIGIN || "http://localhost:5173",

  db: {
    host: required("DB_HOST", "localhost"),
    port: Number(process.env.DB_PORT || 3306),
    user: required("DB_USER"),
    password: required("DB_PASSWORD"),
    database: required("DB_NAME"),
    connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 10),
  },

  jwt: {
    secret: required("JWT_SECRET"),
    expiresIn: process.env.JWT_EXPIRES_IN || "8h",
  },

  // Alertas de citas urgentes / recordatorios. Son OPCIONALES a propósito: si
  // no están configuradas, el sistema sigue funcionando normal, solo no manda
  // la alerta (y lo deja registrado en notification_log/security_log en vez
  // de tronar la reserva del paciente por un problema de correo).
  smtp: {
    host: process.env.SMTP_HOST || null,
    port: Number(process.env.SMTP_PORT || 587),
    user: process.env.SMTP_USER || null,
    password: process.env.SMTP_PASSWORD || null,
    from: process.env.SMTP_FROM || process.env.SMTP_USER || null,
  },

  // Push notifications (Firebase Cloud Messaging) para la doctora. También
  // OPCIONAL como smtp: si no está configurado, el sistema sigue funcionando
  // normal, solo no manda el push (ver notificationService.js).
  // El JSON de la cuenta de servicio se guarda en base64 en una sola línea
  // porque el JSON crudo tiene saltos de línea dentro de `private_key`, que
  // no sobreviven bien copiados y pegados en un archivo .env.
  // Generarlo con: base64 -w0 tu-service-account.json  (Linux/Mac: base64 -b0 en algunos sistemas)
  firebase: {
    serviceAccountBase64: process.env.FIREBASE_SERVICE_ACCOUNT_BASE64 || null,
  },
};

// Un JWT_SECRET corto o el placeholder del .env.example dejaría los tokens
// falsificables por fuerza bruta. Falla rápido en vez de arrancar inseguro (A02).
if (env.jwt.secret.length < 32) {
  throw new Error(
    "JWT_SECRET es demasiado corto (mínimo 32 caracteres). Genera uno con: node -e \"console.log(require('crypto').randomBytes(48).toString('hex'))\""
  );
}
