/**
 * CONTRATOS de Comercial (Maestro de clientes, Sucursales, Lista de precios) compartidos entre el servidor
 * (queries y server actions) y la UI (componentes de cliente y páginas). Módulo PURO: sin `server-only`.
 * Es lo único que la UI necesita conocer del servidor: tipos de datos, forma de los resultados y helpers.
 *
 * Reglas de validación y textos exactos: `@/lib/validar-cliente`. Avatar (iniciales/paleta): `@/lib/cliente-avatar`.
 *
 * Convenciones:
 *  - Los RUT se GUARDAN con puntos y guion ("90.001.001-K", como hoy); `rutMostrar` los entrega siempre así.
 *  - `region` es el valor GUARDADO (heredado); para mostrarlo usar `nombreRegion` (nombre de la demo).
 *  - Sin ejecutivo = `ejecutivoId: null` y `ejecutivoNombre: ""` (la UI escribe "Sin ejecutivo").
 *  - Precio 0 = sin precio (la UI muestra "—").
 *  - Las fotos NUNCA viajan en las filas: `tieneFoto` + `urlFotoCliente(id, fotoVersion)` (Route Handler con cache).
 */
import type { TipoCliente } from "@/server/data/types";
import { textoCsv, type CeldaCsv } from "./exportar-csv";
import { REGIONES } from "./permisos";
import { formatearRut, limpiarRut, rutValidoPrototipo } from "./rut";

export type { TipoCliente };

/* ----------------------------------------------------------------- Resultado */
/**
 * Lo que devuelven TODAS las server actions de Comercial (nunca `redirect`).
 *  - `ok: true`: `datos` y, si corresponde, `aviso` = texto exacto del toast de la demo (ver `AVISOS`).
 *  - `ok: false`: `errores` por campo con los textos exactos (claves = nombres del input, ver `ORDEN_ERRORES_*`)
 *    y/o `mensaje` general (regla de negocio sin campo, "No tienes permiso…", "Datos no válidos.").
 */
export type ResultadoAccion<T> =
  | { ok: true; datos: T; aviso?: string }
  | { ok: false; errores: Record<string, string>; mensaje?: string };

/* ------------------------------------------------------------------ Clientes */
/** Fila liviana del maestro (SIN la foto). */
export interface FilaCliente {
  id: number;
  /** Como está guardado (con puntos y guion). */
  rut: string;
  razonSocial: string;
  contacto: string;
  telefono: string;
  email: string;
  direccion: string;
  comuna: string;
  /** Valor guardado; ver `nombreRegion`. */
  region: string;
  ejecutivoId: number | null;
  /** "" si no tiene ejecutivo. */
  ejecutivoNombre: string;
  listaPrecioId: number;
  /** Nombre de la lista ("" si la lista ya no existe). */
  listaNombre: string;
  activo: boolean;
  tipo: TipoCliente;
  /** Constructora: ids de los clientes para los que trabaja. Cliente normal: []. */
  clientesAsociados: number[];
  tieneFoto: boolean;
  /** Cambia cuando cambia la foto: va en `?v=` de la URL (ver `urlFotoCliente`). null si no hay foto. */
  fotoVersion: string | null;
}

/**
 * Cliente recién guardado/consultado. Incluye la forma de `ClienteOpc` de Nueva cotización
 * (`asociados`, `sucursales`) para poder elegirlo de inmediato sin esperar el re-render del servidor.
 */
export interface ClienteGuardado extends FilaCliente {
  /** Alias de `clientesAsociados` con el nombre que usa `ClienteOpc`. */
  asociados: number[];
  /** Solo sucursales activas, matriz primero (como las lista Nueva cotización). */
  sucursales: { id: number; nombre: string; direccion: string; casaMatriz: boolean }[];
}

/** Entrada de la acción de guardar cliente. Un solo objeto tipado (no FormData). */
export interface EntradaCliente {
  /** Sin valor / null = alta; con valor = edición. */
  id?: number | null;
  rut: string;
  razonSocial: string;
  contacto: string;
  telefono: string;
  email: string;
  direccion: string;
  comuna: string;
  /** Valor guardado de la región ("" = sin región). */
  region: string;
  ejecutivoId: number | null;
  listaPrecioId: number | null;
  tipo: TipoCliente;
  /** Constructora: clientes YA existentes para los que trabaja. */
  clientesAsociados: number[];
  /** Constructora: clientes NUEVOS (alta rápida) que se crean en el mismo guardado. Se ignoran si no es constructora. */
  pendientes: AsociadoPendiente[];
  /** undefined = conservar la actual; null o "" = quitar; data URL (jpeg/png/webp, ≤ 700 000 caracteres) = nueva. */
  foto?: string | null;
  /** Normalmente NO se envía (el prototipo no tiene campo Estado): al crear = true; al editar se conserva. */
  activo?: boolean;
}

/** Cliente nuevo de la "alta rápida" de constructora: se crea al guardar el formulario, no antes. */
export interface AsociadoPendiente {
  razonSocial: string;
  rut: string;
  listaPrecioId: number;
  /** Clave que la UI usa para sus chips; el servidor la ignora. */
  idTemporal?: string;
}

/** Resultado de guardar un cliente. `creados` = los asociados nuevos creados en el mismo guardado (en el orden enviado). */
export interface ResultadoGuardarCliente {
  modo: "creado" | "editado";
  cliente: ClienteGuardado;
  creados: ClienteGuardado[];
}

export interface OpcionLista { id: number; nombre: string; activo: boolean }
export interface OpcionEjecutivo { id: number; nombre: string }
export interface OpcionRegion { value: string; label: string }
/** Cliente que se puede asociar a una constructora: activo y no constructora (la UI quita el editado y los ya asociados). */
export interface OpcionAsociable { id: number; razonSocial: string; rut: string }

export interface CatalogosCliente {
  listas: OpcionLista[];
  /** Usuarios activos, con nombre completo ("Bruno Demo"). */
  ejecutivos: OpcionEjecutivo[];
  /** Las 16 regiones: value guardado + label de la demo. */
  regiones: OpcionRegion[];
  asociables: OpcionAsociable[];
}

/** Datos de la ficha que no están en la fila: constructoras relacionadas y sucursales. */
export interface FichaClienteVista {
  cliente: FilaCliente;
  /** Si es constructora: los clientes para los que trabaja. */
  trabajaPara: { id: number; razonSocial: string; rut: string }[];
  /** Si es cliente: las constructoras que le trabajan. */
  constructoras: { id: number; razonSocial: string; rut: string }[];
  sucursales: FilaSucursal[];
}

/* ---------------------------------------------------------------- Sucursales */
export interface FilaSucursal {
  id: number;
  clienteId: number;
  nombre: string;
  direccion: string;
  comuna: string;
  /** Valor guardado; ver `nombreRegion`. */
  region: string;
  encargado: string;
  telefonoEncargado: string;
  emailEncargado: string;
  casaMatriz: boolean;
  activo: boolean;
}
/** Sucursal tal como queda tras guardar (misma forma que la fila). */
export type SucursalGuardada = FilaSucursal;

/** Entrada de la acción de guardar sucursal. */
export interface EntradaSucursal {
  clienteId: number;
  /** Sin valor / null = alta; con valor = edición. */
  id?: number | null;
  nombre: string;
  direccion: string;
  comuna: string;
  region: string;
  encargado: string;
  telefonoEncargado: string;
  emailEncargado: string;
  /** Se respeta lo enviado (en la demo la UI parte marcada si es la primera). Marcar una la quita de las demás. */
  casaMatriz: boolean;
  /** Normalmente NO se envía: al crear = true; al editar se conserva. */
  activo?: boolean;
}

/** Franja superior de la pantalla de Sucursales. */
export interface ResumenCliente {
  id: number;
  rut: string;
  razonSocial: string;
  activo: boolean;
  tipo: TipoCliente;
  tieneFoto: boolean;
  fotoVersion: string | null;
  totalSucursales: number;
}

/* ------------------------------------------------------------------- Precios */
export interface FilaPrecio {
  id: number;
  productoId: number | null;
  codigo: string;
  /** "" = sin descripción (la UI muestra "—"). */
  descripcion: string;
  /** 0 = sin precio. */
  precioLista: number;
  precioVenta: number;
}

/** Producto activo para el combo "Agregar producto" (sin imagen ni stock). */
export interface ProductoLigero { id: number; codigo: string; descripcion: string }

export interface EntradaPrecio {
  listaId: number;
  productoId: number | null;
  /** Texto del campo o número. */
  precioLista: string | number | null;
  /** Vacío / null = igual al de lista. */
  precioVenta?: string | number | null;
}

export interface ResultadoGuardarPrecio {
  /** true = el producto ya estaba en la lista (se actualizó); false = se agregó. */
  actualizada: boolean;
  linea: FilaPrecio;
  /**
   * Cuántos clientes (activos e inactivos, como la demo) usan la lista, calculado en el servidor.
   * La nota "…que usan N clientes." del formulario se puede calcular ANTES de guardar con
   * `clientesQueUsanLista(filas, listaId)`; este número es el mismo, por si la UI no tiene las filas.
   */
  clientesQueUsanLista: number;
}

/** Cuántos clientes de las filas usan la lista (activos e inactivos: igual que la demo). */
export const clientesQueUsanLista = (filas: readonly { listaPrecioId: number }[], listaId: number) =>
  filas.filter((f) => f.listaPrecioId === listaId).length;

/* ----------------------------------------------------------------- Formatos */
/** "90.001.001-K" (puntos y guion) para mostrar; si no se puede formatear devuelve el texto tal cual. */
export const rutMostrar = (rut: string) => formatearRut(rut);

/** true = mostrar el "!" de "RUT por revisar" (no pasa la validación del prototipo). */
export const rutPorRevisar = (rut: string) => !rutValidoPrototipo(rut);

/** RUT sin puntos ni guion ("761234562"), para comparar. */
export const rutSolo = (rut: string) => limpiarRut(rut);

/** Nombre de la región a mostrar (el de la demo); un valor heredado fuera de la lista se muestra tal cual; "" -> "". */
export const nombreRegion = (valor: string) => REGIONES.find((r) => r.value === valor)?.label ?? valor;

/** "1 — Lista General": combos, ficha ("Lista de precios"), exportación y subtítulo de la lista de precios. */
export const listaEtiqueta = (id: number, nombre: string) => `${id} — ${nombre}`;
/** "1 · Lista General": columna "Lista de precios" de la tabla (el id va aparte como número) y el pill de la ficha ("Lista 1 · Lista General"). */
export const listaCorta = (id: number, nombre: string) => `${id} · ${nombre}`;

/** "AAAA-MM-DD" con la fecha LOCAL (la demo usaba UTC y adelantaba un día por la tarde). */
export function fechaLocalIso(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** URL de la foto de un cliente. `version` = `fotoVersion` de la fila (cambia al cambiar la foto: se cachea sin riesgo). */
export const urlFotoCliente = (id: number, version?: string | null) => `/api/clientes/${id}/foto${version ? `?v=${encodeURIComponent(version)}` : ""}`;

/** "Sin sucursales" / "1 sucursal" / "3 sucursales" (franja y pie de Sucursales). */
export const textoSucursales = (n: number) => (n === 0 ? "Sin sucursales" : `${n} ${n === 1 ? "sucursal" : "sucursales"}`);
/** Pie del maestro: "Sin clientes" / "Mostrando 1–10 de 11 clientes" (la demo no singulariza; guion largo; miles es-CL). */
export const textoConteoClientes = (desde: number, hasta: number, total: number) =>
  total ? `Mostrando ${desde}–${hasta} de ${total.toLocaleString("es-CL")} clientes` : "Sin clientes";
/** Aviso de exportar: "Se exportaron 1 cliente" / "Se exportaron 11 clientes". */
export const avisoExportados = (n: number) => `Se exportaron ${n} ${n === 1 ? "cliente" : "clientes"}`;

/* ------------------------------------------------------------------ Búsqueda */
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/**
 * Filtro del buscador del maestro (la UI lo aplica sobre las filas en el navegador).
 * Sin acentos ni mayúsculas, sobre razón social, comuna, contacto, email y dirección (cada campo por separado) y,
 * si la consulta se parece a un RUT (quitando puntos, guiones y espacios quedan SOLO dígitos y K), también sobre
 * el RUT sin puntos ni guion. Corrige la demo: "Local 2" ya no coincide con todo RUT que tenga un 2.
 */
export function coincideCliente(
  fila: Pick<FilaCliente, "rut" | "razonSocial" | "comuna" | "contacto" | "email" | "direccion">,
  q: string,
): boolean {
  const consulta = norm(q).trim();
  if (!consulta) return true;
  const comoRut = q.replace(/[.\-\s]/g, "").toUpperCase();
  if (comoRut !== "" && /^[0-9K]+$/.test(comoRut) && limpiarRut(fila.rut).includes(comoRut)) return true;
  return [fila.razonSocial, fila.comuna, fila.contacto, fila.email, fila.direccion].some((c) => norm(c ?? "").includes(consulta));
}

/* ------------------------------------------------------------------ Exportar */
/** Columnas del CSV de clientes, en el orden de la demo. */
export const COLUMNAS_CSV_CLIENTES = [
  "RUT", "Razón social", "Contacto", "Teléfonos", "Email", "Dirección", "Comuna", "Región", "Ejecutivo DMC", "Lista de precios", "Activo",
] as const;

/** Filas del CSV, en el orden y cantidad recibidos (la UI pasa la vista filtrada y ordenada). */
export function filasCsvClientes(filas: readonly FilaCliente[]): CeldaCsv[][] {
  return filas.map((c) => [
    rutMostrar(c.rut), c.razonSocial, c.contacto, c.telefono, c.email, c.direccion, c.comuna, nombreRegion(c.region),
    c.ejecutivoNombre, listaEtiqueta(c.listaPrecioId, c.listaNombre), c.activo ? "Sí" : "No",
  ]);
}

/** Texto completo del CSV: BOM, separador `;`, saltos `\r\n`, comillas y neutralización de fórmulas (como la demo). */
export const csvClientes = (filas: readonly FilaCliente[]) => textoCsv(COLUMNAS_CSV_CLIENTES, filasCsvClientes(filas));

/** "clientes-dmc-AAAA-MM-DD.csv" con la fecha LOCAL. */
export const nombreArchivoClientes = (fecha: Date = new Date()) => `clientes-dmc-${fechaLocalIso(fecha)}.csv`;
