/**
 * Reglas y textos EXACTOS de la demo para Clientes, Sucursales y Lista de precios.
 *
 * Módulo PURO (sin `server-only`, sin imports de servidor): lo usa el navegador (valida al enviar y
 * pone el foco en el primer error) y el servidor (vuelve a validar con este mismo módulo: nunca se
 * confía solo en el cliente). Todas las funciones devuelven un mapa `campo -> mensaje`; vacío = válido.
 *
 * Los datos que dependen del almacén (RUT repetido, lista/ejecutivo existentes, asociados válidos) se
 * pasan como contexto (`otrosRuts`, ...): el servidor los saca del repositorio; el navegador, de las filas
 * que ya tiene.
 */
import { REGIONES } from "./permisos";
import { mismoRut, rutValidoPrototipo } from "./rut";

/* ------------------------------------------------------------------ Reglas */
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const TELEFONO_RE = /^[0-9+()\s-]{6,20}$/;

/** Largos máximos (los `maxlength` del prototipo; el RUT admite hasta 16 por los guardados con puntos). */
export const LARGOS = {
  rut: 16, razonSocial: 120, contacto: 80, telefono: 30, email: 120, direccion: 160, comuna: 60,
  nombreSucursal: 100, encargado: 80,
} as const;

/** Precio máximo aceptado (decimal de la BD). */
export const PRECIO_MAXIMO = 2_000_000_000;

/* ---------------------------------------------------------------- Mensajes */
export const MSG = {
  rutVacio: "Ingresa el RUT del cliente.",
  rutInvalido: "RUT no válido. Revisa el número y el dígito verificador.",
  rutRepetido: "Ya existe un cliente con este RUT.",
  /** Alta rápida de cliente asociado (otro texto que en el formulario). */
  rutRepetidoRapido: "Ya existe un cliente con ese RUT: búscalo arriba.",
  razonSocial: "Ingresa la razón social.",
  telefono: "Teléfono no válido. Usa solo números, espacios, + y -.",
  email: "Email no válido. Ejemplo: nombre@empresa.cl",
  lista: "Selecciona una lista de precios.",
  asociados: "Asocia al menos un cliente para el que trabaja.",
  nombreSucursal: "Ingresa el nombre de la sucursal.",
  region: "Selecciona una región válida.",
  ejecutivo: "El ejecutivo no es válido.",
  asociadoInvalido: "Un cliente asociado no es válido.",
  producto: "Elige un producto.",
  precioLista: "Ingresa el precio de lista.",
  precioListaInvalido: "El precio de lista no es válido.",
  precioVenta: "El precio de venta no es válido.",
  /** "Máximo 120 caracteres." */
  maximo: (n: number) => `Máximo ${n} caracteres.`,
} as const;

/** Textos de los avisos (toast) de la demo, para que la UI no los repita a mano. */
export const AVISOS = {
  clienteCreado: "Cliente creado",
  clienteActualizado: "Cliente actualizado",
  clienteDesactivado: "Cliente desactivado",
  clienteReactivado: "Cliente reactivado",
  sucursalCreada: "Sucursal creada",
  sucursalActualizada: "Sucursal actualizada",
  productoAgregado: "Producto agregado a la lista",
  precioActualizado: "Precio actualizado",
} as const;

export type ErroresCampos = Record<string, string>;

/** Orden en que el formulario enfoca el primer campo con error. `clientesAsociados` = el panel de constructora. */
export const ORDEN_ERRORES_CLIENTE = ["rut", "razonSocial", "telefono", "email", "listaPrecioId", "clientesAsociados"] as const;
export const ORDEN_ERRORES_SUCURSAL = ["nombre", "telefonoEncargado", "emailEncargado"] as const;
export const ORDEN_ERRORES_PRECIO = ["productoId", "precioLista", "precioVenta"] as const;

/** Primer campo con error según el orden dado; si ninguno del orden tiene error, el primero que haya. */
export function primerCampoConError(errores: ErroresCampos, orden: readonly string[]): string | null {
  return orden.find((c) => errores[c]) ?? Object.keys(errores)[0] ?? null;
}

/** Clave de error de un asociado pendiente: `pendientes.<índice>.rut` / `.razonSocial` / `.listaPrecioId`. */
export const claveErrorPendiente = (indice: number, campo: "razonSocial" | "rut" | "listaPrecioId") => `pendientes.${indice}.${campo}`;

/* ------------------------------------------------------------------ Cliente */
export interface AsociadoPendienteDatos {
  razonSocial: string;
  rut: string;
  listaPrecioId: number | string | null;
}

export interface DatosCliente {
  rut: string;
  razonSocial: string;
  contacto?: string;
  telefono?: string;
  email?: string;
  direccion?: string;
  comuna?: string;
  region?: string;
  listaPrecioId: number | string | null | undefined;
  tipo?: "cliente" | "constructora";
  /** Asociados ya existentes (ids). */
  clientesAsociados?: readonly number[];
  /** Asociados nuevos aún sin crear (alta rápida). Solo cuentan si es constructora. */
  pendientes?: readonly AsociadoPendienteDatos[];
}

export interface ContextoCliente {
  /** RUT de todos los demás clientes (activos e inactivos), para detectar repetidos. */
  otrosRuts: readonly string[];
  /** RUT guardado del cliente que se edita: si no cambia, no se re-valida (un RUT heredado inválido no bloquea la edición). */
  rutActual?: string | null;
  /** Región guardada del cliente que se edita: un valor heredado fuera de la lista no bloquea la edición. */
  regionActual?: string | null;
}

const valorRegion = REGIONES.map((r) => r.value) as readonly string[];
export const regionValida = (v: string, regionActual?: string | null) =>
  v === "" || valorRegion.includes(v) || (regionActual != null && v === regionActual);

/** Id de lista válido (entero positivo); acepta el texto de un combo. */
export function idLista(v: number | string | null | undefined): number | null {
  const n = typeof v === "string" ? (v.trim() === "" ? NaN : Number(v)) : v;
  return typeof n === "number" && Number.isInteger(n) && n > 0 ? n : null;
}

/** Quita los espacios de los extremos de todos los textos (lo que hace el prototipo antes de validar). */
export function limpiarDatosCliente<T extends Partial<DatosCliente>>(d: T): T {
  const r = { ...d } as Record<string, unknown>;
  for (const k of ["rut", "razonSocial", "contacto", "telefono", "email", "direccion", "comuna", "region"]) {
    if (typeof r[k] === "string") r[k] = (r[k] as string).trim();
  }
  return r as T;
}

function largoExcedido(e: ErroresCampos, campo: string, valor: string | undefined, max: number) {
  if (valor && valor.length > max && !e[campo]) e[campo] = MSG.maximo(max);
}

/** Valida el RUT de un cliente nuevo/editado y su unicidad frente a `otros`. Devuelve el mensaje o null. */
export function errorRut(rut: string, otros: readonly string[], rutActual?: string | null): string | null {
  const r = rut.trim();
  if (rutActual != null && r !== "" && mismoRut(rutActual, r)) return null; // sin cambios: no se re-valida
  if (!r) return MSG.rutVacio;
  if (r.length > LARGOS.rut || !rutValidoPrototipo(r)) return MSG.rutInvalido;
  if (otros.some((o) => mismoRut(o, r))) return MSG.rutRepetido;
  return null;
}

/**
 * Valida el formulario de cliente completo con los textos de la demo.
 * Claves: rut, razonSocial, contacto, telefono, email, direccion, comuna, region, listaPrecioId, clientesAsociados
 * y `pendientes.<i>.<campo>` (ver `claveErrorPendiente`).
 */
export function validarDatosCliente(entrada: DatosCliente, ctx: ContextoCliente): ErroresCampos {
  const d = limpiarDatosCliente(entrada);
  const e: ErroresCampos = {};

  const pendientes = d.tipo === "constructora" ? (d.pendientes ?? []).map(limpiarDatosCliente) : [];
  // El RUT del cliente no puede repetir el de un asociado nuevo (el de la demo lo detectaba porque el pendiente ya existía).
  const rutsPendientes = pendientes.map((p) => p.rut);
  const mensajeRut = errorRut(d.rut, [...ctx.otrosRuts, ...rutsPendientes], ctx.rutActual);
  if (mensajeRut) e.rut = mensajeRut;

  if (!d.razonSocial) e.razonSocial = MSG.razonSocial;
  largoExcedido(e, "razonSocial", d.razonSocial, LARGOS.razonSocial);
  largoExcedido(e, "contacto", d.contacto, LARGOS.contacto);
  if (d.telefono && !TELEFONO_RE.test(d.telefono)) e.telefono = MSG.telefono;
  largoExcedido(e, "telefono", d.telefono, LARGOS.telefono);
  if (d.email && !EMAIL_RE.test(d.email)) e.email = MSG.email;
  largoExcedido(e, "email", d.email, LARGOS.email);
  largoExcedido(e, "direccion", d.direccion, LARGOS.direccion);
  largoExcedido(e, "comuna", d.comuna, LARGOS.comuna);
  if (d.region != null && !regionValida(d.region, ctx.regionActual)) e.region = MSG.region;
  if (idLista(d.listaPrecioId) === null) e.listaPrecioId = MSG.lista;

  if (d.tipo === "constructora" && new Set(d.clientesAsociados ?? []).size + pendientes.length === 0) e.clientesAsociados = MSG.asociados;

  // Asociados nuevos: se validan contra los clientes existentes y contra los pendientes anteriores.
  const vistos: string[] = [];
  pendientes.forEach((p, i) => {
    const err = validarPendiente(p, { rutsExistentes: [...ctx.otrosRuts, ...(ctx.rutActual ? [ctx.rutActual] : []), ...vistos] });
    if (err.razonSocial) e[claveErrorPendiente(i, "razonSocial")] = err.razonSocial;
    if (err.rut) e[claveErrorPendiente(i, "rut")] = err.rut;
    if (err.listaPrecioId) e[claveErrorPendiente(i, "listaPrecioId")] = err.listaPrecioId;
    vistos.push(p.rut);
  });
  return e;
}

/**
 * Alta rápida de un cliente asociado (razón social, RUT, lista). `rutsExistentes` = RUT de todos los clientes
 * y de los asociados nuevos ya agregados. Textos del panel "¿No está en el maestro? Agrégalo aquí".
 */
export function validarPendiente(
  entrada: AsociadoPendienteDatos,
  ctx: { rutsExistentes: readonly string[] },
): { razonSocial?: string; rut?: string; listaPrecioId?: string } {
  const p = limpiarDatosCliente(entrada);
  const e: { razonSocial?: string; rut?: string; listaPrecioId?: string } = {};
  if (!p.razonSocial) e.razonSocial = MSG.razonSocial;
  else if (p.razonSocial.length > LARGOS.razonSocial) e.razonSocial = MSG.maximo(LARGOS.razonSocial);
  if (p.rut.length > LARGOS.rut || !rutValidoPrototipo(p.rut)) e.rut = MSG.rutInvalido;
  else if (ctx.rutsExistentes.some((o) => mismoRut(o, p.rut))) e.rut = MSG.rutRepetidoRapido;
  if (idLista(p.listaPrecioId) === null) e.listaPrecioId = MSG.lista;
  return e;
}

/* ----------------------------------------------------------------- Sucursal */
export interface DatosSucursal {
  nombre: string;
  direccion?: string;
  comuna?: string;
  region?: string;
  encargado?: string;
  telefonoEncargado?: string;
  emailEncargado?: string;
}

/** Valida el formulario de sucursal. Claves: nombre, direccion, comuna, region, encargado, telefonoEncargado, emailEncargado. */
export function validarSucursal(entrada: DatosSucursal, ctx: { regionActual?: string | null } = {}): ErroresCampos {
  const d = Object.fromEntries(Object.entries(entrada).map(([k, v]) => [k, typeof v === "string" ? v.trim() : v])) as unknown as DatosSucursal;
  const e: ErroresCampos = {};
  if (!d.nombre) e.nombre = MSG.nombreSucursal;
  largoExcedido(e, "nombre", d.nombre, LARGOS.nombreSucursal);
  largoExcedido(e, "direccion", d.direccion, LARGOS.direccion);
  largoExcedido(e, "comuna", d.comuna, LARGOS.comuna);
  if (d.region != null && !regionValida(d.region, ctx.regionActual)) e.region = MSG.region;
  largoExcedido(e, "encargado", d.encargado, LARGOS.encargado);
  if (d.telefonoEncargado && !TELEFONO_RE.test(d.telefonoEncargado)) e.telefonoEncargado = MSG.telefono;
  largoExcedido(e, "telefonoEncargado", d.telefonoEncargado, LARGOS.telefono);
  if (d.emailEncargado && !EMAIL_RE.test(d.emailEncargado)) e.emailEncargado = MSG.email;
  largoExcedido(e, "emailEncargado", d.emailEncargado, LARGOS.email);
  return e;
}

/* ------------------------------------------------------------------- Precio */
export interface DatosPrecio {
  productoId: number | null | undefined;
  /** Texto del campo o número. Vacío / no numérico / negativo = "Ingresa el precio de lista.". */
  precioLista: string | number | null | undefined;
  /** Vacío = igual al de lista. */
  precioVenta?: string | number | null;
}

const numeroDe = (v: string | number | null | undefined): number | null => {
  if (v == null) return null;
  const t = typeof v === "string" ? v.trim() : v;
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
};
const dosDecimales = (n: number) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6;

/**
 * Valida el formulario "Agregar producto" de la lista de precios (textos de la demo). Devuelve los errores y,
 * si no hay ninguno, los números ya resueltos (`precioVenta` = el de lista cuando se deja vacío).
 */
export function validarPrecio(d: DatosPrecio): { errores: ErroresCampos; datos?: { productoId: number; precioLista: number; precioVenta: number } } {
  const e: ErroresCampos = {};
  if (!(typeof d.productoId === "number" && Number.isInteger(d.productoId) && d.productoId > 0)) e.productoId = MSG.producto;
  const lista = numeroDe(d.precioLista);
  if (lista == null || Number.isNaN(lista) || lista < 0) e.precioLista = MSG.precioLista;
  else if (lista > PRECIO_MAXIMO || !dosDecimales(lista)) e.precioLista = MSG.precioListaInvalido;
  const venta = numeroDe(d.precioVenta);
  if (venta != null && (Number.isNaN(venta) || venta < 0 || venta > PRECIO_MAXIMO || !dosDecimales(venta))) e.precioVenta = MSG.precioVenta;
  if (Object.keys(e).length) return { errores: e };
  return { errores: e, datos: { productoId: d.productoId as number, precioLista: lista as number, precioVenta: venta ?? (lista as number) } };
}
