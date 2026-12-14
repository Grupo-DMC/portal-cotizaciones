/**
 * Orden y paginación del listado de documentos, por URL (`orden`, `dir`, `pagina`). Reglas de la demo.
 * Módulo puro: lo usan la consulta del servidor y los controles del navegador.
 */
import { norm } from "@/server/data/texto";

export const TAM_PAGINA_DOCS = 10;

/** `cliente` = razón social; `total` = total neto (la columna que muestra la tabla). */
export const COLUMNAS_ORDEN = ["folio", "fecha", "cliente", "total"] as const;
export type ColumnaOrden = (typeof COLUMNAS_ORDEN)[number];
export interface OrdenDocs { col: ColumnaOrden; dir: "asc" | "desc" }
export const ORDEN_INICIAL: OrdenDocs = { col: "folio", dir: "desc" };

/** Folio y fecha empiezan de mayor a menor; razón social y total, de menor a mayor. */
const direccionInicial = (col: ColumnaOrden): OrdenDocs["dir"] => (col === "folio" || col === "fecha" ? "desc" : "asc");

export function leerOrden(orden: string | undefined, dir: string | undefined): OrdenDocs {
  const col = COLUMNAS_ORDEN.find((c) => c === orden) ?? ORDEN_INICIAL.col;
  return { col, dir: dir === "asc" || dir === "desc" ? dir : direccionInicial(col) };
}

/** Al pulsar un encabezado: la misma columna invierte el sentido; otra empieza en el suyo. */
export function alternarOrden(actual: OrdenDocs, col: ColumnaOrden): OrdenDocs {
  if (actual.col !== col) return { col, dir: direccionInicial(col) };
  return { col, dir: actual.dir === "asc" ? "desc" : "asc" };
}

/** Parámetros de URL de un orden; el inicial no deja rastro. */
export function parametrosOrden(o: OrdenDocs) {
  const inicial = o.col === ORDEN_INICIAL.col && o.dir === ORDEN_INICIAL.dir;
  return { orden: inicial ? undefined : o.col, dir: inicial ? undefined : o.dir };
}

/** Copia ordenada. El desempate por folio sigue el mismo sentido. */
export function ordenarDocumentos<T extends { folio: number; fecha: string; razonSocial: string; neto: number }>(filas: T[], o: OrdenDocs): T[] {
  const sentido = o.dir === "asc" ? 1 : -1;
  const comparar: Record<ColumnaOrden, (a: T, b: T) => number> = {
    folio: () => 0,
    fecha: (a, b) => a.fecha.localeCompare(b.fecha),
    cliente: (a, b) => norm(a.razonSocial).localeCompare(norm(b.razonSocial), "es", { numeric: true }),
    total: (a, b) => a.neto - b.neto,
  };
  return [...filas].sort((a, b) => (comparar[o.col](a, b) || a.folio - b.folio) * sentido);
}
