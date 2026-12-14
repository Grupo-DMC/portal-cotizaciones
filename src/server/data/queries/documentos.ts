import "server-only";
import { imprimibleDesdeDocumento, type DocumentoImprimible } from "@/lib/documento-imprimible";
import { ordenarDocumentos, ORDEN_INICIAL, TAM_PAGINA_DOCS, type OrdenDocs } from "@/lib/listado-documentos";
import { diasSinSeguimiento, esUrgente, requiereSeguimiento, type DatosSeguimiento, type TarjetaSeguimiento } from "@/lib/seguimiento";
import type { VistaDocumento } from "@/lib/vista-documento";
import { hoy } from "@/server/reloj";
import { ESTADOS_EN_SEGUIMIENTO } from "@/lib/estados";
import { repos, type FiltroDocumentos } from "../repositorios";
import { coincide } from "../texto";
import { ACCIONES_SEGUIMIENTO, nombreEstado, type Documento } from "../types";
import { imagenesDeProductos, urlsDeImagenes } from "./productos";
import { nombresDeUsuarios } from "./usuarios";

export interface FiltroDocs extends FiltroDocumentos { q?: string }

/**
 * Hasta dónde alcanza el recordatorio hacia atrás. Los datos traídos del sistema antiguo tienen miles
 * de documentos "Pendiente" de años atrás: sin tope taparían lo que sí hay que seguir.
 * SEGUIMIENTO_DIAS_MAXIMO (0 = sin tope); sin definir: 90 con SQL Server y sin tope en la demo.
 */
function actividadDesde(dia: string): string | undefined {
  const crudo = process.env.SEGUIMIENTO_DIAS_MAXIMO?.trim();
  const dias = crudo ? Number(crudo) : process.env.DATA_SOURCE === "mssql" ? 90 : 0;
  if (!(dias > 0)) return undefined;
  return new Date(Date.parse(`${dia}T00:00:00Z`) - dias * 86_400_000).toISOString().slice(0, 10);
}

/** Agrega a los documentos lo que las pantallas muestran (nombres, estado, días pendientes). */
export async function decorarDocumentos(listas: Documento[][]) {
  const [nombres, sucursales] = await Promise.all([nombresDeUsuarios(), repos().sucursales.listar()]);
  const nombreSucursal = new Map(sucursales.map((s) => [s.id, s.nombre]));
  const dia = hoy();
  const tope = actividadDesde(dia);
  return listas.map((documentos) =>
    documentos.map((d) => ({
      ...d,
      estadoNombre: nombreEstado(d.estado),
      ejecutivo: nombres.get(d.ejecutivoId) ?? "—",
      /** Nombre de la sucursal; "" si no tiene. */
      sucursal: (d.sucursalId && nombreSucursal.get(d.sucursalId)) || "",
      /** Días sin seguimiento si requiere recordatorio; null si no. */
      diasPendiente:
        requiereSeguimiento(d, dia) && (!tope || (d.ultimoSeguimiento ?? d.fecha) >= tope) ? diasSinSeguimiento(d, dia) : null,
    })),
  );
}

/** Documentos activos, folio descendente. Sin líneas. */
export async function listarDocumentos({ q, ...filtro }: FiltroDocs = {}) {
  const [documentos] = await decorarDocumentos([await repos().documentos.listar(filtro)]);
  const sinPuntos = (rut: string) => rut.replace(/\./g, "");
  return documentos
    .filter((d) =>
      coincide(q, d.folio, d.razonSocial, d.rut, sinPuntos(d.rut), d.clienteFinalRazonSocial, d.clienteFinalRut, sinPuntos(d.clienteFinalRut), d.proyecto, d.estadoNombre, d.ejecutivo, d.fecha),
    )
    .sort((a, b) => b.folio - a.folio);
}

/**
 * Una página del listado (10 filas), ya filtrada y ordenada, con los totales de TODO lo filtrado.
 *
 * `destacar` (id) es la fila que debe verse tras una acción: se salta a su página y, si los filtros
 * la ocultan, se reemplazan por su año y mes (como la demo). Por eso se devuelven los `filtros`
 * efectivos: los controles deben pintar esos, no los de la URL.
 */
export async function paginaDocumentos({
  filtros = {}, orden = ORDEN_INICIAL, pagina = 1, destacar,
}: {
  filtros?: FiltroDocs;
  orden?: OrdenDocs;
  pagina?: number;
  destacar?: number;
} = {}) {
  const buscado = destacar ? await documentoPorId(destacar) : null;
  let efectivos = filtros;
  let filas = ordenarDocumentos(await listarDocumentos(efectivos), orden);
  if (buscado && !filas.some((d) => d.id === buscado.id)) {
    efectivos = { anio: Number(buscado.fecha.slice(0, 4)), mes: Number(buscado.fecha.slice(5, 7)) };
    filas = ordenarDocumentos(await listarDocumentos(efectivos), orden);
  }
  const total = filas.length;
  const paginas = Math.max(1, Math.ceil(total / TAM_PAGINA_DOCS));
  const indice = buscado ? filas.findIndex((d) => d.id === buscado.id) : -1;
  const actual = indice >= 0 ? Math.floor(indice / TAM_PAGINA_DOCS) + 1 : Math.min(Math.max(pagina, 1), paginas);
  const inicio = (actual - 1) * TAM_PAGINA_DOCS;
  const visibles = filas.slice(inicio, inicio + TAM_PAGINA_DOCS);
  return {
    filas: visibles,
    filtros: efectivos,
    total,
    totalNeto: filas.reduce((t, d) => t + d.neto, 0),
    pagina: actual,
    paginas,
    /** "Mostrando desde–hasta de total"; 0 y 0 si no hay. */
    desde: total ? inicio + 1 : 0,
    hasta: inicio + visibles.length,
    destacado: indice >= 0 ? buscado!.id : null,
  };
}

/**
 * Documento guardado listo para la hoja y el PDF; null si no existe o está eliminado.
 * `imagenes`: "datos" (bytes incluidos, para el PDF) o "url" (para mostrarlo en el navegador).
 */
export async function documentoImprimible(id: number, imagenesComo: "datos" | "url" = "datos"): Promise<DocumentoImprimible | null> {
  const d = await documentoPorId(id);
  if (!d) return null;
  const [ejecutivo, sucursal, imagenes] = await Promise.all([
    ejecutivoDeDocumento(d),
    d.sucursalId ? repos().sucursales.porId(d.sucursalId) : null,
    (imagenesComo === "url" ? urlsDeImagenes : imagenesDeProductos)(d.lineas.flatMap((l) => (l.productoId ? [l.productoId] : []))),
  ]);
  return imprimibleDesdeDocumento(d, { ejecutivo, sucursal, imagenes });
}

/**
 * Todo lo de la ventana "Vista documento": la hoja y el seguimiento (editó, envió, aprobó, rechazó, despacho, facturar,
 * sin novedades y los cambios de estado antiguos, más "Creada" al final). null si no existe o está eliminado.
 */
export async function vistaDocumento(id: number): Promise<VistaDocumento | null> {
  const [documento, historial] = await Promise.all([documentoImprimible(id, "url"), historialDeDocumento(id)]);
  const d = await documentoPorId(id);
  if (!documento || !d) return null;
  const que = (a: (typeof historial)[number]) =>
    a.accion === "CAMBIO_ESTADO" && a.estadoNuevo ? `Cambió a ${nombreEstado(a.estadoNuevo)}` : a.accionNombre;
  return {
    id: d.id,
    folio: d.folio,
    estado: d.estado,
    documento,
    movimientos: historial
      // Todo el historial salvo la creación (va aparte en `creada`) y la eliminación (el documento ya no se ve).
      .filter((a) => a.accion !== "CREAR" && a.accion !== "DUPLICAR" && a.accion !== "ELIMINAR")
      .map((a) => ({ que: que(a), quien: a.usuario, cuando: a.fecha, nota: a.nota })),
    creada: { quien: documento.ejecutivo, fecha: d.fecha, nota: historial.find((a) => a.accion === "DUPLICAR")?.nota ?? "" },
  };
}

/** null si no existe o está eliminado. */
export async function documentoPorId(id: number): Promise<Documento | null> {
  const d = await repos().documentos.porId(id);
  return d?.activo ? d : null;
}

export async function opcionesFiltroDocs() {
  const { periodos, clientes: presentes, ultimaFecha: ultima } = await repos().documentos.resumenFiltros();
  const anios = [...new Set(periodos.map((p) => p.anio))].sort((a, b) => b - a);
  // Meses con documentos, por año.
  const mesesPorAnio: Record<number, number[]> = {};
  for (const p of periodos) (mesesPorAnio[p.anio] ??= []).push(p.mes);
  for (const xs of Object.values(mesesPorAnio)) xs.sort((a, b) => a - b);
  // Clientes y clientes finales presentes en documentos.
  const clientes = presentes.filter((c) => c.id).sort((a, b) => a.razonSocial.localeCompare(b.razonSocial, "es"));
  // Año y mes por defecto: los del documento más reciente (no los de hoy).
  const reciente = ultima ? { anio: Number(ultima.slice(0, 4)), mes: Number(ultima.slice(5, 7)) } : null;
  return { anios, mesesPorAnio, clientes, reciente };
}

/** Historial de seguimiento, más reciente primero. */
export async function historialDeDocumento(documentoId: number) {
  const [filas, nombres] = await Promise.all([repos().seguimientos.deDocumento(documentoId), nombresDeUsuarios()]);
  return filas
    .map((s) => ({ ...s, accionNombre: ACCIONES_SEGUIMIENTO[s.accion], usuario: nombres.get(s.usuarioId) ?? "—" }))
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id - a.id);
}

export async function ejecutivoDeDocumento(d: Documento) {
  return (await nombresDeUsuarios()).get(d.ejecutivoId) ?? "—";
}

export async function sucursalDeDocumento(d: Documento) {
  return d.sucursalId ? ((await repos().sucursales.porId(d.sucursalId))?.nombre ?? "") : "";
}

export async function folioSiguiente() {
  return repos().documentos.siguienteFolio();
}

/**
 * Recordatorio: cotizaciones Pendientes, Enviadas o Aprobadas sin seguimiento hace 3 días o más, la más
 * antigua primero. Sin `ejecutivoId` devuelve las de todo el equipo: quien llama debe haber
 * comprobado que el usuario es administrador.
 */
export async function seguimientoPendiente(ejecutivoId?: number) {
  const filas = await listarDocumentos({
    ...(ejecutivoId ? { ejecutivoId } : {}),
    estados: ESTADOS_EN_SEGUIMIENTO,
    actividadDesde: actividadDesde(hoy()),
  });
  return filas
    .flatMap((d) => (d.diasPendiente == null ? [] : [{ ...d, dias: d.diasPendiente, urgente: esUrgente(d.diasPendiente) }]))
    .sort((a, b) => b.dias - a.dias || a.folio - b.folio);
}

/** Tarjeta de la ventana del recordatorio. `dias` se calcula con el reloj de la aplicación. */
function aTarjeta(d: Documento, ejecutivo: string, usuarioId: number): TarjetaSeguimiento {
  return {
    id: d.id,
    folio: d.folio,
    estado: d.estado,
    cliente: d.razonSocial,
    proyecto: d.proyecto,
    clienteFinal: d.clienteFinalId ? d.clienteFinalRazonSocial : "",
    ejecutivo,
    total: d.total,
    dias: diasSinSeguimiento(d, hoy()),
    creada: d.ultimoSeguimiento == null,
    propia: d.ejecutivoId === usuarioId,
  };
}

/**
 * Lo que muestra la ventana del recordatorio: lo pendiente del usuario y, solo si `verEquipo` (administrador), lo de todo
 * el equipo. Una sola lectura: para quien no ve al equipo solo se consultan sus documentos.
 */
export async function datosSeguimiento(usuarioId: number, verEquipo: boolean): Promise<DatosSeguimiento> {
  const lista = (await seguimientoPendiente(verEquipo ? undefined : usuarioId)).map((d) => aTarjeta(d, d.ejecutivo, usuarioId));
  return { mias: lista.filter((t) => t.propia), equipo: verEquipo ? lista : null };
}

/** El documento tal como está ahora (aunque ya no requiera seguimiento); null si no existe o fue eliminado. */
export async function tarjetaSeguimientoDe(id: number, usuarioId: number): Promise<TarjetaSeguimiento | null> {
  const d = await documentoPorId(id);
  return d ? aTarjeta(d, await ejecutivoDeDocumento(d), usuarioId) : null;
}
