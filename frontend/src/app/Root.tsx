import { useState } from "react";
import { Outlet, Link, useLocation, useNavigate } from "react-router";
import { Menu, X, Phone, Mail, MapPin, Clock, Lock } from "lucide-react";
import { useAppContext } from "./context";
import { useAuth } from "./auth";
import { Breadcrumbs } from "./Breadcrumbs";
import { formatWorkingHours } from "./scheduleFormat";

export default function Root() {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { treatments, clinicSettings } = useAppContext();
  const { isAuthenticated } = useAuth();

  const isAdmin = location.pathname === "/admin";

  const navLinks = [
    { label: "Inicio", to: "/" },
    { label: "Reservar", to: "/reservar" },
  ];

  return (
    <div className="min-h-screen bg-background flex flex-col" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
      {/* ── NAV ── */}
      {!isAdmin && (
        <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-border">
          <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between">
            <Link to="/" className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-white ring-1 ring-border shadow-sm flex items-center justify-center overflow-hidden shrink-0">
                <img src="/logo-mark.png" alt="" className="w-full h-full object-contain p-1" />
              </div>
              <div>
                <span className="font-bold text-foreground text-sm tracking-tight" style={{ fontFamily: "'Fraunces', serif" }}>
                  {clinicSettings?.dentistName || "Dra. Kenya Villagrana"}
                </span>
                <span className="hidden sm:block text-[10px] text-muted-foreground -mt-0.5 leading-none">
                  Odontología · Cuidado dental personalizado
                </span>
              </div>
            </Link>

            <nav className="hidden md:flex items-center gap-6">
              {navLinks.map(({ label, to }) => (
                <Link
                  key={to}
                  to={to}
                  className={[
                    "text-sm font-medium transition-colors",
                    location.pathname === to
                      ? "text-primary"
                      : "text-muted-foreground hover:text-foreground",
                  ].join(" ")}
                >
                  {label}
                </Link>
              ))}
            </nav>

            <div className="flex items-center gap-3">
              {isAuthenticated && (
                <Link
                  to="/admin"
                  className="hidden md:flex items-center gap-1.5 px-4 py-2 border-2 border-primary text-primary rounded-xl text-sm font-semibold hover:bg-secondary transition-colors"
                >
                  <Lock size={14} />
                  Panel
                </Link>
              )}
              <Link
                to="/reservar"
                className="hidden md:flex px-4 py-2 bg-primary text-primary-foreground rounded-xl text-sm font-semibold hover:bg-primary/90 transition-colors shadow-sm"
              >
                Pedir cita
              </Link>
              <button
                onClick={() => setMenuOpen(o => !o)}
                className="md:hidden w-9 h-9 flex items-center justify-center rounded-xl hover:bg-muted transition-colors"
              >
                {menuOpen ? <X size={20} /> : <Menu size={20} />}
              </button>
            </div>
          </div>

          {menuOpen && (
            <div className="md:hidden bg-white border-t border-border px-5 py-4 space-y-1">
              {navLinks.map(({ label, to }) => (
                <Link
                  key={to}
                  to={to}
                  onClick={() => setMenuOpen(false)}
                  className="block px-3 py-2.5 text-sm text-foreground hover:bg-muted rounded-xl transition-colors"
                >
                  {label}
                </Link>
              ))}
              {isAuthenticated && (
                <Link
                  to="/admin"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center justify-center gap-1.5 mt-2 py-2.5 border-2 border-primary text-primary rounded-xl text-sm font-semibold"
                >
                  <Lock size={14} />
                  Panel
                </Link>
              )}
              <Link
                to="/reservar"
                onClick={() => setMenuOpen(false)}
                className="block mt-2 py-3 bg-primary text-primary-foreground rounded-xl text-sm font-semibold text-center"
              >
                Pedir cita
              </Link>
            </div>
          )}
        </header>
      )}

      {/* ── PAGE CONTENT ── */}
      <main className="flex-1">
        {!isAdmin && <Breadcrumbs />}
        <Outlet />
      </main>

      {/* ── FOOTER ── */}
      {!isAdmin && (
        <footer id="contact" className="bg-foreground text-white">
          <div className="max-w-6xl mx-auto px-5 py-14 grid sm:grid-cols-2 lg:grid-cols-4 gap-8">
            <div className="lg:col-span-2">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-8 h-8 rounded-xl bg-white shadow-sm flex items-center justify-center overflow-hidden shrink-0">
                  <img src="/logo-mark.png" alt="" className="w-full h-full object-contain p-1" />
                </div>
                <span className="font-bold text-white" style={{ fontFamily: "'Fraunces', serif" }}>
                  {clinicSettings?.dentistName || "Dra. Kenya Villagrana"}
                </span>
              </div>
              <p className="text-white/50 text-sm leading-relaxed max-w-xs">
                Odontología general y estética. Atención personalizada para toda la familia en un entorno moderno y acogedor.
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold text-white/40 uppercase tracking-widest mb-3">Contacto</p>
              <div className="space-y-2.5">
                {[
                  clinicSettings?.phone && { icon: Phone, text: clinicSettings.phone, href: `tel:${clinicSettings.phone.replace(/\s/g, "")}` },
                  clinicSettings?.email && { icon: Mail, text: clinicSettings.email, href: `mailto:${clinicSettings.email}` },
                  clinicSettings?.address && { icon: MapPin, text: clinicSettings.address },
                  clinicSettings?.workingHours?.length && { icon: Clock, text: formatWorkingHours(clinicSettings.workingHours) },
                ].filter((row): row is { icon: typeof Phone; text: string; href?: string } => !!row)
                  .map(({ icon: Icon, text, href }) => (
                    href ? (
                      <a key={text} href={href} className="flex items-center gap-2.5 text-sm text-white/60 hover:text-white transition-colors">
                        <Icon size={14} className="text-primary shrink-0" />
                        {text}
                      </a>
                    ) : (
                      <div key={text} className="flex items-center gap-2.5 text-sm text-white/60">
                        <Icon size={14} className="text-primary shrink-0" />
                        {text}
                      </div>
                    )
                  ))}
              </div>
            </div>
            <div>
              <p className="text-xs font-semibold text-white/40 uppercase tracking-widest mb-3">Servicios</p>
              <div className="space-y-2">
                {treatments.map(t => (
                  <Link
                    key={t.id}
                    to={`/reservar?t=${t.id}`}
                    className="block text-sm text-white/60 hover:text-primary transition-colors"
                  >
                    {t.name}
                  </Link>
                ))}
              </div>
            </div>
          </div>
          <div className="border-t border-white/10 max-w-6xl mx-auto px-5 py-4 flex flex-col sm:flex-row items-center justify-between gap-2">
            <p className="text-white/30 text-xs">© 2026 {clinicSettings?.dentistName || "Dra. Kenya Villagrana"} · Todos los derechos reservados</p>
            <button
              onClick={() => navigate("/admin")}
              className="text-xs text-white/20 hover:text-white/40 transition-colors"
            >
              Panel
            </button>
          </div>
        </footer>
      )}
    </div>
  );
}
