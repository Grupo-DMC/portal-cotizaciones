import "server-only";
import { adelantarDias, restablecerReloj } from "@/server/reloj";
import { ErrorNegocio } from "../errores";
import { repos } from "../repositorios";

/**
 * Modo demostración. La sesión, el entorno y el permiso los exige la action (server/actions/demo.ts).
 * Además se niega fuera de la implementación demo.
 */
function soloDemo() {
  const r = repos();
  if (!r.restablecerDemo) throw new ErrorNegocio("Disponible solo en modo demostración.");
  return r.restablecerDemo;
}

export async function pasarDiasDemo(dias = 3) {
  soloDemo();
  adelantarDias(dias);
}

export async function volverAHoyDemo() {
  soloDemo();
  restablecerReloj();
}

export async function restablecerDemo() {
  const reiniciar = soloDemo();
  restablecerReloj();
  await reiniciar();
}
