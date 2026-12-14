/**
 * Lógica PURA del formulario Nuevo/Editar cliente (`ClienteDialogo`): estado inicial, validación en el navegador con
 * las reglas compartidas (`validar-cliente`), armado de `EntradaCliente`, clientes asociables y a qué control va el foco
 * por cada clave de error. Sin React ni DOM: se prueba con Node (ver `docs/rediseno/herramientas/pruebas-formulario-cliente.mjs`).
 */
import { rutConPuntos } from "./cliente-avatar";
import type {
  AsociadoPendiente, EntradaCliente, FilaCliente, OpcionAsociable, OpcionLista, TipoCliente,
} from "./clientes";
import { REGIONES } from "./permisos";
import {
  claveErrorPendiente, ORDEN_ERRORES_CLIENTE, primerCampoConError, validarDatosCliente, type ErroresCampos,
} from "./validar-cliente";

/* ----------------------------------------------------------------- Estado */
/** Campos de texto del formulario. `ejecutivo` y `lista` son el id como texto ("" = sin ejecutivo / sin lista elegida). */
export interface CamposFormulario {
  rut: string;
  razonSocial: string;
  contacto: string;
  telefono: string;
  email: string;
  direccion: string;
  comuna: string;
  /** Valor guardado de la región ("" = sin región). */
  region: string;
  ejecutivo: string;
  lista: string;
}

/**
 * Asociado de una constructora (un chip). `existente`: ya está en el maestro. `nuevo`: alta rápida, aún sin crear
 * (se crea al guardar). Una sola lista ordenada: los chips salen en el orden en que se asociaron, como la demo.
 */
export type ItemAsociado =
  | { tipo: "existente"; id: number; nombre: string }
  | { tipo: "nuevo"; clave: string; razonSocial: string; rut: string; listaPrecioId: number };

export const claveItem = (i: ItemAsociado) => (i.tipo === "existente" ? `e${i.id}` : i.clave);

/** Valores del formulario al abrir (la demo: RUT con puntos; "" en todo si es nuevo). */
export function camposIniciales(c: FilaCliente | null): CamposFormulario {
  return {
    rut: c ? rutConPuntos(c.rut) : "",
    razonSocial: c?.razonSocial ?? "",
    contacto: c?.contacto ?? "",
    telefono: c?.telefono ?? "",
    email: c?.email ?? "",
    direccion: c?.direccion ?? "",
    comuna: c?.comuna ?? "",
    region: c?.region ?? "",
    ejecutivo: c?.ejecutivoId ? String(c.ejecutivoId) : "",
    lista: c ? String(c.listaPrecioId) : "",
  };
}

/** Nombre de un cliente por id, mirando primero el maestro y luego los asociables del catálogo. */
export function nombreCliente(id: number, filas: readonly FilaCliente[], asociables: readonly OpcionAsociable[]): string {
  return filas.find((f) => f.id === id)?.razonSocial ?? asociables.find((a) => a.id === id)?.razonSocial ?? `Cliente ${id}`;
}

/** Chips iniciales de una constructora que se edita (en el orden guardado). */
export function itemsIniciales(c: FilaCliente | null, filas: readonly FilaCliente[], asociables: readonly OpcionAsociable[]): ItemAsociado[] {
  if (!c || c.tipo !== "constructora") return [];
  return c.clientesAsociados.map((id) => ({ tipo: "existente", id, nombre: nombreCliente(id, filas, asociables) }));
}

/** Los asociados separados como los pide `EntradaCliente`: ids existentes y asociados nuevos (en el orden de los chips). */
export function separarItems(items: readonly ItemAsociado[]): { existentes: number[]; pendientes: AsociadoPendiente[] } {
  const existentes: number[] = [];
  const pendientes: AsociadoPendiente[] = [];
  for (const i of items) {
    if (i.tipo === "existente") existentes.push(i.id);
    else pendientes.push({ razonSocial: i.razonSocial, rut: i.rut, listaPrecioId: i.listaPrecioId, idTemporal: i.clave });
  }
  return { existentes, pendientes };
}

/* --------------------------------------------------------------- Catálogos */
/**
 * Clientes que se pueden asociar: activos, no constructora, distintos del que se edita y aún no asociados, por
 * nombre (`localeCompare` es, numérico, como la demo). Parte de las filas del maestro (más frescas); lo que el catálogo
 * trae y las filas no tienen (anfitrión sin maestro, p. ej. Nueva cotización) se suma.
 */
export function asociablesDisponibles(
  filas: readonly FilaCliente[], catalogo: readonly OpcionAsociable[] | undefined, editadoId: number | null, items: readonly ItemAsociado[],
): OpcionAsociable[] {
  const yaAsociados = new Set(items.flatMap((i) => (i.tipo === "existente" ? [i.id] : [])));
  const enFilas = new Set(filas.map((f) => f.id));
  const base: OpcionAsociable[] = [
    ...filas.filter((f) => f.activo && f.tipo !== "constructora").map((f) => ({ id: f.id, razonSocial: f.razonSocial, rut: f.rut })),
    ...(catalogo ?? []).filter((a) => !enFilas.has(a.id)),
  ];
  return base
    .filter((a) => a.id !== editadoId && !yaAsociados.has(a.id))
    .sort((a, b) => a.razonSocial.localeCompare(b.razonSocial, "es", { numeric: true }));
}

/** RUT de todos los demás clientes (activos e inactivos): para detectar repetidos antes de enviar. */
export function rutsDelMaestro(filas: readonly FilaCliente[], catalogo: readonly OpcionAsociable[] | undefined, editadoId: number | null): string[] {
  const enFilas = new Set(filas.map((f) => f.id));
  return [
    ...filas.filter((f) => f.id !== editadoId).map((f) => f.rut),
    ...(catalogo ?? []).filter((a) => !enFilas.has(a.id) && a.id !== editadoId).map((a) => a.rut),
  ];
}

/** Listas que se pueden elegir: las activas y, al editar, la que el cliente ya tiene aunque esté inactiva (el servidor lo permite). */
export function listasElegibles(listas: readonly OpcionLista[], actual: FilaCliente | null): OpcionLista[] {
  const l = listas.filter((x) => x.activo || (actual !== null && x.id === actual.listaPrecioId));
  if (actual && !l.some((x) => x.id === actual.listaPrecioId)) l.push({ id: actual.listaPrecioId, nombre: actual.listaNombre, activo: false });
  return l.sort((a, b) => a.id - b.id);
}

/** Región heredada que no está en la lista: la demo (`setSel`) la agrega como opción extra con el valor como texto. */
export const regionHeredada = (region: string): string | null =>
  region !== "" && !REGIONES.some((r) => r.value === region) ? region : null;

/* -------------------------------------------------------------- Validación */
/**
 * Valida el formulario completo con las reglas compartidas (RUT repetido contra el maestro, asociados nuevos contra el
 * maestro y los anteriores, etc.). Mapa vacío = válido. Claves como `validarDatosCliente`.
 */
export function validarFormularioCliente(
  campos: CamposFormulario, tipo: TipoCliente, items: readonly ItemAsociado[], cliente: FilaCliente | null, rutsMaestro: readonly string[],
): ErroresCampos {
  const { existentes, pendientes } = separarItems(items);
  return validarDatosCliente(
    {
      rut: campos.rut, razonSocial: campos.razonSocial, contacto: campos.contacto, telefono: campos.telefono, email: campos.email,
      direccion: campos.direccion, comuna: campos.comuna, region: campos.region, listaPrecioId: campos.lista, tipo,
      clientesAsociados: existentes, pendientes,
    },
    { otrosRuts: rutsMaestro, rutActual: cliente?.rut ?? null, regionActual: cliente?.region ?? null },
  );
}

/**
 * Objeto que recibe `guardarClienteAction`. Textos recortados; `foto`: `undefined` conserva la actual,
 * `null` la quita, un data URL la reemplaza. Un cliente que no es constructora no envía asociados (como la demo: `para = []`).
 * No envía `activo`: el formulario no tiene campo Estado (al crear = activo; al editar se conserva).
 */
export function entradaCliente(
  campos: CamposFormulario, tipo: TipoCliente, items: readonly ItemAsociado[], cliente: FilaCliente | null, foto: string | null | undefined,
): EntradaCliente {
  const { existentes, pendientes } = separarItems(items);
  const esConstructora = tipo === "constructora";
  const entrada: EntradaCliente = {
    id: cliente?.id ?? null,
    rut: campos.rut.trim(),
    razonSocial: campos.razonSocial.trim(),
    contacto: campos.contacto.trim(),
    telefono: campos.telefono.trim(),
    email: campos.email.trim(),
    direccion: campos.direccion.trim(),
    comuna: campos.comuna.trim(),
    region: campos.region,
    ejecutivoId: campos.ejecutivo === "" ? null : Number(campos.ejecutivo),
    listaPrecioId: campos.lista === "" ? null : Number(campos.lista),
    tipo,
    clientesAsociados: esConstructora ? existentes : [],
    pendientes: esConstructora ? pendientes : [],
  };
  if (foto !== undefined) entrada.foto = foto;
  return entrada;
}

/* ------------------------------------------------------------------ Errores */
/** Id del control (en el DOM del formulario) al que va el foco por cada clave de error; null si no hay control. */
export function idControlDeError(clave: string): string | null {
  const fijos: Record<string, string> = {
    rut: "cli-f-rut", razonSocial: "cli-f-name", contacto: "cli-f-contact", telefono: "cli-f-phone", email: "cli-f-email",
    direccion: "cli-f-addr", comuna: "cli-f-comuna", region: "cli-f-region", ejecutivoId: "cli-f-exec", listaPrecioId: "cli-f-lista",
    clientesAsociados: "cli-f-para", foto: "cli-f-up",
  };
  if (fijos[clave]) return fijos[clave];
  const p = /^pendientes\.\d+\.(razonSocial|rut|listaPrecioId)$/.exec(clave);
  if (p) return p[1] === "razonSocial" ? "cli-qa-name" : p[1] === "rut" ? "cli-qa-rut" : "cli-qa-lista";
  return null;
}

/** Clave del primer error a enfocar: el orden del formulario (`ORDEN_ERRORES_CLIENTE`) y luego el primero que haya. */
export const primerErrorCliente = (errores: ErroresCampos): string | null => primerCampoConError(errores, ORDEN_ERRORES_CLIENTE);

/**
 * Errores del servidor sobre asociados nuevos (`pendientes.N.campo`) como un solo texto para el panel de alta rápida,
 * con el nombre del asociado para saber de cuál se habla. Vacío si no hay.
 */
export function textoErroresPendientes(errores: ErroresCampos, items: readonly ItemAsociado[]): string {
  const nuevos = items.filter((i): i is Extract<ItemAsociado, { tipo: "nuevo" }> => i.tipo === "nuevo");
  const lineas: string[] = [];
  nuevos.forEach((p, n) => {
    for (const campo of ["razonSocial", "rut", "listaPrecioId"] as const) {
      const m = errores[claveErrorPendiente(n, campo)];
      if (m) lineas.push(`${p.razonSocial}: ${m}`);
    }
  });
  return lineas.join(" ");
}
