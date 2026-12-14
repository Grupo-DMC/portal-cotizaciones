/**
 * CATÁLOGO ÚNICO de estados de documento y de acciones de seguimiento.
 *
 * Es la ÚNICA definición: el modal del Inicio ("Actualizar ahora") y la ventana "Actualizar estado" del listado leen de aquí
 * los mismos nombres, íconos, orden y reglas. Después pasará a la BD (tablas de estados y acciones) con los scripts SQL:
 * por eso son datos planos, sin lógica de pantalla. Código puro: se puede importar desde servidor y cliente.
 */
import type { TipoNotificacion } from "@/lib/notificaciones";

/* ------------------------------------------------------------------- Estados */

/**
 * Orden = el de la tabla de estados. `texto`/`fondo` son los colores de la pill en TODAS las pantallas (Inicio, listado,
 * vista). `color` es el color sólido del anillo y de los puntos (el mismo `texto`, salvo Pendiente, que en el anillo usa ámbar barra).
 * No se borra ningún código que ya exista en los datos.
 */
export const ESTADOS = [
  { codigo: "P", nombre: "Pendiente", texto: "#8F5300", fondo: "#FFF2DA", color: "#D9942B", tono: "ambar", cerrado: false },
  { codigo: "E", nombre: "Enviada", texto: "#0F7B78", fondo: "#E3F3F2", color: "#0F7B78", tono: "turquesa", cerrado: false },
  { codigo: "A", nombre: "Aprobada", texto: "#1B7A4E", fondo: "#E5F4EC", color: "#1B7A4E", tono: "verde", cerrado: false },
  { codigo: "PD", nombre: "Por despachar", texto: "#2F5FC4", fondo: "#E8F0FD", color: "#2F5FC4", tono: "azul", cerrado: false },
  { codigo: "PF", nombre: "Por facturar", texto: "#6A1F7E", fondo: "#F3EAF7", color: "#6A1F7E", tono: "morado", cerrado: false },
  { codigo: "R", nombre: "Rechazada", texto: "#B3261E", fondo: "#FDECEA", color: "#B3261E", tono: "rojo", cerrado: true },
  { codigo: "F", nombre: "Facturada", texto: "#2A0A36", fondo: "#EFECF1", color: "#2A0A36", tono: "morado-oscuro", cerrado: true },
  { codigo: "AN", nombre: "Anulada", texto: "#6B6272", fondo: "#EFECF1", color: "#8E8696", tono: "gris", cerrado: true },
] as const;

export type EstadoCodigo = (typeof ESTADOS)[number]["codigo"];
export type TonoEstado = (typeof ESTADOS)[number]["tono"];
export const CODIGOS_ESTADO = ESTADOS.map((e) => e.codigo) as [EstadoCodigo, ...EstadoCodigo[]];

export const datosEstado = (c: string) => ESTADOS.find((e) => e.codigo === c);
export const nombreEstado = (c: string) => datosEstado(c)?.nombre ?? c;
/** Rechazada, Facturada y Anulada: sin acciones de seguimiento. */
export const estaCerrado = (c: string) => datosEstado(c)?.cerrado ?? false;

/** Estados que el recordatorio considera abiertos (con 3 días o más sin seguimiento). Por despachar y Por facturar ya no. */
export const ESTADOS_EN_SEGUIMIENTO: readonly EstadoCodigo[] = ["P", "E", "A"];
/** "Por cerrar" del Inicio. */
export const ESTADOS_POR_CERRAR: readonly EstadoCodigo[] = ["P", "E"];
/** "Ganado" y "Aprobadas del mes" del Inicio. */
export const ESTADOS_GANADOS: readonly EstadoCodigo[] = ["A", "PD", "PF", "F"];
/** "Perdido" del Inicio. */
export const ESTADOS_PERDIDOS: readonly EstadoCodigo[] = ["R"];

/* ------------------------------------------------------------------- Acciones */

/** "editar" no es una acción de servidor: es el enlace al editor (solo en el modal del Inicio). */
export type AccionId = "enviar" | "aprobar" | "rechazar" | "despacho" | "facturar" | "sin_novedades";
export const ACCIONES_ID: readonly AccionId[] = ["enviar", "aprobar", "rechazar", "despacho", "facturar", "sin_novedades"];

/** Clave de la acción en el historial (`Seguimiento.accion`). Los textos están en `ACCIONES_SEGUIMIENTO` (types.ts). */
export type ClaveHistorial = "ENVIAR" | "APROBAR" | "RECHAZAR" | "DESPACHO" | "FACTURAR" | "SIN_NOVEDAD";

export interface DefAccion {
  id: AccionId;
  /** Texto del botón / tarjeta, tal cual. */
  etiqueta: string;
  /** Nombre en `Icono` (src/components/ui/icons.tsx). Los que no existan se agregan allí. */
  icono: string;
  /** Color del acento (punto / ícono). */
  color: string;
  /** Estado al que lleva; null = no cambia (solo registra el seguimiento y reinicia el contador). */
  destino: EstadoCodigo | null;
  /** Estados desde los que se ofrece. El servidor lo vuelve a comprobar. */
  desde: readonly EstadoCodigo[];
  /** Texto del historial (se guarda con la fecha, el usuario y la nota). */
  historial: string;
  claveHistorial: ClaveHistorial;
  /** Pregunta de la nota opcional; null = un clic, sin pedir nota. */
  pregunta: string | null;
  ejemplo?: string;
  /** Texto del botón que confirma (cuando pide nota). */
  boton?: string;
  /** Clase del botón de confirmar: "ok" | "danger" | "pri" | "sec". */
  claseBoton?: string;
  /** Lo que dice "Actualizadas ahora" y el aviso tras guardar. */
  hecho: string;
  /** Notificación a la campana: [tercera persona, segunda persona]. null = no notifica. */
  aviso: { tipo: TipoNotificacion; verbo: readonly [string, string] } | null;
}

/** Orden = el orden en que se muestran las acciones, en los dos lugares. */
export const ACCIONES: readonly DefAccion[] = [
  {
    id: "enviar", etiqueta: "Enviado", icono: "enviar", color: "#0F7B78", destino: "E", desde: ["P"],
    historial: "Enviada al cliente", claveHistorial: "ENVIAR",
    pregunta: "¿Algún detalle del envío? (opcional)", ejemplo: "Ej: se la mandé por correo a compras…", boton: "Confirmar envío", claseBoton: "pri",
    hecho: "marcada como enviada al cliente.",
    aviso: { tipo: "doc_envia", verbo: ["envió al cliente la cotización", "enviaste al cliente la cotización"] },
  },
  {
    id: "aprobar", etiqueta: "Aprobado", icono: "check", color: "#1B7A4E", destino: "A", desde: ["P", "E"],
    historial: "El cliente aprobó", claveHistorial: "APROBAR",
    pregunta: "¿Algún detalle de la aprobación? (opcional)", ejemplo: "Ej: aprobó por correo, OC 4512…", boton: "Confirmar aprobación", claseBoton: "ok",
    hecho: "marcada como aprobada.",
    aviso: { tipo: "doc_aprueba", verbo: ["aprobó la cotización", "marcaste como aprobada la cotización"] },
  },
  {
    id: "rechazar", etiqueta: "Rechazado", icono: "cerrar", color: "#B3261E", destino: "R", desde: ["P", "E"],
    historial: "El cliente rechazó", claveHistorial: "RECHAZAR",
    pregunta: "Motivo del rechazo (opcional)", ejemplo: "Ej: precio, plazo, compró en otro lado…", boton: "Marcar rechazada", claseBoton: "danger",
    hecho: "marcada como rechazada.",
    aviso: { tipo: "doc_rechaza", verbo: ["rechazó la cotización", "marcaste como rechazada la cotización"] },
  },
  {
    id: "despacho", etiqueta: "Mandar a despacho", icono: "despacho", color: "#2F5FC4", destino: "PD", desde: ["A", "PF"],
    historial: "Mandada a despacho", claveHistorial: "DESPACHO",
    pregunta: "Indicaciones para el despacho (opcional)", ejemplo: "Dirección de entrega, fecha, contacto en el local…", boton: "Mandar a despacho", claseBoton: "pri",
    hecho: "mandada a despacho.",
    aviso: { tipo: "doc_despacho", verbo: ["mandó a despacho la cotización", "mandaste a despacho la cotización"] },
  },
  {
    id: "facturar", etiqueta: "Mandar a facturar", icono: "facturar", color: "#6A1F7E", destino: "PF", desde: ["A", "PD"],
    historial: "Mandada a facturar", claveHistorial: "FACTURAR",
    pregunta: "Indicaciones para facturación (opcional)", ejemplo: "Orden de compra, razón social, condiciones de pago…", boton: "Mandar a facturar", claseBoton: "pri",
    hecho: "mandada a facturar.",
    aviso: { tipo: "doc_porfacturar", verbo: ["mandó a facturar la cotización", "mandaste a facturar la cotización"] },
  },
  {
    id: "sin_novedades", etiqueta: "Sin novedades", icono: "reloj", color: "#8E8696", destino: null, desde: ["P", "E", "A", "PD", "PF"],
    historial: "Sin novedades", claveHistorial: "SIN_NOVEDAD",
    pregunta: null,
    hecho: "sin novedades.",
    aviso: null,
  },
];

export const defAccion = (id: string) => ACCIONES.find((a) => a.id === id);

/**
 * Acciones apagadas hasta integrar los sistemas de despacho y facturación: no se ofrecen y el servidor las rechaza.
 * Para activarlas, dejar la lista vacía (y conectar src/server/servicios/despacho.ts y facturacion.ts).
 */
export const ACCIONES_DESACTIVADAS: readonly AccionId[] = ["despacho", "facturar"];
export const accionActiva = (id: AccionId) => !ACCIONES_DESACTIVADAS.includes(id);

/** "Editar cotización": solo en el modal del Inicio y solo mientras la cotización está abierta (Pendiente, Enviada, Aprobada). */
export const ACCION_EDITAR = { etiqueta: "Editar cotización", icono: "editar", color: "#2F5FC4", desde: ESTADOS_EN_SEGUIMIENTO } as const;
/** Texto del historial al guardar la edición. */
export const HISTORIAL_EDITAR = "Editó la cotización";

export const TEXTO_BLOQUEADA = "Disponible cuando la cotización esté aprobada";
export const TEXTO_CERRADO = "Este documento está cerrado; no tiene acciones de seguimiento";
/** Pregunta de la tarjeta del Inicio según el estado actual. */
export const PREGUNTA_ESTADO: Record<string, string> = {
  P: "¿Qué te dijo el cliente?",
  E: "¿Qué te dijo el cliente?",
  A: "El cliente la aprobó. ¿Qué sigue?",
};

export type ContextoAcciones = "inicio" | "estado";
export type ModoAccion = "disponible" | "bloqueada" | "actual";
export interface AccionDeEstado { def: DefAccion; modo: ModoAccion }

/**
 * Las acciones que se ven para un estado, en el orden del catálogo. ES LA REGLA ÚNICA de los dos lugares.
 *  - "disponible": se puede elegir (tabla "Qué acciones se ven según el estado actual").
 *  - Solo en "estado" (Actualizar estado): "bloqueada" = Mandar a despacho / Mandar a facturar mientras la cotización no esté
 *    aprobada (Pendiente o Enviada; con el texto TEXTO_BLOQUEADA), y "actual" = la acción que lleva al estado en que ya está
 *    el documento (marca "Actual", no se puede elegir).
 *  - Estados cerrados: lista vacía.
 */
export function accionesDe(estado: string, contexto: ContextoAcciones): AccionDeEstado[] {
  if (estaCerrado(estado)) return [];
  const salida: AccionDeEstado[] = [];
  for (const def of ACCIONES) {
    if (!accionActiva(def.id)) continue;
    if (def.desde.includes(estado as EstadoCodigo)) salida.push({ def, modo: "disponible" });
    else if (contexto === "estado") {
      if (def.destino === estado) salida.push({ def, modo: "actual" });
      else if ((def.id === "despacho" || def.id === "facturar") && ESTADOS_POR_CERRAR.includes(estado as EstadoCodigo)) salida.push({ def, modo: "bloqueada" });
    }
  }
  return salida;
}

/** ¿Se ofrece "Editar cotización" para este estado? (solo el modal del Inicio lo usa). */
export const permiteEditar = (estado: string) => (ACCION_EDITAR.desde as readonly string[]).includes(estado);

/* ------------------------------------------------- Varias acciones a la vez */

/**
 * Acciones que se pueden elegir JUNTAS en "Actualizar estado", y solo con la cotización Aprobada: mandar a despacho y a
 * facturar de una vez. Se ejecutan en el orden del catálogo (despacho y luego facturar, así que termina Por facturar), cada una con
 * su propia nota, su historial, su notificación y su servicio. Todo lo demás es de una sola elección.
 */
export const COMBINABLES: readonly AccionId[] = ["despacho", "facturar"];
export const esCombinable = (estado: string, id: AccionId) => estado === "A" && COMBINABLES.includes(id);
/** ¿Queda algo que mandar? Con las dos apagadas, tras aprobar no se abre "¿A dónde la mandamos?". */
export const OFRECE_MANDAR = COMBINABLES.some(accionActiva);
/** Un paso de una elección múltiple: la acción y SU PROPIA nota (cada acción deja su mensaje en el historial). */
export interface PasoAccion { accion: AccionId; nota: string }
/** Ordena las acciones como el catálogo (sin repetir). */
export const ordenarAcciones = (ids: readonly AccionId[]): AccionId[] => ACCIONES_ID.filter((id) => ids.includes(id));

/** Lo que queda elegido al pulsar `id`: las combinables se suman o se quitan entre sí; cualquier otra reemplaza la elección. */
export function alternarEleccion(estado: string, actuales: readonly AccionId[], id: AccionId): AccionId[] {
  if (!esCombinable(estado, id) || actuales.some((a) => !esCombinable(estado, a))) return [id];
  return ordenarAcciones(actuales.includes(id) ? actuales.filter((a) => a !== id) : [...actuales, id]);
}

/** ¿Se puede ejecutar esta elección, en orden, desde este estado? Con varias, solo las combinables desde Aprobada. */
export function secuenciaValida(estado: string, ids: readonly AccionId[]): boolean {
  const orden = ordenarAcciones(ids);
  if (orden.length === 0 || orden.length !== ids.length) return false;
  if (orden.length > 1 && !orden.every((id) => esCombinable(estado, id))) return false;
  let actual = estado as EstadoCodigo;
  for (const id of orden) {
    const def = defAccion(id)!;
    if (!accionActiva(id) || !def.desde.includes(actual)) return false;
    actual = def.destino ?? actual;
  }
  return true;
}
