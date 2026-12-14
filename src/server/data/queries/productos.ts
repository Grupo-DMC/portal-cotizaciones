import "server-only";
import type { ProductoLigero } from "@/lib/clientes";
import { repos } from "../repositorios";
import { coincide } from "../texto";
import { saldoTotal, stockPorProducto } from "./inventario";

const porCodigo = (a: { codigo: string; descripcion: string }, b: { codigo: string; descripcion: string }) =>
  a.codigo.localeCompare(b.codigo, "es") || a.descripcion.localeCompare(b.descripcion, "es");

export async function listarFamilias(q?: string) {
  return (await repos().productos.familias()).filter((f) => coincide(q, f.codigo, f.descripcion));
}

/** `stock`: saldo total, o `null` si el producto no tiene control de stock (sin fila de saldo). `subfamilia`: nombre o "". */
export async function listarProductos(q?: string, familiaId?: number) {
  const [productos, familias, subfamilias, stock] = await Promise.all([
    repos().productos.listar(), repos().productos.familias(), repos().productos.subfamilias(), stockPorProducto(),
  ]);
  return productos
    .filter((p) => !familiaId || p.familiaId === familiaId)
    .map((p) => {
      const fam = familias.find((f) => f.id === p.familiaId);
      return {
        ...p,
        familia: fam?.descripcion ?? "—",
        codigoFamilia: fam?.codigo ?? "",
        subfamilia: subfamilias.find((x) => x.id === p.subfamiliaId)?.descripcion ?? "",
        stock: stock.get(p.id) ?? null,
      };
    })
    .filter((p) => coincide(q, p.id, p.codigo, p.descripcion, p.cantidad, p.formato, p.familia, p.subfamilia, p.estado, p.activo ? "S" : "N"))
    .sort(porCodigo);
}

export async function fichaProducto(id: number) {
  const p = await repos().productos.porId(id);
  if (!p) return null;
  const [familias, subfamilias, stock] = await Promise.all([repos().productos.familias(), repos().productos.subfamilias(), saldoTotal(id)]);
  const fam = familias.find((f) => f.id === p.familiaId);
  const sub = subfamilias.find((x) => x.id === p.subfamiliaId);
  return {
    ...p,
    familia: fam ? `${fam.codigo} · ${fam.descripcion}` : "—",
    subfamilia: sub ? `${sub.codigo} · ${sub.descripcion}` : "—",
    stock,
  };
}

export async function productoPorId(id: number) {
  return repos().productos.porId(id);
}

export async function productosActivos() {
  return (await repos().productos.listar()).filter((p) => p.activo).sort(porCodigo);
}

/** Productos activos para elegir en la lista de precios: solo id, código y descripción (sin imagen ni stock). */
export async function productosLigeros(): Promise<ProductoLigero[]> {
  return (await repos().productos.listar()).filter((p) => p.activo).sort(porCodigo).map((p) => ({ id: p.id, codigo: p.codigo, descripcion: p.descripcion }));
}

/**
 * Catálogo del editor: productos activos con su stock (`null` = sin control de stock, no es 0).
 * `incluirIds` agrega productos hoy inactivos que ya estaban en el documento que se edita o duplica
 * (marcados `activo: false`).
 */
export async function productosParaCotizar(incluirIds: number[] = []) {
  const [productos, stock] = await Promise.all([repos().productos.listar(), stockPorProducto()]);
  return productos
    .filter((p) => p.activo || incluirIds.includes(p.id))
    .sort(porCodigo)
    .map((p) => ({ id: p.id, codigo: p.codigo, descripcion: p.descripcion, activo: p.activo, stock: stock.get(p.id) ?? null }));
}

/** productoId → imagen (data URL), para el PDF (se usa en el servidor). */
export async function imagenesDeProductos(ids: number[]): Promise<Record<number, string | null>> {
  return repos().productos.imagenes(ids);
}

/**
 * productoId → dirección de la imagen, para las hojas que se ven en el navegador. No se mandan los
 * bytes dentro de la respuesta: varias imágenes grandes pasarían el límite de 4,5 MB de Vercel.
 */
export async function urlsDeImagenes(ids: number[]): Promise<Record<number, string | null>> {
  const versiones = await repos().productos.versionesImagen(ids);
  return Object.fromEntries(Object.entries(versiones).map(([id, v]) => [id, `/api/productos/${id}/imagen?v=${v}`]));
}

/** Imagen (data URL) de un producto; null si no tiene. La sirve /api/productos/[id]/imagen. */
export async function imagenDeProducto(id: number): Promise<string | null> {
  return (await repos().productos.imagenes([id]))[id] ?? null;
}
