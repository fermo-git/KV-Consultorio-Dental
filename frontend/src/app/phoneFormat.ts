// El teléfono se guarda y se valida como 10 dígitos seguidos, sin espacios
// ni símbolos (ver FIELD_LIMITS en Reservar.tsx y el validador del backend).
// Esta función es solo para MOSTRARLO de forma legible ("653 129 0894") en
// pantallas de solo lectura — nunca se usa para el valor que se guarda o se
// manda al servidor.
export function formatPhoneDisplay(phone: string): string {
  const digits = phone.replace(/[^0-9]/g, "");
  if (digits.length !== 10) return phone;
  return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
}
