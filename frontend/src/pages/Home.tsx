import { useState, useEffect } from "react";
import { Link } from "react-router";
import { Star, Sparkles, Shield, Heart, Clock, Phone } from "lucide-react";
import { useAppContext } from "../app/context";
import { TreatmentIcon } from "../app/icons";
import { fetchNextAvailability } from "../app/api";
import { parseDateOnly } from "../app/dateUtils";

export default function Home() {
  const { treatments, treatmentsLoading, treatmentsError, clinicSettings } = useAppContext();

  const [nextSlot, setNextSlot] = useState<{ date: string; time: string } | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    fetchNextAvailability()
      .then(data => {
        if (cancelled) return;
        setNextSlot(data.date && data.time ? { date: data.date, time: data.time } : null);
      })
      .catch(() => {
        if (!cancelled) setNextSlot(null);
      });
    return () => { cancelled = true; };
  }, []);

  const formatNextSlot = (date: string, time: string) => {
    const d = parseDateOnly(date);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today); tomorrow.setDate(tomorrow.getDate() + 1);
    if (d.getTime() === today.getTime()) return `Hoy, ${time}`;
    if (d.getTime() === tomorrow.getTime()) return `Mañana, ${time}`;
    const weekday = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"][d.getDay()];
    return `${weekday} ${d.getDate()}, ${time}`;
  };
  return (
    <>
      {/* ── HERO ── */}
      <section className="relative overflow-hidden">
        <div className="max-w-6xl mx-auto px-5 py-16 md:py-24 grid md:grid-cols-2 gap-12 items-center">
          <div>
            <div className="inline-flex items-center gap-2 bg-secondary text-primary rounded-full px-3 py-1.5 text-xs font-semibold mb-6">
              <Sparkles size={12} />
              Atención personalizada · Sin esperas
            </div>
            <h1
              className="text-4xl md:text-5xl lg:text-6xl text-foreground leading-tight mb-5"
              style={{ fontFamily: "'Baloo 2', sans-serif" }}
            >
              Tu sonrisa,
              <br />
              <em className="text-primary not-italic">nuestra prioridad</em>
            </h1>
            <p className="text-muted-foreground text-base md:text-lg leading-relaxed mb-8 max-w-md">
              Odontología de confianza en un entorno cálido y moderno. Agenda tu cita en minutos y recibe atención dental de calidad.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                to="/reservar"
                className="px-6 py-3.5 bg-primary text-primary-foreground rounded-xl font-semibold text-sm hover:bg-primary/90 transition-all shadow-md hover:shadow-lg hover:-translate-y-0.5"
              >
                Reservar cita
              </Link>
              <a
                href="#treatments"
                className="px-6 py-3.5 bg-white text-foreground rounded-xl font-semibold text-sm border border-border hover:bg-muted transition-all"
              >
                Ver tratamientos
              </a>
            </div>
          </div>

          {/* Hero image */}
          <div className="relative hidden md:block">
            <div className="absolute inset-0 bg-secondary rounded-3xl -rotate-3 scale-95" />
            <img
              src="https://images.unsplash.com/photo-1588776814546-1ffcf47267a5?w=640&h=720&fit=crop&auto=format"
              alt="Dentista profesional atendiendo a una paciente en un consultorio moderno"
              className="relative rounded-3xl w-full object-cover h-[420px] shadow-xl"
            />
            {nextSlot !== null && (
              <div className="absolute -bottom-4 -left-6 bg-white rounded-2xl shadow-lg px-4 py-3 flex items-center gap-3 border border-border">
                <div className="w-10 h-10 bg-secondary rounded-xl flex items-center justify-center shrink-0">
                  <Clock size={20} className="text-primary" />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Próxima disponibilidad</p>
                  {nextSlot === undefined ? (
                    <div className="h-4 w-24 rounded bg-muted animate-pulse mt-1" />
                  ) : (
                    <p className="text-sm font-bold text-foreground">{formatNextSlot(nextSlot.date, nextSlot.time)}</p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
        <div className="absolute top-0 right-0 w-1/2 h-full bg-secondary/40 -z-10 rounded-bl-[80px] hidden md:block" />
      </section>

      {/* ── TREATMENTS ── */}
      <section id="treatments" className="max-w-6xl mx-auto px-5 py-16 md:py-20">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs font-semibold text-primary uppercase tracking-widest mb-2">Servicios</p>
            <h2
              className="text-3xl md:text-4xl text-foreground"
              style={{ fontFamily: "'Baloo 2', sans-serif" }}
            >
              Tratamientos disponibles
            </h2>
          </div>
          <p className="text-muted-foreground text-sm max-w-xs md:text-right">
            Cada tratamiento está diseñado para brindarte la mejor experiencia y resultados duraderos.
          </p>
        </div>

        {treatmentsLoading && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-40 rounded-2xl border-2 border-border bg-muted/40 animate-pulse" />
            ))}
          </div>
        )}

        {treatmentsError && !treatmentsLoading && (
          <p className="text-sm text-red-500 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
            {treatmentsError}
          </p>
        )}

        {!treatmentsLoading && !treatmentsError && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {treatments.map(t => (
            <div
              key={t.id}
              className={["group relative p-6 rounded-2xl border-2 transition-all hover:shadow-md hover:-translate-y-0.5", t.color].join(" ")}
            >
              <div className="flex items-start justify-between mb-4">
                <span className="text-3xl text-primary"><TreatmentIcon name={t.icon} size={28} /></span>
                <div className="flex flex-col items-end gap-1">
                  <span className="text-xs font-medium text-muted-foreground bg-white/70 px-2 py-1 rounded-full">
                    {t.duration}
                  </span>
                  {t.price !== null && (
                    <span className="text-xs font-semibold text-foreground bg-white/70 px-2 py-1 rounded-full">
                      ${t.price.toLocaleString("es-MX")}
                    </span>
                  )}
                </div>
              </div>
              <h3 className="font-bold text-foreground mb-2 text-base">{t.name}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed mb-4">{t.description}</p>
              <Link
                to={`/reservar?t=${t.id}`}
                className="text-xs font-semibold text-primary hover:text-primary/80 transition-colors group-hover:underline underline-offset-2"
              >
                Agendar este tratamiento
              </Link>
            </div>
          ))}
          <div className="p-6 rounded-2xl border-2 border-dashed border-border flex flex-col items-center justify-center text-center gap-3 sm:col-span-2 lg:col-span-1">
            <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center">
              <Phone size={20} className="text-muted-foreground" />
            </div>
            <div>
              <p className="font-semibold text-foreground text-sm">¿Tienes otra consulta?</p>
              <p className="text-xs text-muted-foreground mt-1">Contáctanos y te orientamos sin compromiso.</p>
            </div>
            <a
              href={`tel:${(clinicSettings?.phone || "+526621234567").replace(/\s/g, "")}`}
              className="text-sm font-semibold text-primary hover:underline"
            >
              {clinicSettings?.phone || "662 123 4567"}
            </a>
          </div>
        </div>
        )}
      </section>

      {/* ── WHY US ── */}
      <section className="max-w-6xl mx-auto px-5 py-16 md:py-20">
        <div className="text-center mb-10">
          <p className="text-xs font-semibold text-primary uppercase tracking-widest mb-2">¿Por qué elegirnos?</p>
          <h2
            className="text-3xl md:text-4xl text-foreground"
            style={{ fontFamily: "'Baloo 2', sans-serif" }}
          >
            Atención dental de confianza
          </h2>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            { icon: Clock, title: "Sin tiempos de espera", desc: "Tu tiempo es valioso. Cumplimos los horarios al minuto." },
            { icon: Shield, title: "Materiales certificados", desc: "Solo usamos materiales homologados de primera calidad.", warm: true },
            { icon: Heart, title: "Trato humano y cálido", desc: "Un ambiente relajante para pacientes de todas las edades." },
            { icon: Sparkles, title: "Tecnología moderna", desc: "Equipamiento de última generación para mejores diagnósticos.", warm: true },
          ].map(({ icon: Icon, title, desc, warm }) => (
            <div key={title} className="bg-white rounded-2xl border border-border p-5 hover:shadow-md hover:-translate-y-0.5 transition-all">
              <div className={[
                "w-10 h-10 rounded-xl flex items-center justify-center mb-4",
                warm ? "bg-tertiary/15" : "bg-secondary",
              ].join(" ")}>
                <Icon size={20} className={warm ? "text-tertiary" : "text-primary"} />
              </div>
              <h4 className="font-bold text-foreground text-sm mb-1.5">{title}</h4>
              <p className="text-xs text-muted-foreground leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── TESTIMONIALS ── */}
      <section className="bg-primary py-14 md:py-16">
        <div className="max-w-6xl mx-auto px-5">
          <p className="text-primary-foreground/60 text-xs font-semibold uppercase tracking-widest text-center mb-8">
            Lo que dicen nuestros pacientes
          </p>
          <div className="grid md:grid-cols-3 gap-5">
            {[
              { name: "Nadia Cordova", text: "Llevaba años sin ir al dentista por miedo. La Dra. Villagrana fue increíblemente paciente y comprensiva. El blanqueamiento quedó perfecto.", rating: 5, treatment: "Blanqueamiento" },
              { name: "Brandon Hashimoto", text: "Proceso de reserva muy cómodo y sin esperas en consulta. La limpieza fue rápida e indolora. Muy recomendable.", rating: 5, treatment: "Limpieza" },
              { name: "Alberto Leon", text: "Me hicieron una resina y el resultado es impresionante: natural y resistente. El trato desde recepción hasta la consulta, excelente.", rating: 5, treatment: "Resina" },
            ].map(({ name, text, rating, treatment }) => (
              <div
                key={name}
                className="group bg-white/10 backdrop-blur-sm rounded-2xl p-5 border border-white/10 transition-all duration-300 hover:bg-white/15 hover:border-white/30 hover:-translate-y-1.5 hover:shadow-xl cursor-default"
              >
                <div className="flex gap-0.5 mb-3">
                  {Array.from({ length: rating }).map((_, i) => (
                    <Star
                      key={i}
                      size={13}
                      className="text-tertiary fill-tertiary transition-transform duration-300 group-hover:scale-125"
                      style={{ transitionDelay: `${i * 40}ms` }}
                    />
                  ))}
                </div>
                <p className="text-primary-foreground/80 text-sm leading-relaxed mb-4">"{text}"</p>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-primary-foreground font-semibold text-sm">{name}</p>
                    <p className="text-primary-foreground/50 text-xs">{treatment}</p>
                  </div>
                  <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-primary-foreground text-sm font-bold transition-all duration-300 group-hover:bg-tertiary group-hover:text-tertiary-foreground group-hover:scale-110">
                    {name[0]}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── CTA BAND ── */}
      <section className="max-w-6xl mx-auto px-5 py-16">
        <div className="bg-secondary rounded-3xl p-8 md:p-12 flex flex-col md:flex-row items-center justify-between gap-6">
          <div>
            <h2
              className="text-2xl md:text-3xl text-foreground mb-2"
              style={{ fontFamily: "'Baloo 2', sans-serif" }}
            >
              ¿Listo para tu próxima cita?
            </h2>
            <p className="text-muted-foreground text-sm">Reserva en menos de 2 minutos. Sin llamadas, sin esperas.</p>
          </div>
          <Link
            to="/reservar"
            className="shrink-0 px-8 py-4 bg-primary text-primary-foreground rounded-xl font-semibold text-sm hover:bg-primary/90 transition-all shadow-md whitespace-nowrap"
          >
            Pedir cita ahora
          </Link>
        </div>
      </section>
    </>
  );
}
