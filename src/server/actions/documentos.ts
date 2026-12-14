"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { esAdministrador, requirePermission } from "@/server/auth/dal";
import { PERMISOS_COTIZACION } from "@/lib/permisos";
import { maxDosDecimales } from "@/lib/calculo";
import * as cmd from "@/server/data/commands";
import { datosSeguimiento, documentoPorId, tarjetaSeguimientoDe, urlsDeImagenes, vistaDocumento } from "@/server/data/queries";
import { conNegocio, idNum, idOpc, textoOpc, type ActionState } from "./helpers";
import { href } from "@/lib/urls";
import { ACCIONES_ID, ordenarAcciones, secuenciaValida, type AccionId } from "@/lib/estados";
import type { VistaDocumento } from "@/lib/vista-documento";
import type { DatosSeguimiento, ResultadoAccion } from "@/lib/seguimiento";

const lineaSchema = z.object({
  productoId: z.number().int().positive().nullable(),
  codigo: z.string().trim().max(50).optional(),
  descripcion: z.string().trim().max(200),
  // Cantidad y precio base: hasta 2 decimales. En 0 se permiten (el prototipo solo advierte).
  cantidad: z.number().min(0, "La cantidad no puede ser negativa").max(1_000_000, "Cantidad demasiado alta").refine(maxDosDecimales, "La cantidad admite como máximo 2 decimales"),
  valorNeto: z.number().min(0, "El precio base no puede ser negativo").max(2_000_000_000, "Precio base demasiado alto").refine(maxDosDecimales, "El precio base admite como máximo 2 decimales"),
  descuento: z.number().min(0, "El descuento no puede ser negativo").max(100, "El descuento no puede superar 100%"),
  origenPrecio: z.enum(["lista", "editado", "sin-precio"]).optional(),
});

const cotizacionSchema = z.object({
  modo: z.enum(["nueva", "editar"]),
  documentoId: idOpc,
  clonadoDe: idOpc,
  clienteId: idNum,
  clienteFinalId: idOpc,
  sucursalId: idOpc,
  proyecto: textoOpc(120),
  // El formulario envía los saltos de línea como CRLF. El tope es holgado porque el sistema antiguo guardó
  // observaciones de más de 1.000 caracteres: esas cotizaciones se deben poder editar y duplicar.
  observaciones: z.preprocess((v) => (typeof v === "string" ? v.replace(/\r\n/g, "\n") : v), textoOpc(10_000)),
});

/** Lo que devuelve guardar una cotización nueva o duplicada, para la ventana "Listo, cotización N guardada". */
export interface DocumentoGuardado {
  id: number;
  folio: number;
  /** Razón social. */
  cliente: string;
  proyecto: string;
  /** Con IVA. */
  total: number;
}
export type EstadoGuardar = ActionState & { guardado?: DocumentoGuardado };

/**
 * Nueva y duplicada devuelven `{ guardado }` sin navegar. Editar redirige al listado con
 * `?ok=cot-actualizada&folio=N&destacar=ID` (aviso y fila marcada).
 */
export async function guardarCotizacionAction(_p: EstadoGuardar | undefined, fd: FormData): Promise<EstadoGuardar | undefined> {
  const user = await requirePermission(...PERMISOS_COTIZACION);

  const base = cotizacionSchema.safeParse(Object.fromEntries(fd));
  if (!base.success) {
    const largo = base.error.issues.find((i) => i.path[0] === "proyecto" || i.path[0] === "observaciones");
    if (largo) return { error: `${largo.path[0] === "proyecto" ? "Proyecto" : "Observaciones"}: ${largo.message.toLowerCase()}.` };
    return { error: "Revise los datos del documento (el cliente es obligatorio)." };
  }

  let lineasCrudas: unknown;
  try {
    const s = String(fd.get("lineas") ?? "");
    if (s.length > 200_000) throw new Error("grande");
    lineasCrudas = JSON.parse(s);
  } catch {
    return { error: "No se pudo leer el detalle de productos." };
  }
  const lineas = z.array(lineaSchema).min(1, "Agrega al menos un producto.").max(100, "Máximo 100 líneas por documento.").safeParse(lineasCrudas);
  if (!lineas.success) {
    const m = lineas.error.issues[0];
    const n = typeof m.path[0] === "number" ? ` (línea ${m.path[0] + 1})` : "";
    return { error: `${m.message}${n}` };
  }
  const d = base.data;
  if (d.modo === "editar" && !d.documentoId) return { error: "Falta el documento a editar." };

  let resultado: DocumentoGuardado | undefined;
  const e = await conNegocio(async () => {
    resultado = await cmd.guardarCotizacion(
      { clienteId: d.clienteId, clienteFinalId: d.clienteFinalId, sucursalId: d.sucursalId, proyecto: d.proyecto, observaciones: d.observaciones, lineas: lineas.data },
      user.id,
      d.modo === "editar" ? { tipo: "editar", id: d.documentoId! } : { tipo: "nueva", duplicadoDe: d.clonadoDe },
    );
  });
  if (e) return e;
  // El layout no se vuelve a renderizar al navegar: sin esto la campana quedaría vieja.
  revalidatePath("/", "layout");
  if (d.modo !== "editar") return { guardado: resultado! };
  const { id, folio } = resultado!;
  redirect(href("/documentos", { ok: "cot-actualizada", folio, pdf: id, descargar: 1, destacar: id }));
}

/** Imágenes de los productos elegidos en el editor, para la vista previa (`imprimibleDesdeBorrador`). */
export async function imagenesProductosAction(ids: number[]): Promise<Record<number, string | null>> {
  await requirePermission(...PERMISOS_COTIZACION);
  const r = z.array(z.number().int().positive()).max(100).safeParse(ids);
  return r.success ? urlsDeImagenes(r.data) : {};
}

const nota = textoOpc(500);

export type ResultadoEliminar = { error: string } | { folio: number };

/** Datos de la ventana "Vista documento" (hoja y seguimiento). null si ya no existe. */
export async function vistaDocumentoAction(id: number): Promise<VistaDocumento | null> {
  await requirePermission(302);
  const r = idNum.safeParse(id);
  return r.success ? vistaDocumento(r.data) : null;
}

/** Lo que la ventana del recordatorio necesita al abrirse (datos frescos, no los de la última carga de la página). */
export async function cargarSeguimientoAction(): Promise<DatosSeguimiento> {
  const user = await requirePermission(...PERMISOS_COTIZACION);
  return datosSeguimiento(user.id, esAdministrador(user));
}

/**
 * LA acción de seguimiento (Enviado, Aprobado, Rechazado, Mandar a despacho, Mandar a facturar, Sin novedades): la usan el
 * modal del Inicio y "Actualizar estado". Una sola acción; ver `ejecutarAccionesAction` para despacho + facturar juntos.
 */
export async function ejecutarAccionAction(id: number, accion: string, texto: string): Promise<ResultadoAccion> {
  return ejecutarAccionesAction(id, [{ accion, nota: texto }]);
}

/**
 * Ejecuta uno o varios pasos en orden sobre el mismo documento. Varios solo si son combinables (Mandar a despacho y Mandar a
 * facturar desde Aprobada; ver `secuenciaValida` en src/lib/estados.ts). CADA paso lleva su propia nota, que queda en su entrada
 * del historial. No navega: devuelve el resultado (con la última acción) y la lista del recordatorio al día. Vuelve a comprobar
 * todo en el servidor: permiso, que el documento exista y que siga en un estado desde el que se ofrece la elección. No restringe
 * por dueño: el Inicio solo muestra lo propio y lo del equipo. `datos` va siempre que se pueda (también en los errores).
 */
export async function ejecutarAccionesAction(id: number, pasos: { accion: string; nota: string }[]): Promise<ResultadoAccion> {
  const user = await requirePermission(...PERMISOS_COTIZACION);
  const accion = z.enum(ACCIONES_ID as [AccionId, ...AccionId[]], { error: "Elige una acción." });
  const r = z
    .object({ id: idNum, pasos: z.array(z.object({ accion, nota })).min(1, "Elige una acción.").max(ACCIONES_ID.length) })
    .safeParse({ id, pasos });
  if (!r.success) return { error: r.error.issues.find((i) => i.path.at(-1) === "nota")?.message ?? r.error.issues[0]?.message ?? "Revise los datos del seguimiento." };
  const alDia = () => datosSeguimiento(user.id, esAdministrador(user));

  const doc = await documentoPorId(r.data.id);
  if (!doc) return { error: "La cotización no existe o fue eliminada.", datos: await alDia() };
  if (!secuenciaValida(doc.estado, r.data.pasos.map((p) => p.accion))) {
    return { error: "Esta cotización cambió de estado desde que se abrió la ventana. Actualizamos la lista.", datos: await alDia() };
  }

  const orden = ordenarAcciones(r.data.pasos.map((p) => p.accion));
  let resultado: Awaited<ReturnType<typeof cmd.ejecutarAccion>> | undefined;
  const e = await conNegocio(async () => {
    for (const a of orden) resultado = await cmd.ejecutarAccion(doc.id, a, r.data.pasos.find((p) => p.accion === a)!.nota, user.id);
  });
  if (e) return { error: e.error ?? "No se pudo registrar el seguimiento.", datos: await alDia() };
  revalidatePath("/", "layout");
  const [datos, actual] = await Promise.all([alDia(), tarjetaSeguimientoDe(doc.id, user.id)]);
  return { cambia: doc.estado !== resultado!.estado, estado: resultado!.estado, accion: orden[orden.length - 1], datos, actual };
}

/** Borrado lógico (ver `eliminarDocumento`): el navegador avisa "Documento N eliminado" y recarga el listado. */
export async function eliminarDocumentoAction(id: number): Promise<ResultadoEliminar> {
  const user = await requirePermission(302);
  const doc = await documentoPorId(idNum.parse(id));
  if (!doc) return { error: "El documento no existe o fue eliminado." };
  await cmd.eliminarDocumento(doc.id, user.id);
  revalidatePath("/", "layout");
  return { folio: doc.folio };
}
