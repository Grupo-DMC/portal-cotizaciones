"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type {
  CatalogosCliente, ClienteGuardado, EntradaCliente, EntradaPrecio, EntradaSucursal, FilaPrecio, ProductoLigero, ResultadoAccion,
  ResultadoGuardarCliente, ResultadoGuardarPrecio, SucursalGuardada,
} from "@/lib/clientes";
import { AVISOS, validarPrecio } from "@/lib/validar-cliente";
import { requirePermission } from "@/server/auth/dal";
import * as cmd from "@/server/data/commands";
import { ErrorCampos, ErrorNegocio } from "@/server/data/errores";
import * as q from "@/server/data/queries";
import { imagenOpc, idNum } from "./helpers";

/**
 * Server actions de Comercial (Clientes, Sucursales, Lista de precios).
 *
 * Contrato: reciben UN objeto tipado (no FormData) y DEVUELVEN `ResultadoAccion` (nunca `redirect`) para que la UI
 * muestre los errores por campo con los textos exactos de la demo y el toast (`aviso`). Cada una exige el permiso
 * que ya exigía y re-valida todo en el servidor con `@/lib/validar-cliente` (el navegador no es de fiar).
 * Tras escribir llaman a `revalidatePath("/", "layout")`: el layout no se vuelve a renderizar al navegar y la campana
 * (que ahora recibe sus avisos con el layout) quedaría vieja. Next despacha las actions de a una por navegador:
 * la UI debe bloquear el botón mientras corren.
 *
 * Los errores de reglas de negocio vuelven como `{ ok:false, errores:{campo:msg} }` (ErrorCampos) o
 * `{ ok:false, errores:{}, mensaje }` (ErrorNegocio sin campo). Los errores de forma del objeto (zod) devuelven
 * `mensaje: "Datos no válidos."` (solo la foto tiene mensaje por campo).
 */

const aError = (e: unknown): ResultadoAccion<never> => {
  if (e instanceof ErrorCampos) return { ok: false, errores: e.errores };
  if (e instanceof ErrorNegocio) return { ok: false, errores: {}, mensaje: e.message };
  throw e;
};

function formaInvalida(error: z.ZodError): ResultadoAccion<never> {
  const errores: Record<string, string> = {};
  for (const i of error.issues) if (i.path[0] === "foto") errores.foto = i.message;
  return { ok: false, errores, mensaje: "Datos no válidos." };
}

/** El layout (campana) y las pantallas de Comercial se vuelven a renderizar con los datos nuevos. */
const refrescar = () => revalidatePath("/", "layout");

const texto = z.string().max(2000).default("");
const idOpcional = z.number().int().positive().nullish();
const numeroOnulo = z.number().nullable();

/* ----------------------------------------------------------------- Clientes */
const clienteSchema = z.object({
  id: idOpcional,
  rut: z.string().max(100),
  razonSocial: z.string().max(2000),
  contacto: texto,
  telefono: texto,
  email: texto,
  direccion: texto,
  comuna: texto,
  region: texto,
  ejecutivoId: z.number().int().nullish().transform((v) => (v && v > 0 ? v : null)),
  listaPrecioId: numeroOnulo,
  tipo: z.enum(["cliente", "constructora"]).default("cliente"),
  clientesAsociados: z.array(z.number().int().positive()).max(500).default([]),
  pendientes: z
    .array(z.object({ razonSocial: z.string().max(2000), rut: z.string().max(100), listaPrecioId: numeroOnulo, idTemporal: z.string().max(100).optional() }))
    .max(50)
    .default([]),
  // undefined = conservar; null o "" = quitar.
  foto: z.preprocess((v) => (v === null ? "" : v), imagenOpc).optional(),
  activo: z.boolean().optional(),
});

/**
 * Crea o edita un cliente (permiso 201). Si es constructora, crea y asocia en el mismo guardado a los
 * `pendientes` (alta rápida); si algo falla, incluido un pendiente, no se guarda nada.
 * Aviso: "Cliente creado" / "Cliente actualizado". Errores por campo: ver `ORDEN_ERRORES_CLIENTE`
 * y `claveErrorPendiente` en `@/lib/validar-cliente`.
 */
export async function guardarClienteAction(entrada: EntradaCliente): Promise<ResultadoAccion<ResultadoGuardarCliente>> {
  const user = await requirePermission(201);
  const r = clienteSchema.safeParse(entrada);
  if (!r.success) return formaInvalida(r.error);
  const { id, pendientes, listaPrecioId, ...resto } = r.data;
  try {
    const guardado = await cmd.guardarClienteCompleto(
      {
        id: id ?? null,
        datos: { ...resto, listaPrecioId, tipo: resto.tipo },
        pendientes: pendientes.map((p) => ({ ...p, listaPrecioId: p.listaPrecioId as number })),
      },
      user.id,
    );
    refrescar();
    const [cliente, ...creados] = await Promise.all([guardado.id, ...guardado.idsCreados].map((x) => q.clienteGuardadoPorId(x)));
    if (!cliente) throw new ErrorNegocio("El cliente no existe.");
    return {
      ok: true,
      datos: { modo: guardado.creado ? "creado" : "editado", cliente, creados: creados.filter((c): c is ClienteGuardado => c !== null) },
      aviso: guardado.creado ? AVISOS.clienteCreado : AVISOS.clienteActualizado,
    };
  } catch (e) {
    return aError(e);
  }
}

/**
 * Desactiva o reactiva (permiso 201). `activar` = estado deseado: si ya está así no cambia nada (ni aviso ni campana).
 * Sin `activar` se invierte. Aviso: "Cliente desactivado" / "Cliente reactivado".
 */
export async function alternarClienteAction(id: number, activar?: boolean): Promise<ResultadoAccion<ClienteGuardado>> {
  const user = await requirePermission(201);
  const idv = idNum.safeParse(id);
  if (!idv.success) return { ok: false, errores: {}, mensaje: "El cliente no existe." };
  try {
    const r = await cmd.alternarCliente(idv.data, user.id, typeof activar === "boolean" ? activar : undefined);
    if (r.cambio) refrescar();
    const cliente = await q.clienteGuardadoPorId(idv.data);
    if (!cliente) throw new ErrorNegocio("El cliente no existe.");
    return { ok: true, datos: cliente, aviso: r.cambio ? (r.activo ? AVISOS.clienteReactivado : AVISOS.clienteDesactivado) : undefined };
  } catch (e) {
    return aError(e);
  }
}

/* --------------------------------------------------------------- Sucursales */
const sucursalSchema = z.object({
  clienteId: idNum,
  id: idOpcional,
  nombre: z.string().max(2000),
  direccion: texto,
  comuna: texto,
  region: texto,
  encargado: texto,
  telefonoEncargado: texto,
  emailEncargado: texto,
  casaMatriz: z.boolean().default(false),
  activo: z.boolean().optional(),
});

/**
 * Crea o edita una sucursal (permiso 201). Una sola casa matriz por cliente. Aviso: "Sucursal creada" / "Sucursal actualizada".
 * Errores por campo: ver `ORDEN_ERRORES_SUCURSAL`.
 */
export async function guardarSucursalAction(entrada: EntradaSucursal): Promise<ResultadoAccion<SucursalGuardada>> {
  const user = await requirePermission(201);
  const r = sucursalSchema.safeParse(entrada);
  if (!r.success) return formaInvalida(r.error);
  const { clienteId, id, ...datos } = r.data;
  try {
    const guardada = await cmd.guardarSucursal(clienteId, id ?? null, datos, user.id);
    refrescar();
    const fila = (await q.sucursalesVista(clienteId)).find((s) => s.id === guardada);
    if (!fila) throw new ErrorNegocio("La sucursal no existe.");
    return { ok: true, datos: fila, aviso: id ? AVISOS.sucursalActualizada : AVISOS.sucursalCreada };
  } catch (e) {
    return aError(e);
  }
}

/* ------------------------------------------------------------------ Precios */
const precioSchema = z.object({
  listaId: idNum,
  productoId: idOpcional,
  precioLista: z.union([z.string().max(40), z.number(), z.null()]),
  precioVenta: z.union([z.string().max(40), z.number(), z.null()]).optional(),
});

/**
 * Agrega o actualiza el precio de un producto en una lista (permiso 202: ver una lista solo exige 201).
 * Aviso: "Producto agregado a la lista" / "Precio actualizado". Errores: ver `ORDEN_ERRORES_PRECIO`.
 * Devuelve además cuántos clientes usan la lista (calculado en el servidor).
 */
export async function guardarPrecioAction(entrada: EntradaPrecio): Promise<ResultadoAccion<ResultadoGuardarPrecio>> {
  const user = await requirePermission(202);
  const r = precioSchema.safeParse(entrada);
  if (!r.success) return formaInvalida(r.error);
  const { listaId, productoId, precioLista, precioVenta } = r.data;
  try {
    const v = validarPrecio({ productoId, precioLista, precioVenta });
    if (!v.datos) return { ok: false, errores: v.errores };
    const res = await cmd.guardarPrecio({ listaId, productoId: v.datos.productoId, precioLista: v.datos.precioLista, precioVenta: v.datos.precioVenta }, user.id);
    refrescar();
    return { ok: true, datos: res, aviso: res.actualizada ? AVISOS.precioActualizado : AVISOS.productoAgregado };
  } catch (e) {
    return aError(e);
  }
}

/* ---------------------------------------------------------- Solo lectura (UI) */
/**
 * Líneas de una lista de precios (permiso 201), ordenadas por código. Si la pantalla anfitriona ya las tiene
 * (o la lista es muy grande) no hace falta llamarla: ver `lineasDePrecio` en queries.
 */
export async function lineasDePrecioAction(listaId: number): Promise<ResultadoAccion<FilaPrecio[]>> {
  await requirePermission(201);
  const id = idNum.safeParse(listaId);
  if (!id.success) return { ok: false, errores: {}, mensaje: "La lista no existe." };
  if (!(await q.listaPorId(id.data))) return { ok: false, errores: {}, mensaje: "La lista no existe." };
  return { ok: true, datos: await q.lineasDePrecio(id.data) };
}

/** Listas, ejecutivos, regiones y clientes asociables para los combos (permiso 201). Para anfitriones sin esos datos (Nueva cotización). */
export async function catalogosClienteAction(): Promise<ResultadoAccion<CatalogosCliente>> {
  await requirePermission(201);
  return { ok: true, datos: await q.catalogosCliente() };
}

/** Productos activos {id, código, descripción} para el combo "Agregar producto" (permiso 202, el de guardar precios). */
export async function productosLigerosAction(): Promise<ResultadoAccion<ProductoLigero[]>> {
  await requirePermission(202);
  return { ok: true, datos: await q.productosLigeros() };
}
