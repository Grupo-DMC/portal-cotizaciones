import "server-only";
import type {
  CatalogosCliente, ClienteGuardado, FichaClienteVista, FilaCliente, FilaSucursal, ResumenCliente,
} from "@/lib/clientes";
import { REGIONES } from "@/lib/permisos";
import { versionFoto } from "../foto";
import { repos } from "../repositorios";
import { coincide } from "../texto";
import type { Cliente, ListaPrecio, Sucursal } from "../types";
import { ejecutivos, nombresDeUsuarios } from "./usuarios";

const porNombre = (a: { razonSocial: string }, b: { razonSocial: string }) => a.razonSocial.localeCompare(b.razonSocial, "es");
const matrizPrimero = (a: Sucursal, b: Sucursal) => Number(b.casaMatriz) - Number(a.casaMatriz) || a.nombre.localeCompare(b.nombre, "es");

export async function listarClientes(q?: string) {
  const [clientes, listas] = await Promise.all([repos().clientes.listar(), repos().precios.listas()]);
  return clientes
    // El RUT también se compara sin puntos ni guion.
    .filter((c) => coincide(q, c.rut, c.rut.replace(/[.\s-]/g, ""), c.rut.replace(/\./g, ""), c.razonSocial, c.direccion, c.comuna, c.email, c.contacto))
    .map((c) => ({ ...c, lista: listas.find((l) => l.id === c.listaPrecioId)?.nombre ?? "—" }))
    .sort(porNombre);
}

/** Una fila por cliente; el encargado es el de la casa matriz (o el contacto del cliente). */
export async function clientesParaExportar(q?: string) {
  const [clientes, sucursales, nombres] = await Promise.all([listarClientes(q), repos().sucursales.listar(), nombresDeUsuarios()]);
  return clientes.map((c) => ({
    ...c,
    encargado: sucursales.find((s) => s.clienteId === c.id && s.casaMatriz)?.encargado || c.contacto,
    ejecutivo: c.ejecutivoId ? nombres.get(c.ejecutivoId) ?? "" : "",
  }));
}

export async function clientePorId(id: number) {
  return repos().clientes.porId(id);
}

/** Cliente + ejecutivo + lista + sucursales + relaciones constructora/cliente. */
export async function fichaCliente(id: number) {
  const c = await repos().clientes.porId(id);
  if (!c) return null;
  const [todos, lista, sucursales, nombres] = await Promise.all([
    repos().clientes.listar(), repos().precios.listaPorId(c.listaPrecioId), repos().sucursales.deCliente(id), nombresDeUsuarios(),
  ]);
  const resumen = (x: { id: number; razonSocial: string; rut: string }) => ({ id: x.id, razonSocial: x.razonSocial, rut: x.rut });
  return {
    ...c,
    ejecutivo: c.ejecutivoId ? nombres.get(c.ejecutivoId) ?? "" : "",
    lista,
    sucursales: sucursales.sort(matrizPrimero),
    /** Clientes para los que trabaja (si es constructora). */
    trabajaPara: todos.filter((x) => c.clientesAsociados.includes(x.id)).map(resumen),
    /** Constructoras que le trabajan. */
    constructoras: todos.filter((x) => x.tipo === "constructora" && x.clientesAsociados.includes(c.id)).map(resumen),
  };
}

export async function sucursalesDeCliente(clienteId: number) {
  return (await repos().sucursales.deCliente(clienteId)).sort(matrizPrimero);
}

export async function listarSucursales() {
  return (await repos().sucursales.listar()).sort(matrizPrimero);
}

/* ------------------------------------------------------------------------------------------------
 * Consultas de VISTA de Comercial (contratos en @/lib/clientes). Las de arriba siguen para Nueva cotización
 * y para las pantallas que aún no se rehacen. Ninguna de estas devuelve la foto.
 * ---------------------------------------------------------------------------------------------- */

const aFila = (c: Cliente, listas: Map<number, ListaPrecio>, nombres: Map<number, string>): FilaCliente => ({
  id: c.id, rut: c.rut, razonSocial: c.razonSocial, contacto: c.contacto, telefono: c.telefono, email: c.email,
  direccion: c.direccion, comuna: c.comuna, region: c.region,
  ejecutivoId: c.ejecutivoId, ejecutivoNombre: c.ejecutivoId ? nombres.get(c.ejecutivoId) ?? "" : "",
  listaPrecioId: c.listaPrecioId, listaNombre: listas.get(c.listaPrecioId)?.nombre ?? "",
  activo: c.activo, tipo: c.tipo, clientesAsociados: [...c.clientesAsociados],
  tieneFoto: !!(c.foto || c.fotoVersion), fotoVersion: c.fotoVersion ?? versionFoto(c.foto),
});

const aFilaSucursal = (s: Sucursal): FilaSucursal => ({
  id: s.id, clienteId: s.clienteId, nombre: s.nombre, direccion: s.direccion, comuna: s.comuna, region: s.region,
  encargado: s.encargado, telefonoEncargado: s.telefonoEncargado, emailEncargado: s.emailEncargado, casaMatriz: s.casaMatriz, activo: s.activo,
});

async function referencias() {
  const [listas, nombres] = await Promise.all([repos().precios.listas(), nombresDeUsuarios()]);
  return { listas: new Map(listas.map((l) => [l.id, l])), nombres };
}

/** Todos los clientes (activos e inactivos) como filas livianas, por razón social. Sin foto. */
export async function listarClientesVista(): Promise<FilaCliente[]> {
  const [clientes, { listas, nombres }] = await Promise.all([repos().clientes.listar(), referencias()]);
  return clientes.sort(porNombre).map((c) => aFila(c, listas, nombres));
}

/** Foto del cliente (data URL) o null si no existe el cliente o no tiene foto. La sirve /api/clientes/[id]/foto. */
export async function fotoDeCliente(id: number): Promise<string | null> {
  return (await repos().clientes.porId(id))?.foto ?? null;
}

/** Un cliente con la forma de `ClienteOpc` (Nueva cotización) más lo de la fila; solo sucursales activas, matriz primero. */
export async function clienteGuardadoPorId(id: number): Promise<ClienteGuardado | null> {
  const c = await repos().clientes.porId(id);
  if (!c) return null;
  const [{ listas, nombres }, sucursales] = await Promise.all([referencias(), repos().sucursales.deCliente(id)]);
  const fila = aFila(c, listas, nombres);
  return {
    ...fila,
    asociados: fila.clientesAsociados,
    sucursales: sucursales.filter((s) => s.activo).sort(matrizPrimero).map((s) => ({ id: s.id, nombre: s.nombre, direccion: s.direccion, casaMatriz: s.casaMatriz })),
  };
}

/** Ficha: la fila + constructoras relacionadas + sucursales (matriz primero). null si no existe. */
export async function fichaClienteVista(id: number): Promise<FichaClienteVista | null> {
  const [todos, { listas, nombres }, sucursales] = await Promise.all([repos().clientes.listar(), referencias(), repos().sucursales.deCliente(id)]);
  const c = todos.find((x) => x.id === id);
  if (!c) return null;
  const resumen = (x: Cliente) => ({ id: x.id, razonSocial: x.razonSocial, rut: x.rut });
  return {
    cliente: aFila(c, listas, nombres),
    trabajaPara: todos.filter((x) => c.clientesAsociados.includes(x.id)).sort(porNombre).map(resumen),
    constructoras: todos.filter((x) => x.tipo === "constructora" && x.clientesAsociados.includes(c.id)).sort(porNombre).map(resumen),
    sucursales: sucursales.sort(matrizPrimero).map(aFilaSucursal),
  };
}

/**
 * Sucursales de un cliente para la pantalla de Sucursales, por orden de ingreso (id ascendente), como la demo: una sucursal
 * nueva queda al final y cambiar la casa matriz no mueve filas. (La ficha y Nueva cotización siguen con matriz primero.)
 */
export async function sucursalesVista(clienteId: number): Promise<FilaSucursal[]> {
  return (await repos().sucursales.deCliente(clienteId)).sort((a, b) => a.id - b.id).map(aFilaSucursal);
}

/** Franja de la pantalla de Sucursales. null = "Cliente no encontrado". */
export async function clienteResumen(id: number): Promise<ResumenCliente | null> {
  const c = await repos().clientes.porId(id);
  if (!c) return null;
  const sucursales = await repos().sucursales.deCliente(id);
  return {
    id: c.id, rut: c.rut, razonSocial: c.razonSocial, activo: c.activo, tipo: c.tipo,
    tieneFoto: !!(c.foto || c.fotoVersion), fotoVersion: c.fotoVersion ?? versionFoto(c.foto), totalSucursales: sucursales.length,
  };
}

/** Listas, ejecutivos (usuarios activos), regiones y clientes asociables para los combos del formulario. */
export async function catalogosCliente(): Promise<CatalogosCliente> {
  const [listas, ejecs, clientes] = await Promise.all([repos().precios.listas(), ejecutivos(), repos().clientes.listar()]);
  return {
    listas: listas.sort((a, b) => a.id - b.id).map((l) => ({ id: l.id, nombre: l.nombre, activo: l.activo })),
    ejecutivos: ejecs,
    regiones: REGIONES.map((r) => ({ value: r.value, label: r.label })),
    asociables: clientes
      .filter((c) => c.activo && c.tipo !== "constructora")
      .sort(porNombre)
      .map((c) => ({ id: c.id, razonSocial: c.razonSocial, rut: c.rut })),
  };
}
