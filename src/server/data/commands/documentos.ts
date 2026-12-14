import "server-only";
import { calcularTotales } from "@/lib/calculo";
import { precioSugerido } from "@/lib/precios";
import { ahora, hoy } from "@/server/reloj";
import { ErrorNegocio } from "../errores";
import { repos, type Repositorios } from "../repositorios";
import { accionActiva, defAccion } from "@/lib/estados";
import { enviarADespacho } from "@/server/servicios/despacho";
import { enviarAFacturacion } from "@/server/servicios/facturacion";
import type { Cliente, DocLinea, Documento, OrigenPrecio } from "../types";
import { notificar } from "./notificar";

export interface LineaInput {
  productoId: number | null;
  /** Solo se usa en líneas libres; con producto se toma el código del maestro. */
  codigo?: string;
  descripcion: string;
  cantidad: number;
  valorNeto: number;
  descuento: number;
  origenPrecio?: OrigenPrecio;
}
export interface CotizacionInput {
  clienteId: number;
  clienteFinalId: number | null;
  sucursalId: number | null;
  proyecto: string;
  observaciones: string;
  lineas: LineaInput[];
}
export type ModoGuardado = { tipo: "nueva"; duplicadoDe?: number | null } | { tipo: "editar"; id: number };

const NETO_MAXIMO = 999_999_999_999;
const HREF = "/documentos";

async function documentoActivo(tx: Repositorios, id: number) {
  const d = await tx.documentos.porId(id);
  if (!d?.activo) throw new ErrorNegocio("El documento no existe o fue eliminado.");
  return d;
}

/**
 * Cliente, cliente final y sucursal. Al editar se pueden conservar los que el documento ya tenía
 * aunque hoy estén inactivos; al crear o duplicar, todos deben estar activos.
 */
async function resolverCliente(tx: Repositorios, i: CotizacionInput, anterior: Documento | null) {
  const cliente = await tx.clientes.porId(i.clienteId);
  if (!cliente) throw new ErrorNegocio("Elige el cliente del documento.");
  const exigirActivo = (c: Cliente, previo: number | null | undefined) => {
    if (!c.activo && previo !== c.id) throw new ErrorNegocio(`El cliente «${c.razonSocial}» está inactivo: no se puede cotizar.`);
  };
  exigirActivo(cliente, anterior?.clienteId);

  let final: Cliente | null = null;
  if (cliente.tipo === "constructora") {
    final = i.clienteFinalId ? await tx.clientes.porId(i.clienteFinalId) : null;
    if (!final || final.id === cliente.id || final.tipo === "constructora") throw new ErrorNegocio("Elige para qué cliente es esta cotización.");
    exigirActivo(final, anterior?.clienteFinalId);
  }

  const dueno = final ?? cliente;
  const sucursal = i.sucursalId ? await tx.sucursales.porId(i.sucursalId) : null;
  if (i.sucursalId && (!sucursal || sucursal.clienteId !== dueno.id)) throw new ErrorNegocio("La sucursal no pertenece al cliente.");
  if (sucursal && !sucursal.activo && anterior?.sucursalId !== sucursal.id) throw new ErrorNegocio("La sucursal está inactiva.");
  return { cliente, final, sucursal };
}

/** El origen del precio lo determina el servidor; lo que declara el navegador solo puede marcarlo como editado. */
function origenDe(l: LineaInput, precioLista: number | null, previas: DocLinea[]): OrigenPrecio {
  if (l.valorNeto === 0) return "sin-precio";
  if (l.origenPrecio === "editado") return "editado";
  if (precioLista === l.valorNeto) return "lista";
  const previa = previas.find((p) => p.productoId === l.productoId && p.valorNeto === l.valorNeto);
  return previa?.origenPrecio ?? "editado";
}

async function armarLineas(tx: Repositorios, lineas: LineaInput[], listaId: number, anterior: Documento | null, origen: Documento | null) {
  if (lineas.length === 0) throw new ErrorNegocio("Agrega al menos un producto.");
  const [precios, productos] = await Promise.all([
    tx.precios.lineas(listaId),
    tx.productos.porIds(lineas.flatMap((l) => (l.productoId ? [l.productoId] : []))),
  ]);
  const previas = (anterior ?? origen)?.lineas ?? [];
  const t = calcularTotales(lineas);
  const detalle = lineas.map((l, i): DocLinea => {
    const n = i + 1;
    if (!(l.cantidad >= 0) || !(l.valorNeto >= 0) || !(l.descuento >= 0 && l.descuento <= 100)) {
      throw new ErrorNegocio(`La línea ${n} tiene cantidad, precio o descuento fuera de rango.`);
    }
    const p = l.productoId ? productos.find((x) => x.id === l.productoId) : undefined;
    if (l.productoId && !p) throw new ErrorNegocio(`La línea ${n} tiene un producto inválido.`);
    if (p && !p.activo && !anterior?.lineas.some((x) => x.productoId === p.id)) {
      throw new ErrorNegocio(`La línea ${n} (${p.codigo}) es un producto inactivo: reemplázalo o quita la línea.`);
    }
    if (!p && !l.descripcion.trim()) throw new ErrorNegocio(`La línea ${n} no tiene producto ni descripción.`);
    const precio = p ? precioSugerido(precios.find((x) => x.productoId === p.id)) : null;
    return {
      linea: n,
      productoId: p?.id ?? null,
      codigo: p?.codigo ?? l.codigo?.trim() ?? "",
      descripcion: l.descripcion.trim() || p?.descripcion || "",
      cantidad: l.cantidad,
      valorNeto: l.valorNeto,
      descuento: l.descuento,
      ...t.detalle[i],
      origenPrecio: origenDe(l, precio, previas),
    };
  });
  if (t.neto > NETO_MAXIMO) throw new ErrorNegocio("El total del documento es demasiado alto.");
  return { lineas: detalle, neto: t.neto, iva: t.iva, total: t.total };
}

/**
 * Crea o actualiza una cotización. Los totales se calculan aquí y quedan guardados.
 * - Nueva / duplicada: folio correlativo, fecha de hoy, Pendiente, ejecutivo = usuario. Siempre es
 *   Cotización (la Nota de venta está deshabilitada).
 * - Editar: conserva folio, fecha, tipo, estado y ejecutivo. Se puede editar cualquier estado.
 */
export function guardarCotizacion(i: CotizacionInput, usuarioId: number, modo: ModoGuardado) {
  return repos().transaccion(async (tx) => {
    const anterior = modo.tipo === "editar" ? await documentoActivo(tx, modo.id) : null;
    const origen = modo.tipo === "nueva" && modo.duplicadoDe ? await documentoActivo(tx, modo.duplicadoDe) : null;

    const { cliente, final, sucursal } = await resolverCliente(tx, i, anterior);
    const proyecto = i.proyecto.trim();
    if (!proyecto) throw new ErrorNegocio("Escribe el nombre del proyecto.");
    const detalle = await armarLineas(tx, i.lineas, cliente.listaPrecioId, anterior, origen);

    const datos = {
      clienteId: cliente.id,
      razonSocial: cliente.razonSocial,
      rut: cliente.rut,
      direccion: [cliente.direccion, cliente.comuna].filter(Boolean).join(", ") || (final ? "" : sucursal?.direccion ?? ""),
      telefono: cliente.telefono,
      clienteFinalId: final?.id ?? null,
      clienteFinalRazonSocial: final?.razonSocial ?? "",
      clienteFinalRut: final?.rut ?? "",
      sucursalId: sucursal?.id ?? null,
      proyecto,
      observaciones: i.observaciones.trim(),
      ...detalle,
    };

    let id: number;
    let folio: number;
    if (anterior) {
      ({ id, folio } = anterior);
      await tx.documentos.actualizar(id, { ...datos, ultimoSeguimiento: hoy() });
    } else {
      ({ id, folio } = await tx.documentos.crear({
        ...datos, tipo: "COT", fecha: hoy(), creadoEn: ahora(), estado: "P", activo: true, ejecutivoId: usuarioId, ultimoSeguimiento: null,
      }));
    }
    await tx.seguimientos.agregar({
      documentoId: id, fecha: ahora(), usuarioId,
      accion: anterior ? "EDITAR" : origen ? "DUPLICAR" : "CREAR",
      estadoAnterior: null,
      estadoNuevo: anterior ? null : "P",
      nota: origen ? `Copia del folio ${origen.folio}` : "",
    });
    // La constructora queda asociada al cliente final recién cuando la cotización se guarda.
    if (final && !cliente.clientesAsociados.includes(final.id)) {
      await tx.clientes.actualizar(cliente.id, { clientesAsociados: [...cliente.clientesAsociados, final.id] });
    }
    await notificar(tx, {
      tipo: anterior ? "doc_edita" : "doc_crea", actorId: usuarioId, referencia: String(folio),
      verbo: anterior
        ? ["editó el documento", "editaste el documento"]
        : origen ? ["duplicó la cotización como", "duplicaste como la cotización"] : ["creó la cotización", "creaste la cotización"],
      lugar: `${cliente.razonSocial} · ${proyecto}`, href: HREF,
    });
    return { id, folio, cliente: cliente.razonSocial, proyecto, total: detalle.total };
  });
}

/**
 * Ejecuta una acción de seguimiento del catálogo (src/lib/estados.ts): Enviado, Aprobado, Rechazado, Mandar a despacho,
 * Mandar a facturar o Sin novedades. Es el ÚNICO camino para cambiar el estado de un documento (el modal del Inicio y
 * "Actualizar estado" llaman a lo mismo).
 *  - Comprueba que el estado actual esté entre los `desde` de la acción (ErrorNegocio si no).
 *  - Cambia el estado si la acción tiene `destino`, y TODA acción reinicia el contador de días sin seguimiento.
 *  - Deja la entrada en el historial (con estadoAnterior/estadoNuevo solo si el estado cambia) y, si la acción avisa, la notificación.
 *  - Despacho y facturación: después de confirmar el cambio avisa a los servicios (hoy vacíos; ver src/server/servicios).
 */
export async function ejecutarAccion(documentoId: number, accionId: string, nota: string, usuarioId: number) {
  const def = defAccion(accionId);
  if (!def) throw new ErrorNegocio("La acción no existe.");
  if (!accionActiva(def.id)) throw new ErrorNegocio("Esta acción todavía no está disponible.");
  const resultado = await repos().transaccion(async (tx) => {
    const d = await documentoActivo(tx, documentoId);
    if (!def.desde.includes(d.estado)) {
      throw new ErrorNegocio("Esta cotización cambió de estado desde que se abrió la ventana.");
    }
    const estado = def.destino ?? d.estado;
    const cambia = estado !== d.estado;
    await tx.documentos.actualizar(d.id, { estado, ultimoSeguimiento: hoy() });
    await tx.seguimientos.agregar({
      documentoId: d.id, fecha: ahora(), usuarioId,
      accion: def.claveHistorial,
      estadoAnterior: cambia ? d.estado : null,
      estadoNuevo: cambia ? estado : null,
      nota: nota.trim(),
    });
    if (def.aviso) {
      await notificar(tx, {
        tipo: def.aviso.tipo, actorId: usuarioId, referencia: String(d.folio),
        verbo: [def.aviso.verbo[0], def.aviso.verbo[1]],
        lugar: `${d.razonSocial} · ${d.proyecto}`, href: HREF,
      });
    }
    const documento = (await tx.documentos.porId(d.id))!;
    return { cambia, estado, documento };
  });
  // Ya confirmado: se avisa a los servicios que sí hablan con otros módulos (nunca dentro de la transacción).
  if (def.id === "despacho") await enviarADespacho(resultado.documento);
  if (def.id === "facturar") await enviarAFacturacion(resultado.documento);
  return resultado;
}

/** Borrado lógico: el documento queda inactivo y su folio no se reutiliza. */
export function eliminarDocumento(documentoId: number, usuarioId: number) {
  return repos().transaccion(async (tx) => {
    const d = await documentoActivo(tx, documentoId);
    await tx.documentos.actualizar(d.id, { activo: false });
    await tx.seguimientos.agregar({
      documentoId: d.id, fecha: ahora(), usuarioId, accion: "ELIMINAR", estadoAnterior: d.estado, estadoNuevo: null, nota: "",
    });
    await notificar(tx, {
      tipo: "doc_anula", actorId: usuarioId, referencia: String(d.folio),
      verbo: ["eliminó el documento", "eliminaste el documento"], lugar: `${d.razonSocial} · ${d.proyecto}`, href: HREF,
    });
  });
}
