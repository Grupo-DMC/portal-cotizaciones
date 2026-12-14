/** Regla del recordatorio de seguimiento (lógica pura; "hoy" se recibe, no se calcula aquí). */

import { ESTADOS_EN_SEGUIMIENTO, type AccionId, type EstadoCodigo } from "@/lib/estados";

export const DIAS_SEGUIMIENTO = 3;
export const DIAS_URGENTE = 7;
/** Se recuerdan las Pendientes, Enviadas y Aprobadas (ver `ESTADOS_EN_SEGUIMIENTO` en estados.ts). */

/** Días corridos entre dos fechas "YYYY-MM-DD" (nunca negativo). */
export function diasEntre(desde: string, hasta: string): number {
  const utc = (f: string) => Date.UTC(Number(f.slice(0, 4)), Number(f.slice(5, 7)) - 1, Number(f.slice(8, 10)));
  return Math.max(0, Math.round((utc(hasta) - utc(desde)) / 86_400_000));
}

export interface DocSeguible { estado: string; fecha: string; ultimoSeguimiento: string | null }

export const diasSinSeguimiento = (d: DocSeguible, hoy: string) => diasEntre(d.ultimoSeguimiento ?? d.fecha, hoy);

export const requiereSeguimiento = (d: DocSeguible, hoy: string) =>
  (ESTADOS_EN_SEGUIMIENTO as readonly string[]).includes(d.estado) && diasSinSeguimiento(d, hoy) >= DIAS_SEGUIMIENTO;

export const esUrgente = (dias: number) => dias >= DIAS_URGENTE;

/** "hoy" / "hace 1 día" / "hace N días". */
export const haceDias = (n: number) => (n === 0 ? "hoy" : n === 1 ? "hace 1 día" : `hace ${n} días`);

/* ------------------------------------------------- Ventana del recordatorio (viaja al navegador) */

/** Una cotización en la ventana del recordatorio. Es un DTO: solo lo que la tarjeta muestra. */
export interface TarjetaSeguimiento {
  id: number;
  folio: number;
  /** De él depende qué acciones ofrece la tarjeta (ver `accionesDe` en estados.ts). */
  estado: EstadoCodigo;
  /** Razón social. */
  cliente: string;
  proyecto: string;
  /** "" si no es una cotización de constructora. */
  clienteFinal: string;
  ejecutivo: string;
  /** Con IVA. */
  total: number;
  /** Días sin seguimiento. */
  dias: number;
  /** true si nunca tuvo seguimiento (se muestra "Creada hace N días"). */
  creada: boolean;
  /** true si es del usuario conectado (pestaña "Mías"). */
  propia: boolean;
}

/** `equipo` es null si el usuario no es administrador (no ve la pestaña). */
export interface DatosSeguimiento {
  mias: TarjetaSeguimiento[];
  equipo: TarjetaSeguimiento[] | null;
}

/**
 * Resultado de ejecutar una acción de seguimiento (`ejecutarAccionAction`), igual para el modal del Inicio y para
 * "Actualizar estado". `datos` es la lista del recordatorio al día (también cuando hay error, si se pudo leer);
 * `actual` es el documento ya actualizado (null si ya no existe).
 */
export type ResultadoAccion =
  | { error: string; datos?: DatosSeguimiento }
  | { cambia: boolean; estado: EstadoCodigo; accion: AccionId; datos: DatosSeguimiento; actual: TarjetaSeguimiento | null };
