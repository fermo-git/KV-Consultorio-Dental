import { body } from "express-validator";

// Los tokens de FCM en la práctica rondan 140-200+ caracteres y usan un
// alfabeto amplio (letras, números, ':', '_', '-'), así que solo se valida
// longitud razonable y tipo — intentar adivinar un formato exacto es frágil
// y Google lo cambia sin avisar entre versiones del SDK.
export const registerTokenValidators = [
  body("fcmToken")
    .trim()
    .notEmpty().withMessage("Falta el token de notificaciones.")
    .isLength({ min: 20, max: 255 }).withMessage("Token de notificaciones inválido.")
    .matches(/^[A-Za-z0-9_:.\-]+$/).withMessage("Token de notificaciones inválido."),
];
