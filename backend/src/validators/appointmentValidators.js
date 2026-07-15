import { body, param, query } from "express-validator";

// Los límites de aquí DEBEN coincidir con los VARCHAR del esquema SQL.
// Validar en la API evita el viaje redondo de un error de base de datos,
// pero la base de datos sigue siendo la última línea de defensa (CHECK constraints).
const TREATMENT_ID_RE = /^[a-z0-9-]+$/;
// Solo dígitos, exactamente 10 — el consultorio opera únicamente en
// Sonora/Hermosillo, así que no hace falta lada de país (+52), espacios ni
// símbolos. Debe coincidir con el CHECK constraint `chk_patients_phone_fmt`
// y con el `maxLength`/patrón del formulario en el frontend.
const PHONE_RE = /^[0-9]{10}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export const createAppointmentValidators = [
  body("patientName")
    .trim()
    .notEmpty().withMessage("El nombre es obligatorio.")
    .isLength({ min: 2, max: 150 }).withMessage("El nombre debe tener entre 2 y 150 caracteres.")
    .matches(/^[\p{L}\s'.-]+$/u).withMessage("El nombre solo puede contener letras y espacios."),

  body("phone")
    .trim()
    .notEmpty().withMessage("El teléfono es obligatorio.")
    // Normaliza antes de validar: si llega con espacios, guiones o
    // paréntesis (ej. pegado desde contactos), se limpia a solo dígitos.
    // Así seguimos aceptando lo que el usuario pegue, pero SIEMPRE
    // guardamos y validamos el mismo formato: 10 dígitos, nada más.
    .customSanitizer(value => (typeof value === "string" ? value.replace(/[^0-9]/g, "") : value))
    .matches(PHONE_RE).withMessage("El teléfono debe tener exactamente 10 dígitos, sin espacios ni símbolos."),

  body("email")
    .optional({ values: "falsy" })
    .trim()
    .isLength({ max: 150 }).withMessage("El correo no puede superar los 150 caracteres.")
    .isEmail().withMessage("El correo no es válido.")
    .normalizeEmail(),

  body("treatment")
    .trim()
    .notEmpty().withMessage("Debes seleccionar un tratamiento.")
    .isLength({ max: 40 })
    .matches(TREATMENT_ID_RE).withMessage("Tratamiento inválido."),

  body("date")
    .matches(DATE_RE).withMessage("La fecha debe tener el formato YYYY-MM-DD.")
    .custom(value => {
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const picked = new Date(`${value}T00:00:00`);
      if (Number.isNaN(picked.getTime()) || picked < today) {
        throw new Error("La fecha debe ser hoy o una fecha futura.");
      }
      return true;
    }),

  body("time")
    .matches(TIME_RE).withMessage("La hora debe tener el formato HH:MM."),

  body("notes")
    .optional({ values: "falsy" })
    .trim()
    .isLength({ max: 500 }).withMessage("Las notas no pueden superar los 500 caracteres.")
    // NOTA sobre XSS/HTML injection: a propósito NO usamos aquí .escape().
    // .escape() convierte < > & ' " en entidades HTML y las guarda así en la
    // base de datos — eso corrompe visualmente el texto (se vería "no me
    // gusta&#x27;s" en vez de "no me gusta's") tanto en el panel como en las
    // alertas de correo/push en texto plano. La protección real contra
    // XSS ya la da React: cuando el frontend hace `{appt.notes}` en JSX,
    // React escapa el texto automáticamente al renderizar — nunca se
    // interpreta como HTML. Ningún componente usa dangerouslySetInnerHTML.
    // Aquí solo quitamos caracteres de control invisibles (saltos de línea
    // raros, bytes nulos) que no aportan nada legítimo a una nota de cita.
    .stripLow(),

  body("isUrgent")
    .optional()
    .isBoolean().withMessage("isUrgent debe ser verdadero o falso.")
    .toBoolean(),
];

export const rescheduleValidators = [
  param("id").isInt({ min: 1 }).withMessage("Id de cita inválido."),
  body("date")
    .matches(DATE_RE).withMessage("La fecha debe tener el formato YYYY-MM-DD.")
    .custom(value => {
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const picked = new Date(`${value}T00:00:00`);
      if (Number.isNaN(picked.getTime()) || picked < today) {
        throw new Error("La nueva fecha debe ser hoy o una fecha futura.");
      }
      return true;
    }),
  body("time")
    .matches(TIME_RE).withMessage("La hora debe tener el formato HH:MM."),
];

export const listAppointmentsValidators = [
  query("status")
    .optional()
    .isIn(["pendiente", "confirmada", "completada", "cancelada"]).withMessage("Estado inválido."),
  query("treatmentId")
    .optional()
    .isLength({ max: 40 }).matches(TREATMENT_ID_RE).withMessage("Tratamiento inválido."),
];

export const updateStatusValidators = [
  param("id").isInt({ min: 1 }).withMessage("Id de cita inválido."),
  body("status")
    .isIn(["pendiente", "confirmada", "completada", "cancelada"]).withMessage("Estado inválido."),
];

export const availabilityValidators = [
  query("date").matches(DATE_RE).withMessage("La fecha debe tener el formato YYYY-MM-DD."),
  query("treatmentId")
    .trim()
    .notEmpty().withMessage("Debes indicar el tratamiento.")
    .isLength({ max: 40 }).matches(TREATMENT_ID_RE).withMessage("Tratamiento inválido."),
];
