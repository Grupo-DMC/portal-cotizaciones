import "server-only";
import { esAdministrador, type SesionUsuario } from "./dal";

const APAGADO = ["0", "false", "off", "no"];

/** Datos ficticios y fuera de producción. */
export function esModoDemo() {
  return process.env.NODE_ENV !== "production" && (process.env.DATA_SOURCE || "mock") === "mock";
}

/**
 * Herramientas de demostración: solo administrador, nunca en producción ni con datos reales, y se
 * pueden ocultar con HERRAMIENTAS_DEMO=off. Lo comprueban la pantalla Y cada action.
 */
export function puedeUsarDemo(u: SesionUsuario) {
  return (
    esModoDemo() &&
    !APAGADO.includes((process.env.HERRAMIENTAS_DEMO ?? "").trim().toLowerCase()) &&
    esAdministrador(u)
  );
}
