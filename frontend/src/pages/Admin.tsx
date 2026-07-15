import { useState, useEffect } from "react";
import { Link } from "react-router";
import {
  Calendar,
  Clock,
  Check,
  X,
  ChevronRight,
  ChevronLeft,
  Phone,
  Mail,
  FileText,
  LogOut,
  Filter,
  CheckCircle,
  XCircle,
  AlertCircle,
  AlertTriangle,
  Users,
  Lock,
  Bell,
  BellOff,
  ArrowRightLeft,
  List,
  CalendarDays,
} from "lucide-react";
import { useAppContext } from "../app/context";
import { useAuth } from "../app/auth";
import { Breadcrumbs } from "../app/Breadcrumbs";
import {
  isPushSupportedByBrowser,
  activatePushOnThisDevice,
  deactivatePushOnThisDevice,
  listenForegroundPushMessages,
} from "../app/push";
import { MONTHS, DAYS } from "../app/data";
import { toDateOnlyString } from "../app/dateUtils";
import { formatPhoneDisplay } from "../app/phoneFormat";
import type { Appointment, AppStatus } from "../app/types";

// ── Status helpers ──────────────────────────────────────────────────────────
const statusConfig: Record<AppStatus, { label: string; classes: string; icon: React.ElementType }> = {
  pendiente: { label: "Pendiente", classes: "bg-yellow-100 text-yellow-700 border-yellow-200", icon: AlertCircle },
  confirmada: { label: "Confirmada", classes: "bg-secondary text-primary border-primary/20", icon: CheckCircle },
  completada: { label: "Completada", classes: "bg-green-100 text-green-700 border-green-200", icon: Check },
  cancelada: { label: "Cancelada", classes: "bg-red-100 text-red-600 border-red-200", icon: XCircle },
};

function StatusChip({ status }: { status: AppStatus }) {
  const { label, classes, icon: Icon } = statusConfig[status];
  return (
    <span className={["inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border", classes].join(" ")}>
      <Icon size={11} />
      {label}
    </span>
  );
}

function formatDate(d: Date) {
  return `${DAYS[(d.getDay() + 6) % 7]} ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
}

// ── Login Gate ──────────────────────────────────────────────────────────────
// Reemplaza al PIN de 4 dígitos hardcodeado en el bundle (visible con F12
// para cualquiera) por un login real: el backend valida contra admin_users
// con bcrypt, aplica rate-limit y bloquea la cuenta tras varios intentos
// fallidos (ver backend/src/controllers/authController.js).
function LoginGate() {
  const { login } = useAuth();
  const { clinicSettings } = useAppContext();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!email || !password) return;
    setSubmitting(true);
    setError(null);
    try {
      await login(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo iniciar sesión.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-5">
      <div className="bg-white rounded-3xl border border-border shadow-xl p-8 w-full max-w-sm">
        <div className="text-center mb-6">
          <div className="w-14 h-14 bg-secondary rounded-2xl flex items-center justify-center mx-auto mb-4">
            <Lock size={22} className="text-primary" />
          </div>
          <h2 className="text-xl text-foreground mb-1" style={{ fontFamily: "'Fraunces', serif" }}>
            Panel de administración
          </h2>
          <p className="text-muted-foreground text-sm">{clinicSettings?.dentistName || "Dra. Kenya Villagrana"}</p>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-600 text-sm rounded-xl px-4 py-3 mb-4">
            {error}
          </div>
        )}

        <div className="space-y-4 mb-6">
          <div>
            <label className="block text-xs font-semibold text-foreground mb-2 text-left">Correo electrónico</label>
            <input
              type="email"
              autoComplete="username"
              maxLength={150}
              value={email}
              onChange={e => setEmail(e.target.value)}
              onKeyDown={e => e.key === "Enter" && submit()}
              placeholder="doctora@ejemplo.com"
              className="w-full px-4 py-3 rounded-xl border-2 border-border bg-input-background text-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-foreground mb-2 text-left">Contraseña</label>
            <input
              type="password"
              autoComplete="current-password"
              maxLength={72}
              value={password}
              onChange={e => setPassword(e.target.value)}
              onKeyDown={e => e.key === "Enter" && submit()}
              placeholder="••••••••"
              className="w-full px-4 py-3 rounded-xl border-2 border-border bg-input-background text-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
            />
          </div>
        </div>

        <button
          onClick={submit}
          disabled={!email || !password || submitting}
          className="w-full py-3 bg-primary text-primary-foreground rounded-xl font-semibold text-sm hover:bg-primary/90 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {submitting ? "Entrando..." : "Entrar al panel"}
        </button>

        <Link to="/" className="block mt-4 text-xs text-muted-foreground hover:text-foreground transition-colors text-center">
          ← Volver al sitio
        </Link>
      </div>
    </div>
  );
}

// ── Appointment Detail Drawer ───────────────────────────────────────────────
function DetailDrawer({
  appt,
  onClose,
  onUpdateStatus,
  onReschedule,
}: {
  appt: Appointment;
  onClose: () => void;
  onUpdateStatus: (id: string, s: AppStatus) => Promise<void>;
  onReschedule: (id: string, date: string, time: string) => Promise<void>;
}) {
  const { treatments } = useAppContext();
  const treatment = treatments.find(t => t.id === appt.treatment);
  const [pendingStatus, setPendingStatus] = useState<AppStatus | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [showReschedule, setShowReschedule] = useState(false);
  const [newDate, setNewDate] = useState(toDateOnlyString(appt.date));
  const [newTime, setNewTime] = useState(appt.time);
  const [rescheduling, setRescheduling] = useState(false);
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);

  const handleStatusChange = async (newStatus: AppStatus) => {
    setPendingStatus(newStatus);
    setActionError(null);

    try {
      await onUpdateStatus(appt.id, newStatus);
      onClose();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "No se pudo actualizar el estado de la cita."
      );
    } finally {
      setPendingStatus(null);
    }
  };

  const handleReschedule = async () => {
    setRescheduling(true);
    setRescheduleError(null);
    try {
      await onReschedule(appt.id, newDate, newTime);
      onClose();
    } catch (err) {
      setRescheduleError(
        err instanceof Error ? err.message : "No se pudo reprogramar la cita."
      );
    } finally {
      setRescheduling(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-foreground/30 backdrop-blur-sm"
      onClick={e => e.target === e.currentTarget && onClose()}
    >
      <div className="bg-white w-full max-w-md h-full overflow-y-auto shadow-2xl flex flex-col">
        {/* Header */}
        <div className="bg-primary px-6 py-5 flex items-start justify-between shrink-0">
          <div>
            <p className="text-primary-foreground/60 text-xs uppercase tracking-widest mb-1">Detalle de cita</p>
            <h3 className="text-primary-foreground text-lg font-semibold" style={{ fontFamily: "'Fraunces', serif" }}>
              {appt.patientName}
            </h3>
            <div className="flex items-center gap-2 flex-wrap">
              <StatusChip status={appt.status} />
              {appt.isUrgent && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-red-500 text-white">
                  <AlertTriangle size={11} />
                  Urgente
                </span>
              )}
            </div>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-primary-foreground mt-1 transition-colors">
            <X size={16} />
          </button>
        </div>

        <div className="p-6 flex-1 space-y-6">
          {/* Treatment & time */}
          <div className="bg-secondary rounded-2xl p-4 space-y-2.5">
            <InfoRow icon={Calendar} label="Fecha" value={formatDate(appt.date)} />
            <InfoRow icon={Clock} label="Hora" value={`${appt.time}h`} />
            <InfoRow icon={FileText} label="Tratamiento" value={treatment?.name || appt.treatment} />
          </div>

          {/* Contact */}
          <div>
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest mb-3">Contacto</p>
            <div className="space-y-2.5">
              <InfoRow icon={Phone} label="Teléfono" value={formatPhoneDisplay(appt.phone)} />
              <InfoRow icon={Mail} label="Email" value={appt.email} />
            </div>
          </div>

          {/* Notes */}
          {appt.notes && (
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest mb-2">Notas</p>
              <p className="text-sm text-foreground bg-muted/50 rounded-xl p-3 leading-relaxed">{appt.notes}</p>
            </div>
          )}

          {/* Created at */}
          <p className="text-xs text-muted-foreground">
            Registrada el {appt.createdAt.getDate()} de {MONTHS[appt.createdAt.getMonth()]} {appt.createdAt.getFullYear()}
          </p>
        </div>

        {/* Reprogramar */}
        {appt.status !== "completada" && appt.status !== "cancelada" && (
          <div className="px-6 pb-2 shrink-0">
            {!showReschedule ? (
              <button
                onClick={() => setShowReschedule(true)}
                className="w-full flex items-center justify-center gap-2 py-3 border-2 border-border rounded-xl text-sm font-semibold text-foreground hover:border-primary/30 hover:bg-secondary transition-all"
              >
                <ArrowRightLeft size={14} />
                Mover a otra fecha/hora
              </button>
            ) : (
              <div className="border-2 border-primary/20 bg-secondary/40 rounded-xl p-4 space-y-3">
                <p className="text-xs font-semibold text-foreground uppercase tracking-widest">Reprogramar cita</p>
                {rescheduleError && (
                  <div className="bg-red-50 border border-red-200 text-red-600 text-xs rounded-xl px-3 py-2">
                    {rescheduleError}
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-muted-foreground mb-1">Nueva fecha</label>
                    <input
                      type="date"
                      value={newDate}
                      onChange={e => setNewDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-muted-foreground mb-1">Nueva hora</label>
                    <input
                      type="time"
                      value={newTime}
                      onChange={e => setNewTime(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                    />
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setShowReschedule(false)}
                    disabled={rescheduling}
                    className="flex-1 py-2.5 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors"
                  >
                    Cancelar
                  </button>
                  <button
                    onClick={handleReschedule}
                    disabled={rescheduling || !newDate || !newTime}
                    className="flex-1 py-2.5 bg-primary text-primary-foreground rounded-xl text-sm font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {rescheduling ? "Moviendo..." : "Confirmar cambio"}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Actions */}
        {appt.status !== "completada" && appt.status !== "cancelada" && (
          <div className="p-6 border-t border-border shrink-0 space-y-2">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest mb-3">Cambiar estado</p>

            {actionError && (
              <div className="bg-red-50 border border-red-200 text-red-600 text-xs rounded-xl px-3 py-2 mb-2">
                {actionError}
              </div>
            )}

            {appt.status === "pendiente" && (
              <button
                disabled={pendingStatus !== null}
                onClick={() => handleStatusChange("confirmada")}
                className="w-full py-3 bg-primary text-primary-foreground rounded-xl font-semibold text-sm hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Check size={14} className="inline mr-2" />
                {pendingStatus === "confirmada" ? "Confirmando..." : "Confirmar cita"}
              </button>
            )}
            {(appt.status === "pendiente" || appt.status === "confirmada") && (
              <button
                disabled={pendingStatus !== null}
                onClick={() => handleStatusChange("completada")}
                className="w-full py-3 bg-green-600 text-white rounded-xl font-semibold text-sm hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <CheckCircle size={14} className="inline mr-2" />
                {pendingStatus === "completada" ? "Guardando..." : "Marcar como completada"}
              </button>
            )}
            <button
              disabled={pendingStatus !== null}
              onClick={() => handleStatusChange("cancelada")}
              className="w-full py-3 border-2 border-red-200 text-red-600 rounded-xl font-semibold text-sm hover:bg-red-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <XCircle size={14} className="inline mr-2" />
              {pendingStatus === "cancelada" ? "Cancelando..." : "Cancelar cita"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function InfoRow({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value: string }) {
  if (!value) return null;
  return (
    <div className="flex items-center gap-3">
      <div className="w-7 h-7 bg-white rounded-lg flex items-center justify-center shrink-0">
        <Icon size={13} className="text-primary" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-sm font-medium text-foreground truncate">{value}</p>
      </div>
    </div>
  );
}

// ── Admin Dashboard ─────────────────────────────────────────────────────────
// ── Notificaciones push ─────────────────────────────────────────────────────
// Botón para que la doctora active/desactive push en ESTE dispositivo. El
// estado se infiere del permiso del navegador (Notification.permission):
// como nada más en el sitio pide ese permiso, "concedido" para este origen
// prácticamente siempre significa "ya lo activó aquí antes".
function PushNotificationsButton() {
  const { token } = useAuth();
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">(
    isPushSupportedByBrowser() ? Notification.permission : "unsupported"
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (permission === "unsupported") return null; // Firebase sin configurar, o navegador sin soporte

  const activate = async () => {
    if (!token || busy) return;
    setBusy(true);
    setError(null);
    try {
      await activatePushOnThisDevice(token);
      setPermission("granted");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo activar las notificaciones.");
      setPermission(Notification.permission); // por si el navegador terminó en "denied"
    } finally {
      setBusy(false);
    }
  };

  const deactivate = async () => {
    if (!token || busy) return;
    setBusy(true);
    setError(null);
    try {
      await deactivatePushOnThisDevice(token);
      // El permiso del navegador se queda "granted" (eso no se puede revocar
      // por código); lo que sí cambia es que el backend ya no tiene el
      // token, así que este dispositivo deja de recibir alertas.
      setPermission("default");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo desactivar las notificaciones.");
    } finally {
      setBusy(false);
    }
  };

  const isOn = permission === "granted";
  const isBlocked = permission === "denied";

  return (
    <div className="relative">
      <button
        onClick={isOn ? deactivate : activate}
        disabled={busy || isBlocked}
        title={
          isBlocked
            ? "Bloqueaste las notificaciones para este sitio. Actívalas desde los ajustes del navegador."
            : isOn
            ? "Notificaciones activadas en este dispositivo — clic para desactivar"
            : "Activar notificaciones en este dispositivo"
        }
        className={[
          "flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm transition-colors",
          isBlocked
            ? "text-muted-foreground/50 cursor-not-allowed"
            : isOn
            ? "bg-secondary text-primary hover:bg-secondary/80"
            : "text-muted-foreground hover:bg-muted hover:text-foreground",
        ].join(" ")}
      >
        {isOn ? <Bell size={15} /> : <BellOff size={15} />}
        <span className="hidden sm:block">
          {busy ? "..." : isOn ? "Notificaciones" : isBlocked ? "Bloqueadas" : "Activar avisos"}
        </span>
      </button>
      {error && (
        <div className="absolute right-0 top-full mt-2 w-64 bg-red-50 border border-red-200 text-red-600 text-xs rounded-xl px-3 py-2 shadow-lg z-40">
          {error}
        </div>
      )}
    </div>
  );
}

function AdminDashboard({ onLogout }: { onLogout: () => void }) {
  const { appointments, loading, error, loadAppointments, updateStatus, reschedule, treatments, clinicSettings } = useAppContext();
  const { token } = useAuth();
  const [filterStatus, setFilterStatus] = useState<AppStatus | "todas">("todas");
  const [filterTreatment, setFilterTreatment] = useState("todas");
  const [selected, setSelected] = useState<Appointment | null>(null);
  const [view, setView] = useState<"lista" | "calendario">("lista");

  // Las citas solo se piden una vez que ya hay una sesión de administración
  // válida (ver App A01 en context.tsx). Antes se cargaban con el simple
  // hecho de abrir cualquier página del sitio.
  useEffect(() => {
    loadAppointments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Si llega un push (típicamente por una cita urgente) mientras la doctora
  // ya tiene el panel abierto y en foco, refresca la lista sola — así no
  // depende de que ella recargue la página a mano para verla.
  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    listenForegroundPushMessages(() => loadAppointments()).then(fn => {
      unsubscribe = fn;
    });
    return () => unsubscribe?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const kpis = [
    {
      label: "Total citas",
      value: appointments.length,
      icon: Users,
      color: "bg-secondary text-primary",
    },
    {
      label: "Citas hoy",
      value: appointments.filter(a => {
        const d = new Date(a.date); d.setHours(0, 0, 0, 0);
        return d.getTime() === today.getTime();
      }).length,
      icon: Calendar,
      color: "bg-sky-100 text-sky-700",
    },
    {
      label: "Pendientes",
      value: appointments.filter(a => a.status === "pendiente").length,
      icon: AlertCircle,
      color: "bg-yellow-100 text-yellow-700",
    },
    {
      label: "Urgentes",
      value: appointments.filter(a => a.isUrgent && a.status !== "completada" && a.status !== "cancelada").length,
      icon: AlertTriangle,
      color: "bg-red-100 text-red-700",
    },
    {
      label: "Completadas",
      value: appointments.filter(a => a.status === "completada").length,
      icon: CheckCircle,
      color: "bg-green-100 text-green-700",
    },
  ];

  const filtered = appointments.filter(a => {
    const statusOk = filterStatus === "todas" || a.status === filterStatus;
    const treatmentOk = filterTreatment === "todas" || a.treatment === filterTreatment;
    return statusOk && treatmentOk;
  });

  // Sort: upcoming first, then past
  const sorted = [...filtered].sort((a, b) => b.date.getTime() - a.date.getTime());

  const isToday = (d: Date) => {
    const dd = new Date(d); dd.setHours(0, 0, 0, 0);
    return dd.getTime() === today.getTime();
  };
  const isPast = (d: Date) => new Date(d) < new Date();

  return (
    <div className="min-h-screen bg-background" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
      {/* Admin header */}
      <header className="bg-white border-b border-border sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white ring-1 ring-border shadow-sm flex items-center justify-center overflow-hidden shrink-0">
              <img src="/logo-mark.png" alt="" className="w-full h-full object-contain p-1" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground leading-none">Panel de gestión</p>
              <p className="text-sm font-bold text-foreground leading-tight" style={{ fontFamily: "'Fraunces', serif" }}>
                {clinicSettings?.dentistName || "Dra. Kenya Villagrana"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Link to="/" className="hidden sm:flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
              <ChevronRight size={14} className="rotate-180" />
              Ver sitio
            </Link>
            <PushNotificationsButton />
            <button
              onClick={onLogout}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            >
              <LogOut size={15} />
              <span className="hidden sm:block">Salir</span>
            </button>
          </div>
        </div>
      </header>

      <Breadcrumbs />

      <div className="max-w-6xl mx-auto px-5 py-8">
        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
          {kpis.map(({ label, value, icon: Icon, color }) => (
            <div key={label} className="bg-white rounded-2xl border border-border p-5">
              <div className={["w-9 h-9 rounded-xl flex items-center justify-center mb-3", color].join(" ")}>
                <Icon size={18} />
              </div>
              <p className="text-2xl font-bold text-foreground">{value}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{label}</p>
            </div>
          ))}
        </div>

        {/* Filters */}
        <div className="bg-white rounded-2xl border border-border p-4 mb-6 flex flex-wrap gap-3 items-center">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
            <Filter size={13} />
            Filtrar por:
          </div>
          <div className="flex flex-wrap gap-2">
            {(["todas", "pendiente", "confirmada", "completada", "cancelada"] as const).map(s => (
              <button
                key={s}
                onClick={() => setFilterStatus(s)}
                className={[
                  "px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all capitalize",
                  filterStatus === s
                    ? "bg-primary text-primary-foreground border-primary"
                    : "border-border text-muted-foreground hover:border-primary/30 hover:bg-secondary",
                ].join(" ")}
              >
                {s === "todas" ? "Todas" : statusConfig[s].label}
              </button>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-2">
            <select
              value={filterTreatment}
              onChange={e => setFilterTreatment(e.target.value)}
              className="text-xs border border-border rounded-lg px-3 py-1.5 text-foreground bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
            >
              <option value="todas">Todos los tratamientos</option>
              {treatments.map(t => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
            <div className="flex items-center border border-border rounded-lg overflow-hidden shrink-0">
              <button
                onClick={() => setView("lista")}
                className={["flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition-colors", view === "lista" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"].join(" ")}
              >
                <List size={13} /> Lista
              </button>
              <button
                onClick={() => setView("calendario")}
                className={["flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition-colors border-l border-border", view === "calendario" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"].join(" ")}
              >
                <CalendarDays size={13} /> Calendario
              </button>
            </div>
          </div>
        </div>

        {/* Calendar view */}
        {view === "calendario" && !loading && (
          <MonthCalendar appointments={filtered} onSelectAppointment={setSelected} />
        )}

        {/* Estado de carga inicial (simulando espera al backend) */}
        {loading && (
          <div className="bg-white rounded-2xl border border-border p-12 text-center">
            <p className="text-muted-foreground text-sm">Cargando citas...</p>
          </div>
        )}

        {/* Error al cargar (simulación de fallo de backend) */}
        {!loading && error && (
          <div className="bg-red-50 border border-red-200 text-red-600 rounded-2xl p-6 text-center text-sm mb-6">
            {error}
          </div>
        )}

        {/* Results count */}
        {!loading && view === "lista" && (
          <p className="text-xs text-muted-foreground mb-3 px-1">
            {sorted.length} {sorted.length === 1 ? "cita" : "citas"} encontradas
          </p>
        )}

        {/* Appointments list */}
        {!loading && view === "lista" && (
          sorted.length === 0 ? (
            <div className="bg-white rounded-2xl border border-border p-12 text-center">
              <Calendar size={32} className="text-muted-foreground/40 mx-auto mb-3" />
              <p className="text-muted-foreground text-sm">No hay citas con estos filtros.</p>
            </div>
          ) : (
          <div className="space-y-2">
            {sorted.map(appt => {
              const treatment = treatments.find(t => t.id === appt.treatment);
              const past = isPast(appt.date);
              const todayAppt = isToday(appt.date);
              return (
                <button
                  key={appt.id}
                  onClick={() => setSelected(appt)}
                  className={[
                    "w-full bg-white rounded-2xl border hover:shadow-sm transition-all p-4 text-left group",
                    appt.isUrgent ? "border-red-300 hover:border-red-400" : "border-border hover:border-primary/30",
                  ].join(" ")}
                >
                  <div className="flex items-center gap-4">
                    {/* Date block */}
                    <div className={[
                      "w-12 h-14 rounded-xl flex flex-col items-center justify-center shrink-0 border",
                      todayAppt
                        ? "bg-primary text-primary-foreground border-primary"
                        : past
                        ? "bg-muted text-muted-foreground border-border"
                        : "bg-secondary text-primary border-primary/20",
                    ].join(" ")}>
                      <p className="text-lg font-bold leading-none">{appt.date.getDate()}</p>
                      <p className="text-[10px] font-medium uppercase opacity-70 mt-0.5">{MONTHS[appt.date.getMonth()].slice(0, 3)}</p>
                    </div>

                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-foreground text-sm truncate flex items-center gap-1.5">
                            {appt.isUrgent && <AlertTriangle size={13} className="text-red-500 shrink-0" />}
                            {appt.patientName}
                          </p>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {treatment?.name || appt.treatment} · {appt.time}h
                          </p>
                        </div>
                        <StatusChip status={appt.status} />
                      </div>
                      {appt.notes && (
                        <p className="text-xs text-muted-foreground mt-1.5 truncate italic">"{appt.notes}"</p>
                      )}
                    </div>

                    <ChevronRight size={16} className="text-muted-foreground/40 shrink-0 group-hover:text-primary transition-colors" />
                  </div>
                </button>
              );
            })}
          </div>
          )
        )}
      </div>

      {/* Detail drawer */}
      {selected && (
        <DetailDrawer
          appt={selected}
          onClose={() => setSelected(null)}
          onUpdateStatus={updateStatus}
          onReschedule={reschedule}
        />
      )}
    </div>
  );
}

// ── Month Calendar ──────────────────────────────────────────────────────────
// Vista de calendario mensual pedida por la doctora: los días con citas
// agendadas se marcan en rojo, y al pasar el cursor se ven las horas ocupadas.
function MonthCalendar({
  appointments,
  onSelectAppointment,
}: {
  appointments: Appointment[];
  onSelectAppointment: (a: Appointment) => void;
}) {
  const [cursor, setCursor] = useState(() => {
    const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0);
    return d;
  });

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstOfMonth = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  // Lunes = 0 ... Domingo = 6, para alinear con el arreglo DAYS del proyecto.
  const leadingBlanks = (firstOfMonth.getDay() + 6) % 7;

  const today = new Date(); today.setHours(0, 0, 0, 0);

  // Agrupa las citas activas (no canceladas) por día del mes actual.
  const byDay = new Map<number, Appointment[]>();
  appointments
    .filter(a => a.status !== "cancelada")
    .forEach(a => {
      if (a.date.getFullYear() === year && a.date.getMonth() === month) {
        const day = a.date.getDate();
        if (!byDay.has(day)) byDay.set(day, []);
        byDay.get(day)!.push(a);
      }
    });

  const cells: (number | null)[] = [
    ...Array(leadingBlanks).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  return (
    <div className="bg-white rounded-2xl border border-border p-5 mb-6">
      <div className="flex items-center justify-between mb-5">
        <h3 className="text-base font-semibold text-foreground" style={{ fontFamily: "'Fraunces', serif" }}>
          {MONTHS[month]} {year}
        </h3>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setCursor(new Date(year, month - 1, 1))}
            className="w-8 h-8 rounded-lg border border-border hover:bg-muted flex items-center justify-center transition-colors"
            aria-label="Mes anterior"
          >
            <ChevronLeft size={15} />
          </button>
          <button
            onClick={() => setCursor(new Date(year, month, 1))}
            className="px-3 h-8 rounded-lg border border-border hover:bg-muted text-xs font-semibold transition-colors"
          >
            Hoy
          </button>
          <button
            onClick={() => setCursor(new Date(year, month + 1, 1))}
            className="w-8 h-8 rounded-lg border border-border hover:bg-muted flex items-center justify-center transition-colors"
            aria-label="Mes siguiente"
          >
            <ChevronRight size={15} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1.5 mb-1.5">
        {DAYS.map(d => (
          <div key={d} className="text-center text-[11px] font-semibold text-muted-foreground py-1">{d}</div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1.5">
        {cells.map((day, i) => {
          if (day === null) return <div key={`b${i}`} />;

          const dayAppointments = byDay.get(day) || [];
          const hasAppointments = dayAppointments.length > 0;
          const hasUrgent = dayAppointments.some(a => a.isUrgent);
          const cellDate = new Date(year, month, day);
          const isToday = cellDate.getTime() === today.getTime();

          return (
            <div key={day} className="group relative">
              <div
                className={[
                  "aspect-square rounded-xl border flex flex-col items-center justify-center transition-all cursor-default",
                  hasAppointments
                    ? hasUrgent
                      ? "bg-red-100 border-red-400"
                      : "bg-red-50 border-red-300"
                    : "border-border bg-white",
                  isToday ? "ring-2 ring-primary ring-offset-1" : "",
                ].join(" ")}
              >
                <span className={["text-sm font-semibold", hasAppointments ? "text-red-700" : "text-foreground"].join(" ")}>
                  {day}
                </span>
                {hasAppointments && (
                  <span className="text-[9px] font-medium text-red-500 leading-none mt-0.5">
                    {dayAppointments.length} {dayAppointments.length === 1 ? "cita" : "citas"}
                  </span>
                )}
              </div>

              {/* Tooltip con las horas ocupadas ese día */}
              {hasAppointments && (
                <div className="hidden group-hover:block absolute z-20 bottom-full left-1/2 -translate-x-1/2 mb-2 w-52 bg-foreground text-white text-xs rounded-xl p-3 shadow-xl pointer-events-none">
                  <p className="font-semibold mb-1.5">
                    {DAYS[(cellDate.getDay() + 6) % 7]} {day} de {MONTHS[month]}
                  </p>
                  <div className="space-y-1">
                    {dayAppointments
                      .sort((a, b) => a.time.localeCompare(b.time))
                      .map(a => (
                        <div key={a.id} className="flex items-center gap-1.5">
                          {a.isUrgent && <AlertTriangle size={10} className="text-red-400 shrink-0" />}
                          <span className="text-white/70">{a.time}h</span>
                          <span className="truncate">{a.patientName}</span>
                        </div>
                      ))}
                  </div>
                  <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-foreground" />
                </div>
              )}

              {/* Área clicable: si hay una sola cita, abre directo; si hay varias, abre la primera pendiente/urgente */}
              {hasAppointments && (
                <button
                  onClick={() => onSelectAppointment(
                    dayAppointments.find(a => a.isUrgent) || dayAppointments[0]
                  )}
                  className="absolute inset-0 rounded-xl"
                  aria-label={`Ver citas del ${day} de ${MONTHS[month]}`}
                />
              )}
            </div>
          );
        })}
      </div>

      <div className="flex items-center gap-4 mt-4 pt-4 border-t border-border">
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <div className="w-3 h-3 rounded border border-red-300 bg-red-50" /> Con citas
        </div>
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <div className="w-3 h-3 rounded border border-red-400 bg-red-100" /> Incluye urgente
        </div>
      </div>
    </div>
  );
}

// ── Admin page (login real + dashboard) ────────────────────────────────────
export default function Admin() {
  const { isAuthenticated, logout } = useAuth();
  return isAuthenticated
    ? <AdminDashboard onLogout={logout} />
    : <LoginGate />;
}
