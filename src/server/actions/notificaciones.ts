"use server";

import { z } from "zod";
import { TIPOS_NOTIFICACION, type Bandeja } from "@/lib/notificaciones";
import { requireUser } from "@/server/auth/dal";
import * as cmd from "@/server/data/commands";
import { bandejaDe, preferenciasDe } from "@/server/data/queries";
import { idNum } from "./helpers";

/*
 * Ambas devuelven la bandeja ya actualizada en vez de revalidar: el panel la aplica sin volver a
 * renderizar la página (que puede tener un formulario a medio llenar).
 */

/** Sin `ids` marca todas las visibles. Solo afecta al usuario de la sesión. */
export async function marcarNotificacionesLeidasAction(ids?: number[]): Promise<Bandeja> {
  const user = await requireUser();
  await cmd.marcarNotificacionesLeidas(user, z.array(idNum).max(500).optional().parse(ids));
  return bandejaDe(user);
}

// Avisos del navegador y sonido no llegan aquí: son de cada equipo (localStorage).
const preferenciasSchema = z.object({
  verMisCambios: z.boolean(),
  niveles: z.partialRecord(z.enum(TIPOS_NOTIFICACION), z.enum(["avisar", "mostrar", "ocultar"])),
});

export async function guardarPreferenciasAction(entrada: unknown): Promise<Bandeja> {
  const user = await requireUser();
  const p = preferenciasSchema.parse(entrada);
  const actuales = await preferenciasDe(user.id);
  await cmd.guardarPreferencias({ usuarioId: user.id, verMisCambios: p.verMisCambios, niveles: { ...actuales.niveles, ...p.niveles } });
  return bandejaDe(user);
}
