// Uso: node scripts/hash-password.js "miContraseñaSegura"
// Genera el hash bcrypt que debes pegar en admin_users.password_hash
// (reemplaza el placeholder que dejó el seed del esquema SQL).
import bcrypt from "bcrypt";

const password = process.argv[2];
if (!password) {
  console.error("Uso: node scripts/hash-password.js <contraseña>");
  process.exit(1);
}

const hash = await bcrypt.hash(password, 12);
console.log(hash);
