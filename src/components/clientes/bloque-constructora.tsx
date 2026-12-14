"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { listaEtiqueta, type OpcionLista, type TipoCliente } from "@/lib/clientes";
import { claveItem, type ItemAsociado } from "@/lib/formulario-cliente";
import { validarPendiente } from "@/lib/validar-cliente";
import { Combobox, type OpcionCombo } from "../ui/combobox";
import { Icono } from "../ui/icons";

const nombreItem = (i: ItemAsociado) => (i.tipo === "existente" ? i.nombre : i.razonSocial);

const ETIQUETA_VACIA = "Busca un cliente para asociarlo…";

/**
 * Control "¿Es una constructora?" y su panel (`div.cons#cli-f-cons`, P L1887-1913 / L3091-3127): chips de clientes
 * asociados con ×, combo para asociar uno del maestro y alta rápida "¿No está en el maestro? Agrégalo aquí".
 * La alta rápida solo valida y agrega un chip `nuevo`; no crea nada (lo hace el guardado del formulario).
 * Es controlado: el formulario dueño guarda `tipo` e `items`. Va dentro de `div.g2` (ocupa dos fragmentos `.full`).
 */
export function BloqueConstructora({
  tipo, alCambiarTipo, items, alQuitar, opciones, alAsociar, errorAsociados, erroresPendientes,
  listas, listaFormulario, rutsExistentes, alAgregarPendiente, alDescartarErroresPendientes,
}: {
  tipo: TipoCliente;
  alCambiarTipo: (t: TipoCliente) => void;
  items: readonly ItemAsociado[];
  alQuitar: (clave: string) => void;
  /** Clientes que se pueden asociar ahora (activos, no constructora, distintos del editado y aún no asociados), ya ordenados. */
  opciones: readonly OpcionCombo<number>[];
  alAsociar: (id: number) => void;
  /** "Asocia al menos un cliente para el que trabaja." (`p.err#cli-e-para`). */
  errorAsociados?: string;
  /** Errores del servidor sobre asociados nuevos; se muestran en el panel de alta rápida (que se abre si hace falta). */
  erroresPendientes?: string;
  /** Listas elegibles para un cliente nuevo (activas). */
  listas: readonly OpcionLista[];
  /** Lista elegida en el formulario ("" = ninguna): valor inicial del alta rápida. */
  listaFormulario: string;
  /** RUT de todos los clientes del maestro (los asociados nuevos ya agregados se suman aquí dentro). */
  rutsExistentes: readonly string[];
  alAgregarPendiente: (p: { razonSocial: string; rut: string; listaPrecioId: number }) => void;
  /** Cancelar el panel también descarta `erroresPendientes` (si no, el panel seguiría abierto por ellos). */
  alDescartarErroresPendientes?: () => void;
}) {
  const [qaAbierto, setQaAbierto] = useState(false);
  const [nombre, setNombre] = useState("");
  const [rut, setRut] = useState("");
  const [lista, setLista] = useState("");
  const [errorQa, setErrorQa] = useState("");
  const [focoPara, setFocoPara] = useState(0);
  const inNombre = useRef<HTMLInputElement>(null);
  const inRut = useRef<HTMLInputElement>(null);
  const abrirQa = useRef<HTMLButtonElement>(null);

  const esConstructora = tipo === "constructora";
  const qaVisible = qaAbierto || !!erroresPendientes;
  const mensajeQa = errorQa || erroresPendientes || "";
  const opcionesCombo = useMemo<OpcionCombo<number>[]>(() => [{ value: 0, label: ETIQUETA_VACIA }, ...opciones], [opciones]);

  // Al elegir "Sí, es constructora" sin asociados, el foco va al combo para asociar (cuando el panel ya es visible).
  useEffect(() => {
    if (focoPara > 0) document.getElementById("cli-f-para")?.focus();
  }, [focoPara]);
  useEffect(() => {
    if (qaAbierto) inNombre.current?.focus();
  }, [qaAbierto]);

  function elegirTipo(k: TipoCliente) {
    alCambiarTipo(k);
    if (k === "constructora" && items.length === 0) setFocoPara((n) => n + 1);
  }

  function abrir() {
    setErrorQa("");
    setNombre("");
    setRut("");
    // Lista elegida en el formulario; si no hay (o no es elegible), la 1; si tampoco, la primera disponible.
    const elegida = listas.find((l) => String(l.id) === listaFormulario) ?? listas.find((l) => l.id === 1) ?? listas[0];
    setLista(elegida ? String(elegida.id) : "");
    setQaAbierto(true);
  }

  function agregar() {
    const razonSocial = nombre.trim();
    const rutTexto = rut.trim();
    const existentes = [...rutsExistentes, ...items.flatMap((i) => (i.tipo === "nuevo" ? [i.rut] : []))];
    const e = validarPendiente({ razonSocial, rut: rutTexto, listaPrecioId: lista }, { rutsExistentes: existentes });
    if (e.razonSocial) {
      setErrorQa(e.razonSocial);
      inNombre.current?.focus();
      return;
    }
    if (e.rut) {
      setErrorQa(e.rut);
      inRut.current?.focus();
      return;
    }
    if (e.listaPrecioId) {
      setErrorQa(e.listaPrecioId);
      return;
    }
    setErrorQa("");
    alAgregarPendiente({ razonSocial, rut: rutTexto, listaPrecioId: Number(lista) });
    setQaAbierto(false);
    abrirQa.current?.focus();
  }

  function teclaQa(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") {
      e.preventDefault();
      agregar();
    }
  }

  const segmento = (k: TipoCliente, texto: string) => (
    <button type="button" data-k={k} aria-pressed={tipo === k} onClick={() => elegirTipo(k)}>{texto}</button>
  );

  return (
    <>
      <div className="field full">
        <span className="flab" id="cli-f-tl">¿Es una constructora?</span>
        <div className="seg" id="cli-f-tipo" role="group" aria-labelledby="cli-f-tl">
          {segmento("cliente", "No, es cliente directo")}
          {segmento("constructora", "Sí, es constructora")}
        </div>
        <span className="req-note blk">Una constructora cotiza a nombre de clientes nuestros. Asóciala a los clientes para los que trabaja.</span>
      </div>
      <div className="full cons" id="cli-f-cons" hidden={!esConstructora}>
        <span className="flab" style={{ margin: 0 }}>
          Clientes para los que trabaja<span className="req" aria-hidden="true">*</span>
        </span>
        <div className="chips" id="cli-f-chips">
          {items.length ? (
            items.map((i) => (
              <span className="chip" key={claveItem(i)}>
                {nombreItem(i)}
                <button
                  type="button"
                  data-rm={claveItem(i)}
                  aria-label={`Quitar ${nombreItem(i)}`}
                  onClick={() => {
                    alQuitar(claveItem(i));
                    document.getElementById("cli-f-para")?.focus();
                  }}
                >
                  ×
                </button>
              </span>
            ))
          ) : (
            <span className="req-note">Aún no hay clientes asociados.</span>
          )}
        </div>
        <div className="field">
          <label htmlFor="cli-f-para" className="sr">Asociar un cliente</label>
          <Combobox<number>
            id="cli-f-para"
            options={opcionesCombo}
            value={0}
            valorVacio={0}
            abrirAlEnfocar
            maxHeight="hoja"
            aria-invalid={!!errorAsociados}
            aria-describedby="cli-e-para"
            onChange={(v) => {
              if (!v) return;
              alAsociar(v);
              document.getElementById("cli-f-para")?.focus();
            }}
          />
          <p className="err" id="cli-e-para" role="alert" hidden={!errorAsociados}>{errorAsociados}</p>
        </div>
        <button type="button" className="lnk-add" id="cli-f-qa-open" ref={abrirQa} onClick={abrir}>
          <Icono nombre="mas" />
          ¿No está en el maestro? Agrégalo aquí
        </button>
        <div className="qa" id="cli-f-qa" hidden={!qaVisible} onKeyDown={teclaQa}>
          <div className="qa-g">
            <div className="field">
              <label htmlFor="cli-qa-name">Razón social<span className="req" aria-hidden="true">*</span></label>
              <input className="input" id="cli-qa-name" ref={inNombre} maxLength={120} autoComplete="off" value={nombre} onChange={(e) => setNombre(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="cli-qa-rut">RUT<span className="req" aria-hidden="true">*</span></label>
              <input className="input" id="cli-qa-rut" ref={inRut} maxLength={12} autoComplete="off" placeholder="Ej: 76.123.456-7" value={rut} onChange={(e) => setRut(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="cli-qa-lista">Lista de precios</label>
              <select className="select" id="cli-qa-lista" value={lista} onChange={(e) => setLista(e.target.value)}>
                {listas.map((l) => (
                  <option key={l.id} value={String(l.id)}>{listaEtiqueta(l.id, l.nombre)}</option>
                ))}
              </select>
            </div>
          </div>
          <p className="err" id="cli-qa-e" role="alert" hidden={!mensajeQa}>{mensajeQa}</p>
          <div className="qa-a">
            <button
              className="btn sec sm"
              type="button"
              id="cli-qa-cancel"
              onClick={() => {
                setQaAbierto(false);
                setErrorQa("");
                alDescartarErroresPendientes?.();
                abrirQa.current?.focus();
              }}
            >
              Cancelar
            </button>
            <button className="btn pri sm" type="button" id="cli-qa-ok" onClick={agregar}>Agregar y asociar</button>
          </div>
        </div>
      </div>
    </>
  );
}
