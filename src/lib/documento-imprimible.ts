/**
 * "Documento para imprimir": lo que muestra la hoja (vista del listado, vista previa del editor y PDF),
 * independiente de si viene de un documento guardado o del formulario sin guardar. Módulo puro (sin
 * `server-only`): el editor lo arma en el navegador y el servidor lo arma para la vista y el PDF.
 *
 * La plantilla es la de `docHTML` de la demo. `textosDocumento` entrega cada texto ya formateado y con
 * las filas que se omiten ya omitidas: quien pinta (DocumentoHoja, PDF) no formatea ni decide nada.
 */
import type { Documento, Sucursal, TipoDocumento } from "@/server/data/types";
import { calcularLinea, calcularTotales, descuentos, IVA_PCT, precioBase } from "./calculo";
import { EMPRESA } from "./empresa";
import { formatCLP, formatFechaLarga, formatNum, formatPrecio } from "./format";
import { formatearRut, limpiarRut } from "./rut";

export interface LineaImprimible {
  codigo: string;
  descripcion: string;
  /** data URL (jpeg, png o webp) o null: se dibuja el ícono de caja. */
  imagen: string | null;
  cantidad: number;
  /** Precio base neto, antes del descuento. */
  precio: number;
  /** Porcentaje 0-100. */
  descuento: number;
  total: number;
}

export interface DocumentoImprimible {
  tipo: TipoDocumento;
  folio: number;
  /** "YYYY-MM-DD". */
  fecha: string;
  /** Nombre completo. */
  ejecutivo: string;
  /** `rut` ya formateado ("90.001.001-K") o ""; `direccion` = "dirección, comuna". */
  cliente: { razonSocial: string; rut: string; direccion: string };
  /** Solo constructoras. */
  clienteFinal: { razonSocial: string; rut: string } | null;
  /** La hoja de la demo solo muestra el nombre. */
  sucursal: { nombre: string; direccion: string; comuna: string } | null;
  proyecto: string;
  observaciones: string;
  lineas: LineaImprimible[];
  totales: { base: number; descuentos: number; neto: number; iva: number; total: number };
}

const rutDocumento = (rut: string) => (limpiarRut(rut).length < 2 ? "" : formatearRut(rut));
const sucursalDe = (s: Pick<Sucursal, "nombre" | "direccion" | "comuna"> | null | undefined) =>
  s ? { nombre: s.nombre, direccion: s.direccion, comuna: s.comuna } : null;

/** Desde un documento guardado. Neto, IVA y total son los guardados; no se recalculan. */
export function imprimibleDesdeDocumento(
  d: Documento,
  extra: {
    ejecutivo: string;
    sucursal: Pick<Sucursal, "nombre" | "direccion" | "comuna"> | null;
    /** productoId → imagen (ver `imagenesDeProductos`). */
    imagenes: Record<number, string | null>;
  },
): DocumentoImprimible {
  return {
    tipo: d.tipo,
    folio: d.folio,
    fecha: d.fecha,
    ejecutivo: extra.ejecutivo,
    cliente: { razonSocial: d.razonSocial, rut: rutDocumento(d.rut), direccion: d.direccion },
    clienteFinal: d.clienteFinalId ? { razonSocial: d.clienteFinalRazonSocial, rut: rutDocumento(d.clienteFinalRut) } : null,
    sucursal: sucursalDe(extra.sucursal),
    proyecto: d.proyecto,
    observaciones: d.observaciones,
    lineas: d.lineas.map((l) => ({
      codigo: l.codigo,
      descripcion: l.descripcion,
      imagen: (l.productoId ? extra.imagenes[l.productoId] : null) ?? null,
      cantidad: l.cantidad,
      precio: l.valorNeto,
      descuento: l.descuento,
      total: l.totalLinea,
    })),
    totales: { base: precioBase(d.lineas), descuentos: descuentos(d.lineas, d.neto), neto: d.neto, iva: d.iva, total: d.total },
  };
}

/** Lo que el editor tiene en pantalla, sin guardar. Los números ya convertidos (no el texto del campo). */
export interface BorradorImprimible {
  tipo: TipoDocumento;
  folio: number;
  fecha: string;
  ejecutivo: string;
  cliente: { razonSocial: string; rut: string; direccion: string; comuna?: string } | null;
  clienteFinal: { razonSocial: string; rut: string } | null;
  sucursal: { nombre: string; direccion?: string; comuna?: string } | null;
  proyecto: string;
  observaciones: string;
  /** En el orden en que se ven. */
  lineas: { productoId: number | null; codigo: string; descripcion: string; cantidad: number; valorNeto: number; descuento: number }[];
  /** productoId → imagen (ver `imagenesProductosAction`). Sin entrada: ícono de caja. */
  imagenes?: Record<number, string | null>;
}

/**
 * Desde el formulario sin guardar (vista previa). Como al guardar: las líneas sin producto ni
 * descripción se descartan, la descripción vacía cae al código y la dirección es "dirección, comuna"
 * del cliente (si no tiene y no hay cliente final, la de la sucursal).
 */
export function imprimibleDesdeBorrador(b: BorradorImprimible): DocumentoImprimible {
  const lineas = b.lineas.filter((l) => l.productoId || l.descripcion.trim());
  const t = calcularTotales(lineas);
  const direccion = [b.cliente?.direccion, b.cliente?.comuna].filter(Boolean).join(", ");
  return {
    tipo: b.tipo,
    folio: b.folio,
    fecha: b.fecha,
    ejecutivo: b.ejecutivo,
    cliente: {
      razonSocial: b.cliente?.razonSocial ?? "",
      rut: rutDocumento(b.cliente?.rut ?? ""),
      direccion: direccion || (b.clienteFinal ? "" : (b.sucursal?.direccion ?? "")),
    },
    clienteFinal: b.clienteFinal ? { razonSocial: b.clienteFinal.razonSocial, rut: rutDocumento(b.clienteFinal.rut) } : null,
    sucursal: b.sucursal ? { nombre: b.sucursal.nombre, direccion: b.sucursal.direccion ?? "", comuna: b.sucursal.comuna ?? "" } : null,
    proyecto: b.proyecto.trim() || "—",
    observaciones: b.observaciones.trim(),
    lineas: lineas.map((l) => ({
      codigo: l.codigo,
      descripcion: l.descripcion.trim() || l.codigo,
      imagen: (l.productoId ? b.imagenes?.[l.productoId] : null) ?? null,
      cantidad: l.cantidad,
      precio: l.valorNeto,
      descuento: l.descuento,
      total: calcularLinea(l).totalLinea,
    })),
    totales: { base: t.base, descuentos: t.descuentos, neto: t.neto, iva: t.iva, total: t.total },
  };
}

/** Fila "etiqueta: valor" de las fichas Cliente y Detalle. */
export interface FilaFicha {
  etiqueta: string;
  valor: string;
  /** El valor va en negrita (razón social, cliente final). */
  fuerte?: boolean;
  /** Texto normal que sigue al valor en negrita (" · RUT" del cliente final). */
  resto?: string;
}

/** Todos los textos de la hoja, en el orden de la plantilla. */
export function textosDocumento(d: DocumentoImprimible) {
  const fichaCliente: FilaFicha[] = [
    { etiqueta: "Señor(es)", valor: d.cliente.razonSocial, fuerte: true },
    { etiqueta: "R.U.T.", valor: d.cliente.rut },
    { etiqueta: "Dirección", valor: d.cliente.direccion },
  ];
  const fichaDetalle: FilaFicha[] = [
    { etiqueta: "Proyecto", valor: d.proyecto },
    ...(d.clienteFinal
      ? [{ etiqueta: "Cliente final", valor: d.clienteFinal.razonSocial, fuerte: true, resto: d.clienteFinal.rut ? ` · ${d.clienteFinal.rut}` : "" }]
      : []),
    { etiqueta: "Sucursal", valor: d.sucursal?.nombre ?? "" },
    { etiqueta: "Ejecutivo", valor: d.ejecutivo },
  ];
  const { base, neto, iva, total } = d.totales;
  return {
    titulo: d.tipo === "NV" ? "NOTA DE VENTA" : "COTIZACIÓN",
    folio: `N° ${d.folio}`,
    fecha: `${EMPRESA.ciudad}, ${formatFechaLarga(d.fecha)}`,
    /** Las filas sin dato se omiten. */
    cliente: fichaCliente.filter((f) => f.valor),
    detalle: fichaDetalle.filter((f) => f.valor),
    lineas: d.lineas.map((l, i) => ({
      numero: String(i + 1),
      imagen: l.imagen,
      /** Línea sin código: "—" como la demo (vista, vista previa y PDF comparten esta función). */
      codigo: l.codigo.trim() || "—",
      descripcion: l.descripcion,
      cantidad: formatNum(l.cantidad),
      precio: formatPrecio(l.precio),
      descuento: l.descuento ? `${formatNum(l.descuento)}%` : "—",
      total: formatCLP(l.total),
    })),
    /** "" → la caja muestra TEXTOS_DOCUMENTO.sinObservaciones en gris. */
    observaciones: d.observaciones,
    /** Filas sobre el Total. `rebaja`: la de descuentos (valor en verde). */
    totales: [
      ...(d.totales.descuentos > 0
        ? [
            { etiqueta: "Precio base", valor: formatCLP(base), rebaja: false },
            { etiqueta: "Descuentos", valor: `−${formatCLP(d.totales.descuentos)}`, rebaja: true },
          ]
        : []),
      { etiqueta: "Subtotal neto", valor: formatCLP(neto), rebaja: false },
      { etiqueta: `IVA (${IVA_PCT}%)`, valor: formatCLP(iva), rebaja: false },
    ],
    total: formatCLP(total),
  };
}

/** Nombre del archivo PDF, sin extensión: "Cotizacion-21322" (como la demo). */
export const nombreArchivoDocumento = (tipo: TipoDocumento, folio: number) => `${tipo === "NV" ? "Nota de venta" : "Cotizacion"}-${folio}`;
