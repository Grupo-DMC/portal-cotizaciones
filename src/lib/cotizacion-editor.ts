/**
 * Lógica pura del editor de cotizaciones (Nueva / Editar / Duplicar): líneas, pistas, avisos y validaciones.
 * Sin React ni servidor: la usa `CotizacionEditor` en el navegador.
 *
 * Las líneas viven en un reductor (`reducirLineas`) con ids estables que salen de un contador DENTRO del estado
 * (no de módulo): el servidor y el navegador generan los mismos ids en el primer render, sin desajuste de hidratación.
 * Las acciones se dirigen por id, nunca por posición, así que reordenar líneas no cambia nada de lo que sigue
 * (la Mejora 1 solo agrega acciones "mover" a este reductor).
 */
import { repreciar } from "@/lib/precios";
import { formatNum } from "@/lib/format";
import type { OrigenPrecio } from "@/server/data/types";

export interface Linea {
  /** Estable mientras la línea exista. Es la clave de React y la del mapa de referencias. */
  id: number;
  productoId: number | null;
  codigo: string;
  descripcion: string;
  /** Texto del campo (coma decimal). */
  cantidad: string;
  valorNeto: string;
  descuento: string;
  origenPrecio: OrigenPrecio;
  /** Cargada desde un documento (editar o duplicar): sin precio en la lista nueva conserva el suyo. */
  deDocumento: boolean;
}

export interface LineaInicial {
  productoId: number | null;
  codigo: string;
  descripcion: string;
  cantidad: number;
  valorNeto: number;
  descuento: number;
  origenPrecio: OrigenPrecio;
}

export type CampoLinea = "descripcion" | "cantidad" | "valorNeto" | "descuento";

export interface EstadoLineas {
  lineas: Linea[];
  /** Próximo id libre. */
  siguiente: number;
}

export type AccionLineas =
  | { tipo: "agregar"; /** Dónde: al final (por defecto) o al inicio (el botón de arriba del paso 2). */ al?: "inicio" | "final" }
  | { tipo: "mover"; id: number; /** Posición final (0 = primera). */ a: number }
  | { tipo: "quitar"; id: number }
  | { tipo: "campo"; id: number; campo: CampoLinea; valor: string }
  | { tipo: "producto"; id: number; producto: { id: number; codigo: string; descripcion: string } | null; precio: number | null }
  | { tipo: "cliente"; lista: Record<number, number> }
  | { tipo: "asegurarUna" };

/* ----------------------------------------------------------------------------- Números */
export const aNum = (s: string) => {
  const n = Number(s.replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};
/** Número → texto editable con coma decimal (1.5 → "1,5"). */
export const aTexto = (n: number) => String(n).replace(".", ",");
/** Deja solo dígitos y un separador decimal (coma o punto) con hasta 2 decimales: cantidad y precio base. */
const decimal2 = (v: string) => {
  const limpio = v.replace(/[^\d.,]/g, "");
  const i = limpio.search(/[.,]/);
  if (i < 0) return limpio;
  return limpio.slice(0, i + 1) + limpio.slice(i + 1).replace(/[.,]/g, "").slice(0, 2);
};
/** Descuento: dígitos y un separador decimal; más de 100 se corrige a 100 (como la demo). */
const descuento100 = (v: string) => {
  const limpio = v.replace(/[^\d.,]/g, "");
  return aNum(limpio) > 100 ? "100" : limpio;
};

/* ------------------------------------------------------------------------------ Líneas */
/** Una línea cuenta (totales, aviso, guardado) si tiene producto o, al editar, es una línea libre con descripción. */
export const lineaValida = (l: Linea) => l.productoId != null || (l.deDocumento && l.descripcion.trim() !== "");

const lineaVacia = (id: number): Linea => ({
  id, productoId: null, codigo: "", descripcion: "", cantidad: "1", valorNeto: "0", descuento: "0", origenPrecio: "sin-precio", deDocumento: false,
});

/** Estado inicial: las líneas del documento o una vacía. Los ids salen de 1, igual en servidor y navegador. */
export function iniciarLineas(inicial?: readonly LineaInicial[]): EstadoLineas {
  if (!inicial?.length) return { lineas: [lineaVacia(1)], siguiente: 2 };
  return {
    lineas: inicial.map((l, i) => ({
      id: i + 1, productoId: l.productoId, codigo: l.codigo, descripcion: l.descripcion, cantidad: aTexto(l.cantidad),
      valorNeto: aTexto(l.valorNeto), descuento: aTexto(l.descuento), origenPrecio: l.origenPrecio, deDocumento: true,
    })),
    siguiente: inicial.length + 1,
  };
}

/**
 * Mueve la línea `id` a la posición `destino` (0 = primera), que es la que tendrá al terminar. Devuelve el MISMO arreglo si no hay
 * nada que mover (id inexistente o ya está ahí). La línea se mueve completa: es el mismo objeto, con su origen de precio y todo.
 */
export function moverLinea<T extends { id: number }>(ls: T[], id: number, destino: number): T[] {
  const desde = ls.findIndex((l) => l.id === id);
  const hasta = Math.max(0, Math.min(destino, ls.length - 1));
  if (desde < 0 || desde === hasta) return ls;
  const copia = ls.slice();
  const [l] = copia.splice(desde, 1);
  copia.splice(hasta, 0, l);
  return copia;
}

/** La línea nueva queda primera; las demás conservan su orden. */
export const insertarAlInicio = <T,>(ls: readonly T[], nueva: T): T[] => [nueva, ...ls];

export function reducirLineas(e: EstadoLineas, a: AccionLineas): EstadoLineas {
  switch (a.tipo) {
    case "agregar":
      return { lineas: a.al === "inicio" ? insertarAlInicio(e.lineas, lineaVacia(e.siguiente)) : [...e.lineas, lineaVacia(e.siguiente)], siguiente: e.siguiente + 1 };
    case "mover": {
      const lineas = moverLinea(e.lineas, a.id, a.a);
      return lineas === e.lineas ? e : { ...e, lineas };
    }
    case "asegurarUna":
      return e.lineas.length ? e : { lineas: [lineaVacia(e.siguiente)], siguiente: e.siguiente + 1 };
    case "quitar":
      return e.lineas.some((l) => l.id === a.id) ? { ...e, lineas: e.lineas.filter((l) => l.id !== a.id) } : e;
    case "campo":
      return {
        ...e,
        lineas: e.lineas.map((l) => {
          if (l.id !== a.id) return l;
          const valor = a.campo === "descripcion" ? a.valor : a.campo === "descuento" ? descuento100(a.valor) : decimal2(a.valor);
          // Escribir el precio de un producto lo deja como "precio editado": ya no se recalcula al cambiar de cliente.
          return { ...l, [a.campo]: valor, ...(a.campo === "valorNeto" && lineaValida(l) ? { origenPrecio: "editado" as const } : {}) };
        }),
      };
    case "producto":
      return {
        ...e,
        lineas: e.lineas.map((l) => {
          if (l.id !== a.id) return l;
          if (!a.producto) return { ...l, productoId: null, codigo: "", descripcion: "", valorNeto: "0", origenPrecio: "sin-precio", deDocumento: false };
          return {
            ...l,
            productoId: a.producto.id, codigo: a.producto.codigo, descripcion: a.producto.descripcion,
            cantidad: aNum(l.cantidad) > 0 ? l.cantidad : "1",
            valorNeto: aTexto(a.precio ?? 0), origenPrecio: a.precio != null ? "lista" : "sin-precio", deDocumento: false,
          };
        }),
      };
    case "cliente":
      // Se reprecia según la lista del cliente nuevo; el precio editado no se toca.
      return {
        ...e,
        lineas: e.lineas.map((l) => {
          if (!l.productoId) return l;
          const r = repreciar({ valorNeto: aNum(l.valorNeto), origenPrecio: l.origenPrecio, deDocumento: l.deDocumento }, a.lista[l.productoId] ?? null);
          return { ...l, valorNeto: aTexto(r.valorNeto), origenPrecio: r.origenPrecio };
        }),
      };
  }
}

/**
 * El servidor numera las líneas que recibe, que son solo las válidas ("… (línea K)" = la K-ésima válida). En pantalla la línea tiene
 * otro número si hay vacías antes o si se movieron: se traduce a la posición visible y se devuelve la línea para llevar el foco.
 */
export function ubicarErrorDeLinea(error: string, lineas: readonly Linea[]): { linea: Linea | null; texto: string } {
  const m = /\(línea (\d+)\)/.exec(error);
  const linea = m ? lineas.filter(lineaValida)[Number(m[1]) - 1] ?? null : null;
  const i = linea ? lineas.indexOf(linea) : -1;
  return { linea, texto: i >= 0 ? error.replace(/\(línea \d+\)/, `(línea ${i + 1})`) : error };
}

/* ----------------------------------------------------------------- Pistas y avisos */
const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/**
 * Pista bajo el producto (texto de la demo): stock y origen del precio. `stock` null = sin dato de stock (no se
 * muestra nada de stock; la demo tampoco lo hace). En ámbar si hay algo que revisar.
 */
export function pistaLinea(l: Linea, stock: number | null): { texto: string; aviso: boolean } {
  const cant = aNum(l.cantidad);
  const precio = aNum(l.valorNeto);
  const valida = lineaValida(l);
  const partes: string[] = [];
  let aviso = false;
  if (stock != null && l.productoId != null) {
    if (stock === 0 || (cant > 0 && cant > stock)) {
      partes.push(stock ? `Solo hay ${formatNum(stock)} en stock` : "Sin stock en bodega");
      aviso = true;
    } else partes.push(`Stock ${formatNum(stock)}`);
  }
  if (valida && !(cant > 0)) {
    partes.unshift("sin cantidad");
    aviso = true;
  }
  if (valida && !(precio > 0) && l.origenPrecio !== "sin-precio") {
    partes.push("sin precio");
    aviso = true;
  }
  if (valida) {
    if (l.origenPrecio === "lista" && precio > 0) partes.push("precio de lista");
    else if (l.origenPrecio === "sin-precio") {
      partes.push("sin precio en la lista");
      aviso = true;
    } else if (l.origenPrecio === "editado") partes.push("precio editado");
  }
  return { texto: mayuscula(partes.join(" · ")), aviso };
}

/** Motivos que no bloquean pero se avisan en "Revisa antes de guardar" (en minúscula, como la demo). */
export function avisosLinea(l: Linea, stock: number | null): string[] {
  if (!lineaValida(l)) return [];
  const cant = aNum(l.cantidad);
  const w: string[] = [];
  if (!(cant > 0)) w.push("sin cantidad");
  if (!(aNum(l.valorNeto) > 0)) w.push("sin precio");
  if (stock != null && l.productoId != null && cant > 0 && cant > stock) {
    w.push(stock ? `pides ${formatNum(cant)} y hay ${formatNum(stock)} en stock` : "no hay stock de este producto");
  }
  return w;
}

export interface AvisoLinea {
  id: number;
  motivos: string[];
}

/** Líneas con algo que avisar, en el orden en que se ven. El número ("Línea N") se resuelve al pintar, con el orden de ese momento. */
export function avisosDeLineas(lineas: readonly Linea[], stockDe: (productoId: number) => number | null): AvisoLinea[] {
  return lineas.flatMap((l) => {
    const motivos = avisosLinea(l, l.productoId != null ? stockDe(l.productoId) : null);
    return motivos.length ? [{ id: l.id, motivos }] : [];
  });
}

/** El aviso es por stock: "Bodega no podrá despachar lo que falta hasta que llegue stock." */
export const esAvisoDeStock = (motivo: string) => /stock/.test(motivo);

/** Campo al que lleva "Revisar": la cantidad si falta o hay problema de stock; si no, el precio. */
export const campoARevisar = (l: Linea, motivos: readonly string[]): "cantidad" | "precio" =>
  !(aNum(l.cantidad) > 0) || motivos.some(esAvisoDeStock) ? "cantidad" : "precio";

/* ------------------------------------------------------------------ Bloqueantes */
export interface ErroresEditor {
  cliente?: string;
  final?: string;
  proyecto?: string;
  lineas?: string;
}

export const ERRORES = {
  cliente: "Elige el cliente del documento.",
  final: "Elige para qué cliente es esta cotización.",
  proyecto: "Escribe el nombre del proyecto.",
  lineas: "Agrega al menos un producto.",
} as const;

/** Todo lo que bloquea el guardado, evaluado a la vez (como la demo). Sin cliente no se evalúan las líneas. */
export function erroresBloqueantes(d: { hayCliente: boolean; necesitaFinal: boolean; hayFinal: boolean; proyecto: string; lineasValidas: number }): ErroresEditor {
  const e: ErroresEditor = {};
  if (!d.hayCliente) e.cliente = ERRORES.cliente;
  if (d.necesitaFinal && !d.hayFinal) e.final = ERRORES.final;
  if (!d.proyecto.trim()) e.proyecto = ERRORES.proyecto;
  if (d.hayCliente && d.lineasValidas === 0) e.lineas = ERRORES.lineas;
  return e;
}

/** Primer control con error, en el orden de la demo: cliente, cliente final, proyecto, "Agregar línea". */
export function primerError(e: ErroresEditor): "cliente" | "final" | "proyecto" | "lineas" | null {
  return e.cliente ? "cliente" : e.final ? "final" : e.proyecto ? "proyecto" : e.lineas ? "lineas" : null;
}
