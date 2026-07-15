import { useState, useEffect, useRef } from "react";
import { useSearchParams, Link } from "react-router";
import { ChevronLeft, ChevronRight, Check, Calendar, Info, AlertTriangle, RefreshCw } from "lucide-react";
import { MONTHS, DAYS } from "../app/data";
import { useAppContext } from "../app/context";
import { TreatmentIcon } from "../app/icons";
import { fetchAvailability, type AvailabilitySlot } from "../app/api";
import { toDateOnlyString } from "../app/dateUtils";
import { formatPhoneDisplay } from "../app/phoneFormat";

// ── MiniCalendar ────────────────────────────────────────────────────────────
function MiniCalendar({
  selected,
  onSelect,
}: {
  selected: Date | null;
  onSelect: (d: Date) => void;
}) {
  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());

  const firstDay = new Date(viewYear, viewMonth, 1);
  const lastDay = new Date(viewYear, viewMonth + 1, 0);
  const startOffset = (firstDay.getDay() + 6) % 7;
  const cells: (number | null)[] = [
    ...Array(startOffset).fill(null),
    ...Array.from({ length: lastDay.getDate() }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  const prev = () => {
    if (viewMonth === 0) { setViewMonth(11); setViewYear(y => y - 1); }
    else setViewMonth(m => m - 1);
  };
  const next = () => {
    if (viewMonth === 11) { setViewMonth(0); setViewYear(y => y + 1); }
    else setViewMonth(m => m + 1);
  };

  const isPast = (day: number) => {
    const d = new Date(viewYear, viewMonth, day);
    d.setHours(0, 0, 0, 0);
    const t = new Date(); t.setHours(0, 0, 0, 0);
    return d < t;
  };
  const isSelected = (day: number) =>
    selected &&
    selected.getFullYear() === viewYear &&
    selected.getMonth() === viewMonth &&
    selected.getDate() === day;
  const isToday = (day: number) =>
    today.getFullYear() === viewYear &&
    today.getMonth() === viewMonth &&
    today.getDate() === day;

  return (
    <div className="bg-white rounded-2xl border border-border p-5 select-none">
      <div className="flex items-center justify-between mb-4">
        <button onClick={prev} className="w-8 h-8 rounded-full flex items-center justify-center text-muted-foreground hover:bg-secondary hover:text-primary transition-colors">
          <ChevronLeft size={16} />
        </button>
        <span className="text-sm font-semibold text-foreground">{MONTHS[viewMonth]} {viewYear}</span>
        <button onClick={next} className="w-8 h-8 rounded-full flex items-center justify-center text-muted-foreground hover:bg-secondary hover:text-primary transition-colors">
          <ChevronRight size={16} />
        </button>
      </div>
      <div className="grid grid-cols-7 mb-2">
        {DAYS.map(d => (
          <div key={d} className="text-center text-xs font-medium text-muted-foreground py-1">{d}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-y-1">
        {cells.map((day, i) => {
          if (!day) return <div key={i} />;
          const disabled = isPast(day);
          const sel = isSelected(day);
          const tod = isToday(day);
          return (
            <button
              key={i}
              disabled={disabled}
              onClick={() => onSelect(new Date(viewYear, viewMonth, day))}
              className={[
                "mx-auto w-9 h-9 rounded-full text-sm font-medium flex items-center justify-center transition-all",
                disabled
                  ? "text-muted-foreground/40 cursor-not-allowed"
                  : sel
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : tod
                  ? "ring-2 ring-primary text-primary hover:bg-secondary"
                  : "text-foreground hover:bg-secondary hover:text-primary",
              ].join(" ")}
            >
              {day}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ── Reservar page ────────────────────────────────────────────────────────────
export default function Reservar() {
  const [params] = useSearchParams();
  const { addAppointment, treatments, treatmentsLoading, treatmentsError } = useAppContext();

  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [form, setForm] = useState({
    treatment: params.get("t") || "",
    date: null as Date | null,
    time: "",
    name: "",
    phone: "",
    notes: "",
    isUrgent: false,
  });

  const update = (field: string, val: string | boolean | Date | null) =>
    setForm(f => ({ ...f, [field]: val }));

  const formatDate = (d: Date) =>
    `${DAYS[(d.getDay() + 6) % 7]} ${d.getDate()} de ${MONTHS[d.getMonth()]}`;

  // ── Disponibilidad real ──────────────────────────────────────────────
  // Antes esto era un arreglo fijo de ejemplo (data.ts::timeSlots) que
  // mostraba siempre los mismos horarios "ocupados" sin importar la fecha
  // real. Ahora se consulta /api/availability, que calcula los horarios
  // libres cruzando el horario real de la doctora con las citas ya
  // agendadas ese día.
  const [slots, setSlots] = useState<AvailabilitySlot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const loadSlots = async (silent = false) => {
    if (!form.date || !form.treatment) return;
    if (!silent) setSlotsLoading(true);
    setSlotsError(null);
    try {
      const data = await fetchAvailability(toDateOnlyString(form.date), form.treatment);
      setSlots(data);
      // Si el horario que ya tenía elegido dejó de estar disponible (alguien
      // más lo tomó mientras tanto), lo deseleccionamos para que no confirme
      // sin darse cuenta un horario que ya no existe.
      setForm(f => {
        if (f.time && !data.some(s => s.time === f.time && s.available)) {
          return { ...f, time: "" };
        }
        return f;
      });
    } catch (err) {
      setSlotsError(err instanceof Error ? err.message : "No se pudo cargar la disponibilidad.");
    } finally {
      setSlotsLoading(false);
    }
  };

  // Recarga al cambiar fecha o tratamiento, y cada 20s mientras el paciente
  // sigue en el paso 2 — así si alguien más agenda ese horario mientras
  // decide, se refleja solo, sin que tenga que recargar. Se detiene fuera
  // del paso 2: si no, seguía corriendo después de confirmar y, al ver que
  // el horario recién agendado (por el propio paciente) ya no aparecía
  // libre, borraba form.time — por eso la hora aparecía vacía ("h") en la
  // pantalla de confirmación.
  useEffect(() => {
    if (step !== 2) {
      if (pollRef.current) clearInterval(pollRef.current);
      return;
    }
    loadSlots();
    if (pollRef.current) clearInterval(pollRef.current);
    if (form.date && form.treatment) {
      pollRef.current = setInterval(() => loadSlots(true), 20000);
    }
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.date?.getTime(), form.treatment, step]);

  // Límites y patrones alineados 1:1 con los validadores del backend y las
  // columnas de MySQL (ver src/validators/appointmentValidators.js del backend).
  // Esto es solo para dar feedback inmediato al usuario: la validación real
  // y definitiva siempre ocurre en el servidor, nunca solo aquí.
  const FIELD_LIMITS: Record<string, { min?: number; max: number; pattern?: RegExp; message: string }> = {
    name: { min: 2, max: 150, pattern: /^[\p{L}\s'.-]*$/u, message: "Solo letras y espacios, mín. 2 y máx. 150 caracteres." },
    // El consultorio solo opera en Sonora/Hermosillo: sin lada de país, sin
    // espacios ni símbolos, siempre 10 dígitos exactos.
    phone: { min: 10, max: 10, pattern: /^[0-9]*$/, message: "Debe tener exactamente 10 dígitos, solo números." },
    notes: { max: 500, message: "Máx. 500 caracteres." },
  };

  const isFieldValid = (field: string, value: string) => {
    const rule = FIELD_LIMITS[field];
    if (!rule) return true;
    if (value.length > rule.max) return false;
    if (rule.min !== undefined && value.length < rule.min) return false;
    if (rule.pattern && !rule.pattern.test(value)) return false;
    return true;
  };

  const [confirmedSnapshot, setConfirmedSnapshot] = useState<typeof form | null>(null);

  const handleConfirm = async () => {
    if (!form.date) return;

    setSubmitting(true);
    setSubmitError(null);

    try {
      await addAppointment({
        patientName: form.name,
        phone: form.phone,
        email: "",
        treatment: form.treatment,
        date: form.date,
        time: form.time,
        notes: form.notes,
        isUrgent: form.isUrgent,
      });
      setConfirmedSnapshot(form); // congela los datos mostrados en el paso 4
      setStep(4);
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : "Ocurrió un error inesperado al guardar tu cita."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const stepLabels = ["Tratamiento", "Fecha y hora", "Tus datos"];

  // Panel de descripción completa del tratamiento seleccionado (paso 1).
  // Vive fuera del contenedor centrado de la página: en escritorio grande se
  // ancla en el margen izquierdo real (fuera de la columna del listado), y en
  // pantallas más chicas cae debajo del listado como bloque normal.
  const renderTreatmentPanel = () => {
    const selected = treatments.find(t => t.id === form.treatment);
    if (!selected) {
      return (
        <div className="text-center py-6">
          <div className="w-11 h-11 rounded-xl bg-white border border-border flex items-center justify-center mx-auto mb-3">
            <Info size={18} className="text-muted-foreground" />
          </div>
          <p className="text-sm text-muted-foreground">
            Elige un tratamiento de la lista para ver aquí su descripción completa.
          </p>
        </div>
      );
    }
    return (
      <div>
        <div className="w-11 h-11 rounded-xl bg-white border border-primary/20 flex items-center justify-center mb-3">
          <TreatmentIcon name={selected.icon} size={20} className="text-primary" />
        </div>
        <p className="font-bold text-foreground mb-1">{selected.name}</p>
        <div className="flex items-center gap-2 mb-3 flex-wrap">
          <span className="inline-block text-xs font-semibold text-primary bg-white px-2.5 py-1 rounded-full border border-primary/20">
            {selected.duration}
          </span>
          {selected.price !== null && (
            <span className="inline-block text-xs font-semibold text-foreground bg-white px-2.5 py-1 rounded-full border border-border">
              ${selected.price.toLocaleString("es-MX")}
            </span>
          )}
        </div>
        <p className="text-sm text-muted-foreground leading-relaxed">{selected.description}</p>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto px-5 py-12 max-w-2xl">
        {/* Back link */}
        {step < 4 && (
          <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-8">
            <ChevronLeft size={16} />
            Volver al inicio
          </Link>
        )}

        {/* Page header */}
        {step < 4 && (
          <div className="mb-8">
            <p className="text-xs font-semibold text-primary uppercase tracking-widest mb-1">Nueva cita</p>
            <h1 className="text-3xl text-foreground" style={{ fontFamily: "'Fraunces', serif" }}>
              Reserva tu cita
            </h1>
          </div>
        )}

        {/* Step indicator */}
        {step < 4 && (
          <div className="flex items-center gap-2 mb-8">
            {stepLabels.map((label, idx) => {
              const s = idx + 1;
              return (
                <div key={s} className="flex items-center gap-2">
                  <div className="flex items-center gap-2">
                    <div className={[
                      "w-7 h-7 rounded-full text-xs flex items-center justify-center font-semibold transition-all shrink-0",
                      s < step
                        ? "bg-primary text-primary-foreground"
                        : s === step
                        ? "bg-primary text-primary-foreground ring-4 ring-secondary"
                        : "bg-muted text-muted-foreground",
                    ].join(" ")}>
                      {s < step ? <Check size={13} /> : s}
                    </div>
                    <span className={["text-xs font-medium hidden sm:block", s === step ? "text-foreground" : "text-muted-foreground"].join(" ")}>
                      {label}
                    </span>
                  </div>
                  {s < 3 && <div className={["h-px w-6 sm:w-10 transition-all", s < step ? "bg-primary" : "bg-border"].join(" ")} />}
                </div>
              );
            })}
          </div>
        )}

        {/* ── Step 1: Treatment ── */}
        {step === 1 && (
          <div className="relative">
            {/* Panel de descripción: en pantallas grandes (xl+) se ancla fuera
                de este contenedor, en el margen izquierdo real de la página,
                usando "right-full" para salir por completo de la columna del
                listado en vez de compartir grid con él. */}
            <div className="hidden xl:block absolute top-0 right-full mr-6 w-64">
              <div className="sticky top-8 bg-secondary/60 border border-primary/15 rounded-2xl p-5">
                {renderTreatmentPanel()}
              </div>
            </div>

            {/* Listado de tratamientos */}
            <div className="space-y-3">
            {treatmentsLoading && (
              <div className="space-y-3">
                {[1, 2, 3].map(i => (
                  <div key={i} className="h-20 rounded-2xl border-2 border-border bg-muted/40 animate-pulse" />
                ))}
              </div>
            )}

            {treatmentsError && !treatmentsLoading && (
              <div className="bg-red-50 border border-red-200 text-red-600 text-sm rounded-xl px-4 py-3">
                {treatmentsError}
              </div>
            )}

            {!treatmentsLoading && !treatmentsError && treatments.map(t => (
              <button
                key={t.id}
                onClick={() => update("treatment", t.id)}
                className={[
                  "w-full text-left px-5 py-4 rounded-2xl border-2 transition-all flex items-center justify-between group",
                  form.treatment === t.id
                    ? "border-primary bg-secondary"
                    : "border-border hover:border-primary/30 hover:bg-muted bg-white",
                ].join(" ")}
              >
                <div className="flex items-center gap-4">
                  <span className="text-2xl text-primary"><TreatmentIcon name={t.icon} size={22} /></span>
                  <div>
                    <p className="font-semibold text-foreground">{t.name}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{t.duration}</p>
                  </div>
                </div>
                <div className={[
                  "w-5 h-5 rounded-full border-2 shrink-0 flex items-center justify-center transition-all",
                  form.treatment === t.id ? "border-primary bg-primary" : "border-border",
                ].join(" ")}>
                  {form.treatment === t.id && <Check size={11} className="text-primary-foreground" />}
                </div>
              </button>
            ))}

            {form.treatment === "pulpotomia" && (
              <div className="flex items-start gap-3 bg-rose-50 border border-rose-200 text-rose-700 text-sm rounded-xl px-4 py-3">
                <Info size={16} className="shrink-0 mt-0.5" />
                <p>
                  La <strong>pulpotomía</strong> es un tratamiento para <strong>dientes temporales (de leche)</strong>,
                  generalmente en niños. Si el diente afectado es permanente, la doctora podría recomendar una
                  <strong> endodoncia</strong> en su lugar tras la evaluación.
                </p>
              </div>
            )}
            </div>

            {/* En pantallas menores a xl no hay margen suficiente para el
                panel externo, así que aparece aquí debajo, como bloque normal. */}
            <div className="xl:hidden mt-6 bg-secondary/60 border border-primary/15 rounded-2xl p-5">
              {renderTreatmentPanel()}
            </div>
          </div>
        )}

        {/* ── Step 2: Date & Time ── */}
        {step === 2 && (
          <div className="space-y-5">
            <MiniCalendar selected={form.date} onSelect={d => update("date", d)} />
            {form.date && (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest flex items-center gap-1.5">
                    <Calendar size={12} />
                    Horarios disponibles — {formatDate(form.date)}
                  </p>
                  <button
                    onClick={() => loadSlots()}
                    disabled={slotsLoading}
                    className="text-muted-foreground hover:text-primary transition-colors disabled:opacity-40"
                    aria-label="Actualizar horarios"
                    title="Actualizar horarios"
                  >
                    <RefreshCw size={13} className={slotsLoading ? "animate-spin" : ""} />
                  </button>
                </div>

                {slotsLoading && (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {Array.from({ length: 8 }).map((_, i) => (
                      <div key={i} className="h-11 rounded-xl bg-muted/50 animate-pulse" />
                    ))}
                  </div>
                )}

                {slotsError && !slotsLoading && (
                  <div className="bg-red-50 border border-red-200 text-red-600 text-sm rounded-xl px-4 py-3">
                    {slotsError}
                  </div>
                )}

                {!slotsLoading && !slotsError && slots.length === 0 && (
                  <div className="bg-muted/40 border border-border text-muted-foreground text-sm rounded-xl px-4 py-3 text-center">
                    No hay horarios para este día. Prueba con otra fecha.
                  </div>
                )}

                {!slotsLoading && !slotsError && slots.length > 0 && (
                  <>
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                      {slots.map(slot => (
                        <div key={slot.time} className="relative group">
                          <button
                            disabled={!slot.available}
                            onClick={() => update("time", slot.time)}
                            className={[
                              "w-full py-3 rounded-xl text-sm font-semibold border-2 transition-all",
                              !slot.available
                                ? "border-border text-muted-foreground/40 bg-muted/30 cursor-not-allowed line-through"
                                : form.time === slot.time
                                ? "border-primary bg-primary text-primary-foreground shadow-sm"
                                : "border-border bg-white hover:border-primary/40 hover:bg-secondary text-foreground",
                            ].join(" ")}
                          >
                            {slot.time}
                          </button>

                          {/* Tooltip con el motivo, solo para horarios no disponibles */}
                          {!slot.available && slot.reason && (
                            <div className="hidden group-hover:block absolute z-20 bottom-full left-1/2 -translate-x-1/2 mb-2 w-44 bg-foreground text-white text-xs rounded-xl px-3 py-2 shadow-xl pointer-events-none text-center leading-snug">
                              {slot.reason === "past" && "Ya pasó la hora y no está disponible por ello."}
                              {slot.reason === "booked" && "Alguien ya tiene un tratamiento agendado a esa hora."}
                              {slot.reason === "closes_before_done" && "No alcanza a completarse antes de que cerremos ese día."}
                              <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-foreground" />
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                    <div className="flex items-center gap-4 mt-4">
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <div className="w-3 h-3 rounded-full bg-primary" /> Disponible
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <div className="w-3 h-3 rounded-full bg-muted" /> Ocupado
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground/80 mt-3 leading-relaxed">
                      Los tratamientos pueden llegar a extenderse según cada caso, así que estos horarios son de referencia si todo sale según lo previsto.
                    </p>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {/* ── Step 3: Contact info ── */}
        {step === 3 && (
          <div className="space-y-5">
            {/* Error al guardar (simulación de fallo de backend) */}
            {submitError && (
              <div className="bg-red-50 border border-red-200 text-red-600 text-sm rounded-xl px-4 py-3">
                {submitError}
              </div>
            )}
            {/* Summary */}
            <div className="bg-secondary rounded-2xl px-5 py-4">
              <p className="text-muted-foreground text-xs mb-1">Resumen de tu cita</p>
              <p className="font-bold text-foreground">
                {treatments.find(t => t.id === form.treatment)?.name}
              </p>
              <p className="text-muted-foreground text-sm">
                {form.date && formatDate(form.date)} · {form.time}h
              </p>
            </div>
            {/* Fields */}
            {[
              { field: "name", label: "Nombre completo", placeholder: "Ej. María García López", type: "text" },
              { field: "phone", label: "Teléfono", placeholder: "Ej. 6531290894", type: "tel" },
            ].map(({ field, label, placeholder, type }) => {
              const value = (form as unknown as Record<string, string>)[field];
              const rule = FIELD_LIMITS[field];
              const valid = isFieldValid(field, value);
              const isPhone = field === "phone";
              return (
                <div key={field}>
                  <div className="flex items-center justify-between mb-2">
                    <label className="block text-sm font-semibold text-foreground">{label}</label>
                    {rule && <span className="text-xs text-muted-foreground">{value.length}/{rule.max}</span>}
                  </div>
                  <input
                    type={type}
                    inputMode={isPhone ? "numeric" : undefined}
                    autoComplete={isPhone ? "tel-national" : "name"}
                    placeholder={placeholder}
                    maxLength={rule?.max}
                    value={value}
                    onChange={e => {
                      // El teléfono solo acepta dígitos — se limpia cualquier
                      // otro carácter (espacios, guiones, +) al momento de
                      // teclear o pegar, en vez de solo rechazar el envío.
                      const raw = isPhone ? e.target.value.replace(/[^0-9]/g, "").slice(0, 10) : e.target.value;
                      update(field, raw);
                    }}
                    className={[
                      "w-full px-4 py-3 rounded-xl border bg-input-background text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 transition-all",
                      value && !valid
                        ? "border-red-300 focus:ring-red-200 focus:border-red-400"
                        : "border-border focus:ring-primary/30 focus:border-primary",
                    ].join(" ")}
                  />
                  {value && !valid && (
                    <p className="text-xs text-red-500 mt-1">{rule.message}</p>
                  )}
                </div>
              );
            })}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="block text-sm font-semibold text-foreground">
                  Notas adicionales <span className="font-normal text-muted-foreground">(opcional)</span>
                </label>
                <span className="text-xs text-muted-foreground">{form.notes.length}/{FIELD_LIMITS.notes.max}</span>
              </div>
              <textarea
                rows={3}
                maxLength={FIELD_LIMITS.notes.max}
                placeholder="Ej. tengo alergia a la penicilina, primera visita..."
                value={form.notes}
                onChange={e => update("notes", e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-border bg-input-background text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary resize-none transition-all"
              />
            </div>

            <button
              type="button"
              onClick={() => update("isUrgent", !form.isUrgent)}
              className={[
                "w-full flex items-start gap-3 text-left px-4 py-3.5 rounded-xl border-2 transition-all",
                form.isUrgent
                  ? "border-red-300 bg-red-50"
                  : "border-border hover:border-red-200 hover:bg-red-50/40 bg-white",
              ].join(" ")}
            >
              <div className={[
                "w-5 h-5 rounded-md border-2 shrink-0 flex items-center justify-center mt-0.5 transition-all",
                form.isUrgent ? "border-red-500 bg-red-500" : "border-border",
              ].join(" ")}>
                {form.isUrgent && <Check size={12} className="text-white" />}
              </div>
              <div>
                <p className={["text-sm font-semibold flex items-center gap-1.5", form.isUrgent ? "text-red-700" : "text-foreground"].join(" ")}>
                  <AlertTriangle size={14} className={form.isUrgent ? "text-red-600" : "text-muted-foreground"} />
                  Marcar esta cita como urgente
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Úsalo solo si necesitas atención lo antes posible (dolor intenso, sangrado, trauma dental, etc.).
                  La doctora recibirá una alerta inmediata por notificación push y correo.
                </p>
              </div>
            </button>
          </div>
        )}

        {/* ── Step 4: Confirmation ── */}
        {step === 4 && (
          <div className="text-center py-8">
            <div className="w-20 h-20 rounded-full bg-secondary flex items-center justify-center mx-auto mb-6">
              <Check size={34} className="text-primary" />
            </div>
            <h1 className="text-3xl text-foreground mb-2" style={{ fontFamily: "'Fraunces', serif" }}>
              ¡Cita confirmada!
            </h1>
            <p className="text-muted-foreground text-sm mb-8 max-w-sm mx-auto">
              La doctora podría llamarte antes de tu cita para confirmar tu asistencia. Si necesitas cambiarla o cancelarla, contáctanos directamente.
            </p>
            <div className="bg-secondary rounded-2xl p-5 text-left space-y-3 mb-8 max-w-sm mx-auto">
              {confirmedSnapshot && [
                { label: "Paciente", value: confirmedSnapshot.name },
                { label: "Tratamiento", value: treatments.find(t => t.id === confirmedSnapshot.treatment)?.name || "" },
                { label: "Fecha", value: confirmedSnapshot.date ? formatDate(confirmedSnapshot.date) : "" },
                { label: "Hora", value: confirmedSnapshot.time ? `${confirmedSnapshot.time}h` : "" },
                { label: "Teléfono", value: formatPhoneDisplay(confirmedSnapshot.phone) },
              ].map(({ label, value }) => (
                <div key={label} className="flex justify-between text-sm">
                  <span className="text-muted-foreground">{label}</span>
                  <span className="font-semibold text-foreground">{value}</span>
                </div>
              ))}
            </div>
            <Link
              to="/"
              className="inline-flex px-8 py-3.5 bg-primary text-primary-foreground rounded-xl font-semibold text-sm hover:bg-primary/90 transition-colors"
            >
              Volver al inicio
            </Link>
          </div>
        )}

        {/* Navigation buttons */}
        {step < 4 && (
          <div className="flex gap-3 mt-8">
            {step > 1 && (
              <button
                onClick={() => setStep(s => s - 1)}
                className="flex-1 py-3.5 rounded-xl border-2 border-border text-foreground font-semibold text-sm hover:border-primary/30 hover:bg-muted transition-all"
              >
                Atrás
              </button>
            )}
            <button
              disabled={
                (step === 1 && !form.treatment) ||
                (step === 2 && (!form.date || !form.time)) ||
                (step === 3 && (
                  !form.name || !form.phone ||
                  !isFieldValid("name", form.name) ||
                  !isFieldValid("phone", form.phone) ||
                  !isFieldValid("notes", form.notes)
                )) ||
                submitting
              }
              onClick={step === 3 ? handleConfirm : () => setStep(s => s + 1)}
              className="flex-1 py-3.5 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary/90 transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-sm"
            >
              {step === 3 ? (submitting ? "Guardando..." : "Confirmar cita") : "Siguiente →"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
