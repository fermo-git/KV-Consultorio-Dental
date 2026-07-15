import { createContext, useContext, useEffect, useState } from "react";
import type { Appointment, AppStatus, Treatment } from "./types";
import {
  fetchAppointments, createAppointment, updateAppointmentStatus, rescheduleAppointment,
  fetchTreatments, fetchClinicSettings, type ClinicSettings,
} from "./api";
import { useAuth } from "./auth";

type AppContextValue = {
  appointments: Appointment[];
  loading: boolean;
  error: string | null;
  loadAppointments: () => Promise<void>;
  addAppointment: (a: Omit<Appointment, "id" | "createdAt" | "status"> & { date: Date }) => Promise<void>;
  updateStatus: (id: string, status: AppStatus) => Promise<void>;
  reschedule: (id: string, date: string, time: string) => Promise<void>;
  treatments: Treatment[];
  treatmentsLoading: boolean;
  treatmentsError: string | null;
  clinicSettings: ClinicSettings | null;
  clinicSettingsLoading: boolean;
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const { token } = useAuth();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [treatments, setTreatments] = useState<Treatment[]>([]);
  const [treatmentsLoading, setTreatmentsLoading] = useState(true);
  const [treatmentsError, setTreatmentsError] = useState<string | null>(null);

  // El catálogo de tratamientos es información pública (se muestra en la home,
  // el footer y el formulario de reserva), así que a diferencia de las citas
  // sí se puede cargar apenas se abre el sitio, sin esperar ningún login.
  // Ahora vive en la tabla `treatments` de MySQL, no hardcodeado en data.ts.
  useEffect(() => {
    async function loadTreatments() {
      try {
        setTreatmentsLoading(true);
        setTreatmentsError(null);
        const data = await fetchTreatments();
        setTreatments(data);
      } catch (err) {
        setTreatmentsError(
          err instanceof Error ? err.message : "No se pudo cargar el catálogo de tratamientos."
        );
      } finally {
        setTreatmentsLoading(false);
      }
    }
    loadTreatments();
  }, []);

  const [clinicSettings, setClinicSettings] = useState<ClinicSettings | null>(null);
  const [clinicSettingsLoading, setClinicSettingsLoading] = useState(true);

  // También pública: el nombre, contacto y horario reales del consultorio,
  // configurados en clinic_settings/working_hours, en vez de datos de ejemplo
  // hardcodeados en el footer.
  useEffect(() => {
    async function loadClinicSettings() {
      try {
        setClinicSettingsLoading(true);
        const data = await fetchClinicSettings();
        setClinicSettings(data);
      } catch {
        setClinicSettings(null); // el sitio sigue funcionando aunque esto falle
      } finally {
        setClinicSettingsLoading(false);
      }
    }
    loadClinicSettings();
  }, []);

  // IMPORTANTE (OWASP A01 — control de acceso roto): antes esto se cargaba
  // automáticamente al montar la app, en CUALQUIER página del sitio público,
  // sin pedir sesión. Eso exponía nombres, teléfonos y correos de pacientes
  // a cualquier visitante. Ahora solo se puede llamar con un token válido,
  // y quien la invoca (el panel de administración) es responsable de
  // llamarla después de un login exitoso.
  const loadAppointments = async () => {
    if (!token) return;
    try {
      setLoading(true);
      setError(null);
      const data = await fetchAppointments(token);
      setAppointments(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar las citas.");
    } finally {
      setLoading(false);
    }
  };

  // Público: lo usa el formulario de reserva, no requiere sesión.
  const addAppointment = async (a: Omit<Appointment, "id" | "createdAt" | "status"> & { date: Date }) => {
    try {
      setError(null);
      const newAppointment = await createAppointment(a);
      setAppointments(prev => [newAppointment, ...prev]);
    } catch (err) {
      const message = err instanceof Error ? err.message : "No se pudo guardar la cita.";
      setError(message);
      throw new Error(message); // se relanza para que el formulario también pueda reaccionar
    }
  };

  // Protegido: requiere sesión de administración.
  const updateStatus = async (id: string, status: AppStatus) => {
    if (!token) throw new Error("Sesión expirada. Inicia sesión de nuevo.");
    try {
      setError(null);
      const updated = await updateAppointmentStatus(id, status, token);
      setAppointments(prev => prev.map(a => (a.id === id ? updated : a)));
    } catch (err) {
      const message = err instanceof Error ? err.message : "No se pudo actualizar la cita.";
      setError(message);
      throw new Error(message);
    }
  };

  // Protegido: requiere sesión de administración. La doctora la usa para mover
  // una cita (típicamente para hacerle espacio a una urgente).
  const reschedule = async (id: string, date: string, time: string) => {
    if (!token) throw new Error("Sesión expirada. Inicia sesión de nuevo.");
    try {
      setError(null);
      const updated = await rescheduleAppointment(id, date, time, token);
      setAppointments(prev => prev.map(a => (a.id === id ? updated : a)));
    } catch (err) {
      const message = err instanceof Error ? err.message : "No se pudo reprogramar la cita.";
      setError(message);
      throw new Error(message);
    }
  };

  return (
    <AppContext.Provider
      value={{
        appointments, loading, error, loadAppointments, addAppointment, updateStatus, reschedule,
        treatments, treatmentsLoading, treatmentsError,
        clinicSettings, clinicSettingsLoading,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useAppContext() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useAppContext must be used within AppProvider");
  return ctx;
}
