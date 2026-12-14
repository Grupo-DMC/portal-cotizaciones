import "server-only";
import { tipoIdentificador } from "@/lib/identificador";
import { repos } from "../repositorios";
import { nombreCompleto } from "../texto";

/** Incluye el hash de la clave: solo para autenticación, nunca para pasarlo al cliente. */
export async function usuarioPorCorreo(correo: string) {
  return repos().usuarios.porCorreo(correo);
}
/** Busca por usuario, RUT o correo. Mismo cuidado: incluye el hash de la clave. */
export async function usuarioPorIdentificador(texto: string) {
  const v = texto.trim();
  const { usuarios } = repos();
  switch (tipoIdentificador(v)) {
    case "correo": return usuarios.porCorreo(v);
    case "rut": return usuarios.porRut(v);
    default: return usuarios.porUsuario(v);
  }
}
export async function usuarioPorId(id: number) {
  return repos().usuarios.porId(id);
}
export async function rolPorId(id: number) {
  return repos().roles.porId(id);
}

/** id → "Nombre Apellido" (incluye usuarios inactivos, para el historial). */
export async function nombresDeUsuarios() {
  return new Map((await repos().usuarios.listar()).map((u) => [u.id, nombreCompleto(u)]));
}

/** Usuarios activos, para elegir ejecutivo. */
export async function ejecutivos() {
  return (await repos().usuarios.listar()).filter((u) => u.activo).map((u) => ({ id: u.id, nombre: nombreCompleto(u) }));
}
