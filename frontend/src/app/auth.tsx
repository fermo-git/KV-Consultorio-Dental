import { createContext, useContext, useState } from "react";
import { login as apiLogin, type AdminInfo } from "./api";

type AuthContextValue = {
  token: string | null;
  admin: AdminInfo | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  // El token se guarda SOLO en memoria (estado de React), nunca en localStorage.
  // localStorage es legible por cualquier script que logre inyectarse en la página
  // (XSS), y ese token daría acceso completo al panel con los datos de pacientes.
  // La contrapartida: al recargar la página hay que iniciar sesión de nuevo.
  const [token, setToken] = useState<string | null>(null);
  const [admin, setAdmin] = useState<AdminInfo | null>(null);

  const login = async (email: string, password: string) => {
    const { token: newToken, admin: newAdmin } = await apiLogin(email, password);
    setToken(newToken);
    setAdmin(newAdmin);
  };

  const logout = () => {
    setToken(null);
    setAdmin(null);
  };

  return (
    <AuthContext.Provider value={{ token, admin, isAuthenticated: !!token, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
