import { Link } from "react-router";

export default function NotFound() {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-5">
      <p className="text-6xl font-bold text-primary/20 mb-4" style={{ fontFamily: "'Fraunces', serif" }}>404</p>
      <h2 className="text-xl font-semibold text-foreground mb-2">Página no encontrada</h2>
      <p className="text-muted-foreground text-sm mb-6">La página que buscas no existe o fue movida.</p>
      <Link to="/" className="px-5 py-2.5 bg-primary text-primary-foreground rounded-xl font-semibold text-sm hover:bg-primary/90 transition-colors">
        Volver al inicio
      </Link>
    </div>
  );
}
