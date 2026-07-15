import { body } from "express-validator";

export const loginValidators = [
  body("email")
    .trim()
    .notEmpty().withMessage("El correo es obligatorio.")
    .isLength({ max: 150 }).withMessage("El correo no puede superar los 150 caracteres.")
    .isEmail().withMessage("El correo no es válido.")
    .normalizeEmail(),

  // OJO: aquí solo validamos longitud/presencia, NUNCA el contenido de la contraseña
  // en sí (no revelar reglas de complejidad en el mensaje de error del login).
  // bcrypt ignora todo lo que pase de 72 bytes, así que ese es el tope real.
  body("password")
    .notEmpty().withMessage("La contraseña es obligatoria.")
    .isLength({ min: 8, max: 72 }).withMessage("Credenciales inválidas."),
];
