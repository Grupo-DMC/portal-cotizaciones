import "server-only";
import { ahora } from "@/server/reloj";
import type { Repositorios } from "../repositorios";
import type { TipoNotificacion } from "../types";

export interface Aviso {
  tipo: TipoNotificacion;
  actorId: number;
  /** [tercera persona, segunda persona]. */
  verbo: [string, string];
  referencia?: string;
  lugar: string;
  href: string;
}

export function notificar(tx: Repositorios, { verbo, referencia = "", ...resto }: Aviso) {
  return tx.notificaciones.agregar({
    ...resto, verbo: verbo[0], verboPropio: verbo[1], referencia, detalle: "", fecha: ahora(), leidaPor: [],
  });
}
