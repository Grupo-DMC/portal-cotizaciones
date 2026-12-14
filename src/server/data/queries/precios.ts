import "server-only";
import type { FilaPrecio } from "@/lib/clientes";
import { precioSugerido } from "@/lib/precios";
import { repos } from "../repositorios";
import { coincide } from "../texto";

export async function listarListas(q?: string) {
  return (await repos().precios.listas()).filter((l) => coincide(q, l.id, l.nombre));
}
export async function listaPorId(id: number) {
  return repos().precios.listaPorId(id);
}
export async function preciosDeLista(listaId: number, q?: string) {
  return (await repos().precios.lineas(listaId))
    .filter((p) => coincide(q, p.codigo, p.descripcion))
    .sort((a, b) => a.codigo.localeCompare(b.codigo, "es") || a.descripcion.localeCompare(b.descripcion, "es"));
}
/** listaId → productoId → precio sugerido (solo productos con precio). */
export async function mapaPrecios() {
  const m: Record<number, Record<number, number>> = {};
  for (const p of await repos().precios.lineas()) {
    const precio = precioSugerido(p);
    if (p.productoId != null && precio != null) (m[p.listaId] ??= {})[p.productoId] = precio;
  }
  return m;
}

/** Líneas de una lista como filas de vista, ordenadas por código y descripción (orden natural: "MD01 20" antes de "MD01 100"). */
export async function lineasDePrecio(listaId: number): Promise<FilaPrecio[]> {
  return (await repos().precios.lineas(listaId))
    .sort((a, b) => a.codigo.localeCompare(b.codigo, "es", { numeric: true }) || a.descripcion.localeCompare(b.descripcion, "es", { numeric: true }))
    .map((p) => ({ id: p.id, productoId: p.productoId, codigo: p.codigo, descripcion: p.descripcion, precioLista: p.precioLista, precioVenta: p.precioVenta }));
}
