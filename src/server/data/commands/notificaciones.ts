import "server-only";
import { repos } from "../repositorios";
import { bandejaDe } from "../queries/notificaciones";
import type { PreferenciasNotificacion } from "../types";

/** Marca como leídas las indicadas (o todas), solo entre las que el usuario puede ver. */
export async function marcarNotificacionesLeidas(usuario: { id: number; paginas: number[] }, ids?: number[]) {
  const visibles = (await bandejaDe(usuario)).items.map((n) => n.id);
  await repos().notificaciones.marcarLeidas(usuario.id, ids ? visibles.filter((id) => ids.includes(id)) : visibles);
}

export async function guardarPreferencias(p: PreferenciasNotificacion) {
  await repos().notificaciones.guardarPreferencias(p);
}
