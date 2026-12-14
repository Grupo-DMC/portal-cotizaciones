"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { Icono, type NombreIcono } from "@/components/ui/icons";
import { EstadoPill } from "@/components/ui/server";
import {
  ACCION_EDITAR, accionesDe, defAccion, esCombinable, nombreEstado, ordenarAcciones, permiteEditar, TEXTO_BLOQUEADA,
  type AccionId, type DefAccion, type PasoAccion,
} from "@/lib/estados";
import { formatCLP } from "@/lib/format";
import { DIAS_SEGUIMIENTO, type ResultadoAccion } from "@/lib/seguimiento";
import { ejecutarAccionesAction } from "@/server/actions/documentos";

/**
 * Acciones de seguimiento COMPARTIDAS por el modal del Inicio ("Actualizar ahora"), la ventana "Actualizar estado" del
 * listado y la ventana "¿A dónde la mandamos?" que salta tras aprobar. Qué acciones se ven, con qué nombre, ícono y orden sale
 * SOLO del catálogo (`lib/estados.ts`, `accionesDe`); aquí solo se pintan, en dos "pieles":
 *  - `variante="botones"`: fila de botones `.fu-b` (Inicio), con "Editar cotización" al final. Con la cotización Aprobada,
 *    Mandar a despacho y Mandar a facturar se pueden marcar juntos (`aria-pressed`).
 *  - `variante="tarjetas"`: tarjetas `.st-opt` de dos columnas (Actualizar estado), con la marca "Actual" y las bloqueadas
 *    deshabilitadas con su texto de ayuda. Son radios (una sola elección), salvo Mandar a despacho y Mandar a facturar con la
 *    cotización Aprobada: casillas que se pueden elegir juntas (`esCombinable`).
 * Además se comparten la nota de cada acción elegida (`NotasPorAccion`), los textos de "hecho" y de confirmar, y la llamada
 * al servidor (`ejecutarSeguimiento`).
 */

const ERROR_CONEXION = "No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.";

/** El resultado cuando salió bien (con `datos` y `actual`). */
export type ResultadoOk = Extract<ResultadoAccion, { cambia: boolean }>;
/** El resultado cuando falló (el servidor manda `datos` si pudo leer la lista al día). */
export type ResultadoError = Extract<ResultadoAccion, { error: string }>;

/** Ejecuta los pasos en el servidor, cada uno con SU nota. Nunca lanza: un fallo de red vuelve como `{ error }`. */
export async function ejecutarSeguimiento(id: number, pasos: readonly PasoAccion[]): Promise<ResultadoAccion> {
  try {
    return await ejecutarAccionesAction(id, pasos.map((p) => ({ accion: p.accion, nota: p.nota.trim() })));
  } catch {
    return { error: ERROR_CONEXION };
  }
}

/* ------------------------------------------------------------------- Textos */

const sinPunto = (t: string) => t.replace(/\.$/, "");
const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const defsDe = (ids: readonly AccionId[]) => ordenarAcciones(ids).map(defAccion).filter((d): d is DefAccion => d !== undefined);

/** Une las frases del catálogo sin repetir la primera palabra: "Mandar a despacho" + "Mandar a facturar" → "Mandar a despacho y a facturar". */
function unirFrases(frases: readonly string[]): string {
  const [primera, ...resto] = frases;
  if (!primera) return "";
  const palabra = primera.split(" ")[0];
  return [primera, ...resto.map((f) => (f.startsWith(`${palabra} `) ? f.slice(palabra.length + 1) : f))].join(" y ");
}

/** Lo que dice "Actualizadas ahora" de lo hecho (tras `Folio N · cliente — `). Con varias acciones las une. */
export function textoHecho(ids: AccionId | readonly AccionId[]): string {
  const defs = defsDe(typeof ids === "string" ? [ids] : ids);
  const base = `${unirFrases(defs.map((d) => sinPunto(d.hecho)))}.`;
  return defs.length === 1 && defs[0].id === "sin_novedades" ? `${base} Te la recordamos en ${DIAS_SEGUIMIENTO} días.` : base;
}

/** Texto del botón que confirma: el `boton` de la acción si es una, o las dos unidas ("Mandar a despacho y a facturar"). */
export function textoConfirmar(ids: readonly AccionId[]): string {
  const defs = defsDe(ids);
  if (defs.length === 1) return defs[0].boton ?? defs[0].etiqueta;
  return unirFrases(defs.map((d) => d.etiqueta));
}

/** Clase del botón que confirma: la de la acción si es una; con varias, la principal. */
export function claseConfirmar(ids: readonly AccionId[]): string {
  const defs = defsDe(ids);
  return defs.length === 1 ? (defs[0].claseBoton ?? "pri") : "pri";
}

/** El aviso del listado tras guardar: el estado nuevo, o la frase de las dos acciones juntas. */
export function textoAvisoEstado(ids: readonly AccionId[], r: ResultadoOk): string {
  if (ids.length > 1) return `${mayuscula(unirFrases(defsDe(ids).map((d) => sinPunto(d.hecho))))}: ${nombreEstado(r.estado)}`;
  return r.cambia ? `Estado actualizado a ${nombreEstado(r.estado)}` : "Registrado como sin novedades";
}

/* ------------------------------------------------------------------- Notas */

/** Lo escrito en la nota de cada acción elegida. */
export type NotasAccion = Partial<Record<AccionId, string>>;

/** Arma los pasos que se mandan al servidor: las acciones en el orden del catálogo, cada una con SU nota (Sin novedades no tiene). */
export function armarPasos(ids: readonly AccionId[], notas: NotasAccion): PasoAccion[] {
  return defsDe(ids).map((def) => ({ accion: def.id, nota: def.pregunta === null ? "" : (notas[def.id] ?? "").trim() }));
}

/** Deja solo las notas de las acciones que siguen elegidas. */
export function notasDe(notas: NotasAccion, ids: readonly AccionId[]): NotasAccion {
  return Object.fromEntries(Object.entries(notas).filter(([id]) => ids.includes(id as AccionId))) as NotasAccion;
}

/**
 * Una nota opcional POR cada acción elegida, en el orden del catálogo, con la pregunta y el ejemplo de ESA acción
 * ("Indicaciones para el despacho (opcional)", "Indicaciones para facturación (opcional)"…). Controlado: el dueño guarda
 * `notas`. Las acciones sin pregunta (Sin novedades) no pintan nada. El id de cada caja es `${idBase}-${acción}`.
 */
export function NotasPorAccion({
  ids, notas, alCambiar, idBase, className, rows = 2, clase,
}: {
  ids: readonly AccionId[];
  notas: NotasAccion;
  alCambiar: (id: AccionId, texto: string) => void;
  idBase: string;
  /** Clase del textarea (`input` dentro de las ventanas de Documentos). */
  className?: string;
  rows?: number;
  /** Clase extra del contenedor. */
  clase?: string;
}) {
  const defs = defsDe(ids).filter((d) => d.pregunta !== null);
  if (defs.length === 0) return null;
  return (
    <div className={clase ? `st-notas ${clase}` : "st-notas"}>
      {defs.map((def) => (
        <div className="field" key={def.id}>
          <label htmlFor={`${idBase}-${def.id}`}>{def.pregunta}</label>
          <textarea
            id={`${idBase}-${def.id}`}
            className={className}
            rows={rows}
            maxLength={500}
            placeholder={def.ejemplo}
            value={notas[def.id] ?? ""}
            onChange={(e) => alCambiar(def.id, e.target.value)}
          />
        </div>
      ))}
    </div>
  );
}

/* --------------------------------------------------------- Tarjeta del documento */

/** La tarjeta `.st-card` del documento (folio, cliente, detalle, monto y pill del estado) de las ventanas de Documentos. */
export function TarjetaDocumento({
  id, folio, cliente, detalle, monto, estado,
}: {
  id?: string;
  folio: number;
  cliente: string;
  /** Proyecto y fecha (o "para el cliente final"). */
  detalle: string;
  monto: number;
  estado: string;
}) {
  return (
    <div className="st-card" id={id}>
      <div>
        <div className="f">Folio {folio}</div>
        <div className="c">{cliente}</div>
        <div className="m">{detalle}</div>
      </div>
      <div className="tt">
        <b className="num">{formatCLP(monto)}</b>
        <EstadoPill codigo={estado} />
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- Las acciones */

const colorDe = (color: string) => ({ "--c": color }) as CSSProperties;

export interface PropsAcciones {
  /** Estado actual del documento: de él salen las acciones. */
  estado: string;
  variante: "botones" | "tarjetas";
  /** Lo elegido: una acción, o varias (solo las combinables desde Aprobada). */
  elegidas: readonly AccionId[];
  alElegir: (id: AccionId) => void;
  deshabilitado?: boolean;
  /** Solo muestra estas acciones (la ventana "¿A dónde la mandamos?" ofrece solo las combinables). Sin valor: todas las del estado. */
  soloIds?: readonly AccionId[];
  /** Solo `botones`: el enlace "Editar cotización" (se ofrece si el estado lo permite). */
  editar?: { href: string; alNavegar?: () => void };
  /** Solo `tarjetas`: `name` de los radios y prefijo de los ids. */
  nombre?: string;
}

export function AccionesSeguimiento({ estado, variante, elegidas, alElegir, deshabilitado = false, soloIds, editar, nombre = "accion" }: PropsAcciones) {
  const acciones = accionesDe(estado, variante === "botones" ? "inicio" : "estado").filter(({ def }) => !soloIds || soloIds.includes(def.id));

  if (variante === "tarjetas") {
    const hayJuntas = acciones.some(({ def, modo }) => modo === "disponible" && esCombinable(estado, def.id));
    return (
      <>
      {hayJuntas && <p className="st-hint" id={`${nombre}-junto`}>Puedes elegir despacho y facturación a la vez.</p>}
      <div className="st-opts" id={`${nombre}-opciones`}>
        {acciones.map(({ def, modo }) => {
          const apagada = modo !== "disponible";
          const ayuda = modo === "bloqueada" ? `${nombre}-${def.id}-ayuda` : undefined;
          const junta = esCombinable(estado, def.id);
          const marcada = elegidas.includes(def.id);
          return (
            <label key={def.id} className="st-opt" data-modo={modo} aria-disabled={apagada || undefined}>
              <input
                type={junta ? "checkbox" : "radio"}
                name={nombre}
                value={def.id}
                checked={marcada}
                disabled={apagada || deshabilitado}
                aria-describedby={ayuda ?? (junta ? `${nombre}-junto` : undefined)}
                onChange={() => alElegir(def.id)}
              />
              <span className="st-ic" style={colorDe(def.color)}><Icono nombre={def.icono as NombreIcono} /></span>
              <span className="st-txt">
                <span className="st-lb">{def.etiqueta}</span>
                {ayuda && <small className="st-help" id={ayuda}>{TEXTO_BLOQUEADA}</small>}
              </span>
              {modo === "actual" && <em>Actual</em>}
            </label>
          );
        })}
      </div>
      </>
    );
  }

  const conEditar = editar && permiteEditar(estado);
  if (acciones.length === 0 && !conEditar) return null;
  return (
    <div className="fu-acts">
      {acciones.map(({ def }) => (
        <button
          key={def.id}
          type="button"
          className="fu-b"
          style={colorDe(def.color)}
          data-a={def.id}
          disabled={deshabilitado}
          // Con algo elegido (o si el botón se combina con otro) cada botón dice si está marcado.
          aria-pressed={elegidas.length > 0 || esCombinable(estado, def.id) ? elegidas.includes(def.id) : undefined}
          onClick={() => alElegir(def.id)}
        >
          <Icono nombre={def.icono as NombreIcono} />{def.etiqueta}
        </button>
      ))}
      {conEditar && (
        <Link className="fu-b" style={colorDe(ACCION_EDITAR.color)} href={editar.href} onClick={editar.alNavegar}>
          <Icono nombre={ACCION_EDITAR.icono} />{ACCION_EDITAR.etiqueta}
        </Link>
      )}
    </div>
  );
}
