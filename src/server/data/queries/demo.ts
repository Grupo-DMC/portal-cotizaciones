import "server-only";
import { desfaseDias, hoy } from "@/server/reloj";

const formato = new Intl.DateTimeFormat("es-CL", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/** "Hoy simulado" de la ventana de demostración. */
export async function estadoDemo() {
  return { fecha: formato.format(new Date(`${hoy()}T00:00:00Z`)), dias: desfaseDias() };
}
