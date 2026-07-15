// ─────────────────────────────────────────────────────────────────────────
// api.ts — Cliente HTTP hacia el backend real (Node/Express + MySQL)
//
// Antes esto simulaba el backend en localStorage; ahora habla con la API
// real. Las páginas y el context no necesitan cambios porque ya estaban
// escritos contra funciones async con try/catch.
// ─────────────────────────────────────────────────────────────────────────

import type { Appointment, AppStatus, Treatment } from "./types";
import { API_BASE_URL } from "./config";
import { parseDateOnly, toDateOnlyString } from "./dateUtils";

type RawAppointment = {
  id: number;
  patientName: string;
  phone: string;
  email: string | null;
  treatment: string;
  date: string;
  time: string;
  notes: string | null;
  status: AppStatus;
  isUrgent: boolean;
  createdAt: string;
};

function mapAppointment(raw: RawAppointment): Appointment {
  return {
    id: String(raw.id),
    patientName: raw.patientName,
    phone: raw.phone,
    email: raw.email || "",
    treatment: raw.treatment,
    date: parseDateOnly(raw.date),
    time: raw.time,
    notes: raw.notes || "",
    status: raw.status,
    isUrgent: !!raw.isUrgent,
    createdAt: new Date(raw.createdAt),
  };
}

// Lanza un Error con el mensaje que mandó el backend (o uno genérico) en vez
// de dejar pasar un error crudo de fetch/JSON hacia la UI.
async function handleResponse<T>(res: Response): Promise<T> {
  if (res.ok) return (await res.json()) as T;

  let message = "Ocurrió un error inesperado. Inténtalo de nuevo.";
  try {
    const body = await res.json();
    if (body?.error) message = body.error;
  } catch {
    // el backend no devolvió JSON (ej. caída total del servidor); nos quedamos con el mensaje genérico
  }
  throw new Error(message);
}

// ── Auth ─────────────────────────────────────────────────────────────────

export type AdminInfo = { id: number; fullName: string; email: string; role: string };

export async function login(email: string, password: string): Promise<{ token: string; admin: AdminInfo }> {
  const res = await fetch(`${API_BASE_URL}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  return handleResponse(res);
}

// ── Citas ────────────────────────────────────────────────────────────────

// GET /api/appointments — requiere sesión de administración
export async function fetchAppointments(token: string): Promise<Appointment[]> {
  const res = await fetch(`${API_BASE_URL}/appointments`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const raw = await handleResponse<RawAppointment[]>(res);
  return raw.map(mapAppointment);
}

// POST /api/appointments — público, lo usa el formulario de reserva
export async function createAppointment(
  data: Omit<Appointment, "id" | "createdAt" | "status"> & { date: Date }
): Promise<Appointment> {
  const res = await fetch(`${API_BASE_URL}/appointments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      patientName: data.patientName,
      phone: data.phone,
      email: data.email || undefined,
      treatment: data.treatment,
      date: toDateOnlyString(data.date), // YYYY-MM-DD, sin pasar por UTC
      time: data.time,
      notes: data.notes || undefined,
      isUrgent: data.isUrgent || undefined,
    }),
  });
  const raw = await handleResponse<RawAppointment>(res);
  return mapAppointment(raw);
}

// PATCH /api/appointments/:id/status — requiere sesión de administración
export async function updateAppointmentStatus(
  id: string,
  status: AppStatus,
  token: string
): Promise<Appointment> {
  const res = await fetch(`${API_BASE_URL}/appointments/${id}/status`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ status }),
  });
  const raw = await handleResponse<RawAppointment>(res);
  return mapAppointment(raw);
}

// PATCH /api/appointments/:id/reschedule — requiere sesión de administración.
// La doctora la usa para mover una cita a otra fecha/hora (típicamente para
// hacerle espacio a una cita marcada como urgente).
export async function rescheduleAppointment(
  id: string,
  date: string,
  time: string,
  token: string
): Promise<Appointment> {
  const res = await fetch(`${API_BASE_URL}/appointments/${id}/reschedule`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ date, time }),
  });
  const raw = await handleResponse<RawAppointment>(res);
  return mapAppointment(raw);
}

// ── Disponibilidad ───────────────────────────────────────────────────────

export type AvailabilitySlot = { time: string; available: boolean; reason: "booked" | "closes_before_done" | "past" | null };

export async function fetchAvailability(
  date: string,
  treatmentId: string
): Promise<AvailabilitySlot[]> {
  const res = await fetch(
    `${API_BASE_URL}/availability?date=${encodeURIComponent(date)}&treatmentId=${encodeURIComponent(treatmentId)}`
  );
  const body = await handleResponse<{ date: string; slots: AvailabilitySlot[] }>(res);
  return body.slots;
}

// ── Tratamientos ─────────────────────────────────────────────────────────

type RawTreatment = {
  id: string;
  name: string;
  description: string;
  duration: number; // duration_minutes, tal cual lo manda el backend
  price: string | null;
  icon: string;
  color: string;
};

// GET /api/availability/next — público, próxima disponibilidad general (teaser del home)
export async function fetchNextAvailability(): Promise<{ date: string | null; time: string | null }> {
  const res = await fetch(`${API_BASE_URL}/availability/next`);
  return handleResponse(res);
}

// GET /api/treatments — público, catálogo administrado desde la base de datos
export async function fetchTreatments(): Promise<Treatment[]> {
  const res = await fetch(`${API_BASE_URL}/treatments`);
  const raw = await handleResponse<RawTreatment[]>(res);
  return raw.map(t => ({
    id: t.id,
    name: t.name,
    description: t.description,
    duration: `${t.duration} min`, // mantiene el mismo formato que ya esperaba la UI
    icon: t.icon,
    color: t.color,
    // El backend lo manda como string (DECIMAL de MySQL vía mysql2 llega como
    // texto para no perder precisión) — se convierte aquí. Hoy todos los
    // tratamientos tienen price=NULL en la BD, así que esto no se ve en
    // ningún lado todavía, pero ya no se descarta si más adelante se cargan
    // precios reales.
    price: t.price !== null ? Number(t.price) : null,
  }));
}

// ── Configuración del consultorio ────────────────────────────────────────

export type ClinicWorkingHours = {
  dayOfWeek: number;
  dayName: string;
  startTime: string;
  endTime: string;
  isActive: boolean;
};

export type ClinicSettings = {
  clinicName: string | null;
  dentistName: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  workingHours: ClinicWorkingHours[];
};

// GET /api/clinic-settings — público, lo consume el home y el footer del sitio
export async function fetchClinicSettings(): Promise<ClinicSettings> {
  const res = await fetch(`${API_BASE_URL}/clinic-settings`);
  return handleResponse<ClinicSettings>(res);
}

// ── Notificaciones push (FCM) — SOLO para la doctora ────────────────────

// GET /api/fcm/status — requiere sesión; cuántos dispositivos de ESTA
// cuenta tienen push activado (no distingue cuál es "este" dispositivo,
// solo el total — ver push.ts para cómo se usa junto con Notification.permission).
export async function fetchFcmDeviceCount(token: string): Promise<number> {
  const res = await fetch(`${API_BASE_URL}/fcm/status`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await handleResponse<{ deviceCount: number }>(res);
  return body.deviceCount;
}

// POST /api/fcm/register — requiere sesión; registra/actualiza el token de
// push de este dispositivo tras aceptar el permiso del navegador.
export async function registerFcmToken(fcmToken: string, token: string): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/fcm/register`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ fcmToken }),
  });
  await handleResponse(res);
}

// POST /api/fcm/unregister — requiere sesión; da de baja el push en este dispositivo.
export async function unregisterFcmToken(fcmToken: string, token: string): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/fcm/unregister`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ fcmToken }),
  });
  await handleResponse(res);
}
