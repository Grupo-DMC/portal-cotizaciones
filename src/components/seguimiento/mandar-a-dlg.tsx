"use client";

import { useState, type FormEvent } from "react";
import {
  armarPasos, AccionesSeguimiento, claseConfirmar, ejecutarSeguimiento, notasDe, NotasPorAccion, TarjetaDocumento, textoConfirmar,
  type NotasAccion, type ResultadoError, type ResultadoOk,
} from "@/components/seguimiento/acciones-seguimiento";
import { DialogoDlg, DlgCuerpo, DlgPie } from "@/components/ui/dialogo-dlg";
import { alternarEleccion, COMBINABLES, type AccionId, type PasoAccion } from "@/lib/estados";

/** El documento recién aprobado (siempre en estado Aprobada). */
export interface DocumentoMandar {
  id: number;
  folio: number;
  cliente: string;
  /** Proyecto y fecha, o "para el cliente final". */
  detalle: string;
  /** Lo que muestra la tarjeta (neto en el listado, con IVA en el Inicio). */
  monto: number;
}

/**
 * "Cotización aprobada · ¿A dónde la mandamos?": salta justo después de confirmar Aprobado (en el modal del Inicio y en
 * "Actualizar estado"). La tarjeta del documento y las dos opciones del catálogo, Mandar a despacho y Mandar a facturar,
 * casillas que se pueden marcar juntas, cada una con su propia nota. "Ahora no", Escape y la X cierran sin hacer nada (la
 * cotización queda Aprobada); el fondo no cierra. Ejecuta con `ejecutarSeguimiento` y le devuelve el resultado a quien la abrió
 * (`alTerminar`, con los pasos hechos; `alFallar` si el servidor respondió con error, por si trae la lista al día). Debe ir dentro
 * de `div.page#p-docs` (o de un contenedor con ese id, como en el Inicio): de ahí salen los estilos de `.dlg` y `.st-*`.
 */
export function MandarADlg({
  documento, alCerrar, alTerminar, alFallar,
}: {
  documento: DocumentoMandar | null;
  /** "Ahora no", Escape o la X. */
  alCerrar: () => void;
  /** Se mandó bien: el resultado del servidor y los pasos ejecutados. La ventana la cierra el dueño. */
  alTerminar: (r: ResultadoOk, pasos: PasoAccion[]) => void;
  alFallar?: (r: ResultadoError) => void;
}) {
  const [elegidas, setElegidas] = useState<AccionId[]>([]);
  const [notas, setNotas] = useState<NotasAccion>({});
  const [error, setError] = useState("");
  const [pendiente, setPendiente] = useState(false);

  function limpiar() {
    setError("");
    setElegidas([]);
    setNotas({});
  }

  function cerrar() {
    if (pendiente) return;
    limpiar();
    alCerrar();
  }

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!documento || pendiente) return;
    if (elegidas.length === 0) {
      setError("Selecciona al menos una opción.");
      e.currentTarget.querySelector<HTMLInputElement>('input[name="mandar"]:not(:disabled)')?.focus();
      return;
    }
    const pasos = armarPasos(elegidas, notas);
    setPendiente(true);
    const r = await ejecutarSeguimiento(documento.id, pasos);
    setPendiente(false);
    if ("error" in r) {
      setError(r.error);
      alFallar?.(r);
      return;
    }
    limpiar();
    alTerminar(r, pasos);
  }

  return (
    <DialogoDlg
      id="mandar-dlg"
      abierto={documento !== null}
      alCerrar={cerrar}
      ancho="w5"
      titulo="Cotización aprobada · ¿A dónde la mandamos?"
      etiquetaCerrar="Cerrar sin mandar"
      autoFocus='input[name="mandar"]:not(:disabled)'
      alEnviar={enviar}
      idFormulario="mandar-form"
    >
      {documento && (
        <>
          <DlgCuerpo clase="st-form" estilo={{ paddingTop: 24 }}>
            <TarjetaDocumento id="mandar-card" folio={documento.folio} cliente={documento.cliente} detalle={documento.detalle} monto={documento.monto} estado="A" />
            <fieldset className="st-set" aria-describedby="mandar-err">
              <legend>Mandar a</legend>
              <AccionesSeguimiento
                estado="A"
                variante="tarjetas"
                nombre="mandar"
                soloIds={COMBINABLES}
                elegidas={elegidas}
                deshabilitado={pendiente}
                alElegir={(id) => {
                  const siguientes = alternarEleccion("A", elegidas, id);
                  setElegidas(siguientes);
                  setNotas((n) => notasDe(n, siguientes));
                  setError("");
                }}
              />
              <p className="err" id="mandar-err" hidden={!error} role="alert">{error}</p>
            </fieldset>
            <NotasPorAccion
              ids={elegidas}
              notas={notas}
              alCambiar={(id, texto) => setNotas((n) => ({ ...n, [id]: texto }))}
              idBase="mandar-nota"
              className="input"
              clase="sep"
            />
          </DlgCuerpo>
          <DlgPie nota={elegidas.length === 0 ? <span className="req-note">Selecciona al menos una opción.</span> : undefined}>
            <button type="button" className="btn sec" onClick={cerrar} disabled={pendiente}>Ahora no</button>
            <button
              type="submit"
              className={`btn ${claseConfirmar(elegidas)}`}
              disabled={pendiente || elegidas.length === 0}
              aria-busy={pendiente || undefined}
            >
              {elegidas.length === 0 ? "Mandar" : textoConfirmar(elegidas)}
            </button>
          </DlgPie>
        </>
      )}
    </DialogoDlg>
  );
}
