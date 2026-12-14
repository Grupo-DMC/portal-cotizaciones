/**
 * Identificador de acceso: usuario, RUT o correo. Lo usan el formulario (validación y mensajes del
 * login corporativo) y el servidor (búsqueda de la cuenta), para que ambos decidan igual.
 */
import { limpiarRut, normalizarRut, validarRut } from "./rut";

export const pareceRut = (v: string) => /^[\d.\-kK\s]+$/.test(v) && /\d/.test(v) && limpiarRut(v).length >= 7;

export function tipoIdentificador(v: string): "correo" | "rut" | "usuario" {
  if (v.includes("@")) return "correo";
  return pareceRut(v) ? "rut" : "usuario";
}

/** Mensaje para el campo, o "" si el formato es aceptable. `v` ya viene sin espacios en los extremos. */
export function errorIdentificador(v: string): string {
  if (!v) return "Ingresa tu usuario, RUT o correo.";
  switch (tipoIdentificador(v)) {
    case "correo":
      return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? "" : "El correo no es válido. Revisa que esté completo, por ejemplo nombre@empresa.cl.";
    case "rut":
      return validarRut(v) ? "" : "El RUT no es válido. Revisa el dígito verificador.";
    default:
      return v.length >= 3 ? "" : "El usuario debe tener al menos 3 caracteres.";
  }
}

/** Forma única de cada identificador: correo y usuario en minúsculas; RUT sin puntos y con guion. */
export function normalizarIdentificador(v: string): string {
  const t = v.trim();
  if (tipoIdentificador(t) !== "rut") return t.toLowerCase();
  return normalizarRut(t).replace(/^(\d+)([\dK])$/, "$1-$2");
}
