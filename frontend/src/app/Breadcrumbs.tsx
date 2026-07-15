import { Link, useLocation } from "react-router";
import { Home, ChevronRight } from "lucide-react";

// Nombres legibles para cada segmento de ruta conocido. Si en el futuro se
// agrega una página nueva, solo hay que añadir su path aquí.
const ROUTE_LABELS: Record<string, string> = {
  reservar: "Reservar cita",
  admin: "Panel de administración",
};

export function Breadcrumbs() {
  const location = useLocation();
  const segments = location.pathname.split("/").filter(Boolean);

  // En la home no hay a dónde "volver", pero igual mostramos el breadcrumb
  // para que la navegación se sienta consistente en todo el sitio (pedido
  // explícito de la doctora).
  const crumbs = [
    { label: "Inicio", to: "/" },
    ...segments.map((seg, i) => ({
      label: ROUTE_LABELS[seg] || "Página no encontrada",
      to: "/" + segments.slice(0, i + 1).join("/"),
    })),
  ];

  return (
    <nav aria-label="Ruta de navegación" className="max-w-6xl mx-auto px-5 pt-4">
      <ol className="flex items-center flex-wrap gap-1.5 text-xs text-muted-foreground">
        {crumbs.map((crumb, i) => {
          const isLast = i === crumbs.length - 1;
          return (
            <li key={crumb.to} className="flex items-center gap-1.5">
              {i > 0 && <ChevronRight size={12} className="text-muted-foreground/50" />}
              {isLast ? (
                <span className="font-semibold text-foreground flex items-center gap-1">
                  {i === 0 && <Home size={12} />}
                  {crumb.label}
                </span>
              ) : (
                <Link
                  to={crumb.to}
                  className="hover:text-primary transition-colors flex items-center gap-1"
                >
                  {i === 0 && <Home size={12} />}
                  {crumb.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
