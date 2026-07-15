import {
  Sparkles,
  Gem,
  CircleOff,
  Droplet,
  ShieldCheck,
  Search,
  Baby,
  Activity,
  Stethoscope,
  type LucideIcon,
} from "lucide-react";

// Cada tratamiento guarda en `treatments.icon` (MySQL) el nombre en kebab-case
// de un icono de lucide-react (ej. 'shield-check'). Este registro lo traduce
// al componente real. Agregar un tratamiento nuevo con un icono nuevo solo
// requiere una línea aquí + el registro correspondiente en la base de datos.
const TREATMENT_ICONS: Record<string, LucideIcon> = {
  sparkles: Sparkles,
  gem: Gem,
  "circle-off": CircleOff,
  droplet: Droplet,
  "shield-check": ShieldCheck,
  search: Search,
  baby: Baby,
  activity: Activity,
};

// Si algún día llega un nombre de icono que no está en el registro (ej. se
// agregó un tratamiento en la BD sin actualizar este archivo), usamos un
// ícono neutro en vez de romper la página.
const FALLBACK_ICON = Stethoscope;

export function TreatmentIcon({ name, size, className }: { name: string; size?: number; className?: string }) {
  const Icon = TREATMENT_ICONS[name] || FALLBACK_ICON;
  return <Icon size={size} className={className} />;
}
