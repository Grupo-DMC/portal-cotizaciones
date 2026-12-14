import "server-only";
import { repos, type FiltroMovimientos } from "../repositorios";
import { coincide } from "../texto";
import type { Saldo } from "../types";
import { nombresDeUsuarios } from "./usuarios";

const neto = (xs: Saldo[]) => xs.reduce((t, x) => t + x.saldo, 0);

export async function listarBodegas(q?: string) {
  return (await repos().bodegas.listar()).filter((b) => coincide(q, b.codigo, b.nombre));
}

export async function saldoTotal(productoId: number) {
  return neto(await repos().bodegas.saldos(productoId));
}

/** productoId → stock total. Los productos sin fila de saldo no aparecen. */
export async function stockPorProducto() {
  const m = new Map<number, number>();
  for (const s of await repos().bodegas.saldos()) m.set(s.productoId, (m.get(s.productoId) ?? 0) + s.saldo);
  return m;
}

export async function saldoPorBodega(productoId: number) {
  const [bodegas, saldos] = await Promise.all([repos().bodegas.listar(), repos().bodegas.saldos(productoId)]);
  return bodegas
    .map((bodega) => {
      const x = saldos.find((s) => s.bodegaId === bodega.id);
      return { bodega, entradas: x?.entradas ?? 0, salidas: x?.salidas ?? 0, saldo: x ? neto([x]) : 0 };
    })
    .filter((x) => x.entradas || x.salidas || x.saldo);
}

/** Productos activos con fila de saldo, ordenados por familia y código. */
export async function inventario(q?: string, familiaId?: number) {
  const [productos, familias, stock] = await Promise.all([repos().productos.listar(), repos().productos.familias(), stockPorProducto()]);
  return productos
    .filter((p) => p.activo && stock.has(p.id) && (!familiaId || p.familiaId === familiaId))
    .map((p) => {
      const fam = familias.find((f) => f.id === p.familiaId);
      return { ...p, codigoFamilia: fam?.codigo ?? "", familia: fam?.descripcion ?? "—", total: stock.get(p.id)! };
    })
    .filter((p) => coincide(q, p.codigoFamilia, p.familia, p.codigo, p.descripcion, p.total, p.estado))
    .sort((a, b) => a.codigoFamilia.localeCompare(b.codigoFamilia) || a.codigo.localeCompare(b.codigo, "es"));
}

/** Kardex, más reciente primero. */
export async function movimientosFiltrados(filtro: FiltroMovimientos = {}) {
  const [movimientos, productos, bodegas, nombres] = await Promise.all([
    repos().bodegas.movimientos(filtro), repos().productos.listar(), repos().bodegas.listar(), nombresDeUsuarios(),
  ]);
  return movimientos
    .map((m) => ({
      ...m,
      codigo: productos.find((p) => p.id === m.productoId)?.codigo ?? "—",
      bodega: bodegas.find((b) => b.id === m.bodegaId)?.nombre ?? "—",
      usuario: m.usuarioId ? nombres.get(m.usuarioId) ?? "—" : "—",
    }))
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id - a.id);
}
