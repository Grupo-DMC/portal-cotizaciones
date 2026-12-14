"use client";

import { useState, type FormEvent } from "react";
import { armarPasos, AccionesSeguimiento, notasDe, NotasPorAccion, TarjetaDocumento, type NotasAccion } from "@/components/seguimiento/acciones-seguimiento";
import { DialogoDlg, DlgCuerpo, DlgPie } from "@/components/ui/dialogo-dlg";
import { alternarEleccion, estaCerrado, TEXTO_CERRADO, type AccionId, type EstadoCodigo, type PasoAccion } from "@/lib/estados";
import { formatFechaCorta } from "@/lib/format";

/** Lo que la ventana necesita del documento (sale de la fila del listado). */
export interface DocumentoEstado {
  id: number;
  folio: number;
  razonSocial: string;
  proyecto: string;
  fecha: string;
  neto: number;
  estado: EstadoCodigo;
}

/**
 * "Actualizar estado" (600 px): tarjeta del documento y las acciones de seguimiento del catálogo (`accionesDe(estado, "estado")`:
 * las mismas del modal del Inicio) en dos columnas, ninguna elegida de antemano, y la nota de cada acción elegida. Las que
 * llevan al estado actual salen con "Actual" y las que aún no corresponden, deshabilitadas con su ayuda. Un documento cerrado
 * no tiene acciones. Con la cotización Aprobada se pueden elegir juntas Mandar a despacho y Mandar a facturar, cada una con
 * su propia nota. `alGuardar` recibe los pasos (acción y nota) y devuelve el error del servidor, o null si salió bien (entonces
 * el dueño la cierra). Escape y la X cierran sin guardar; el fondo no la cierra (como la demo).
 */
export function EstadoDocumentoDlg({
  documento, alCerrar, alGuardar,
}: {
  documento: DocumentoEstado | null;
  alCerrar: () => void;
  alGuardar: (d: DocumentoEstado, pasos: PasoAccion[]) => Promise<string | null>;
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

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!documento || pendiente || estaCerrado(documento.estado)) return;
    if (elegidas.length === 0) {
      setError("Selecciona una acción.");
      e.currentTarget.querySelector<HTMLInputElement>('input[name="docs-state"]:not(:disabled)')?.focus();
      return;
    }
    setPendiente(true);
    const fallo = await alGuardar(documento, armarPasos(elegidas, notas));
    setPendiente(false);
    if (fallo) setError(fallo);
    else limpiar();
  }

  function cerrar() {
    limpiar();
    alCerrar();
  }

  const cerrado = documento ? estaCerrado(documento.estado) : false;

  return (
    <DialogoDlg
      id="docs-sdlg"
      abierto={documento !== null}
      alCerrar={cerrar}
      ancho="w5"
      titulo="Actualizar estado"
      etiquetaCerrar="Cerrar sin guardar"
      autoFocus='input[name="docs-state"]:not(:disabled)'
      alEnviar={enviar}
      idFormulario="docs-sform"
    >
      {documento && (
        <>
          <DlgCuerpo clase="st-form" estilo={{ paddingTop: 24 }}>
            <TarjetaDocumento
              id="docs-s-card"
              folio={documento.folio}
              cliente={documento.razonSocial}
              detalle={`${documento.proyecto} · ${formatFechaCorta(documento.fecha)}`}
              monto={documento.neto}
              estado={documento.estado}
            />
            {cerrado ? (
              <p className="st-closed" id="docs-s-closed">{TEXTO_CERRADO}</p>
            ) : (
              <>
                <fieldset className="st-set" aria-describedby="docs-s-err">
                  <legend>Acción de seguimiento</legend>
                  <AccionesSeguimiento
                    estado={documento.estado}
                    variante="tarjetas"
                    nombre="docs-state"
                    elegidas={elegidas}
                    deshabilitado={pendiente}
                    alElegir={(id) => {
                      const siguientes = alternarEleccion(documento.estado, elegidas, id);
                      setElegidas(siguientes);
                      setNotas((n) => notasDe(n, siguientes));
                      setError("");
                    }}
                  />
                  <p className="err" id="docs-s-err" hidden={!error} role="alert">{error}</p>
                </fieldset>
                <NotasPorAccion
                  ids={elegidas}
                  notas={notas}
                  alCambiar={(id, texto) => setNotas((n) => ({ ...n, [id]: texto }))}
                  idBase="docs-s-note"
                  className="input"
                  clase="sep"
                />
              </>
            )}
          </DlgCuerpo>
          <DlgPie>
            {cerrado ? (
              <button type="button" className="btn sec" onClick={cerrar}>Cerrar</button>
            ) : (
              <>
                <button type="button" className="btn sec" onClick={cerrar}>Cancelar</button>
                <button type="submit" className="btn pri" disabled={pendiente} aria-busy={pendiente || undefined}>Actualizar estado</button>
              </>
            )}
          </DlgPie>
        </>
      )}
    </DialogoDlg>
  );
}
