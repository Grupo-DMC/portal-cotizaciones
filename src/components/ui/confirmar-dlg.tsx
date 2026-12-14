"use client";

import { useId } from "react";
import { DialogoDlg, DlgCuerpo, DlgPie } from "./dialogo-dlg";

/**
 * Confirmación del prototipo (`dialog.dlg.w3`: `h2.ask-t`, `p.ask-p`, Cancelar + botón de acción), con el foco inicial
 * en el botón de acción; Escape, Cancelar y el fondo cierran. Debe ir dentro de un ámbito de la hoja (`#p-cli`, `#p-docs`…; ver `DialogoDlg`).
 * `pendiente` deshabilita el botón de acción mientras corre la operación (evita el doble clic).
 */
export function ConfirmarDlg({
  abierto, titulo, texto, etiqueta, variante = "danger", alConfirmar, alCerrar, pendiente = false, id,
}: {
  abierto: boolean;
  titulo: string;
  texto: string;
  /** Texto del botón de acción ("Desactivar"). */
  etiqueta: string;
  /** Color del botón de acción: `danger` rojo (desactivar, eliminar), `ok` verde #1B7A4E (reactivar), `pri` morado. */
  variante?: "danger" | "ok" | "pri";
  alConfirmar: () => void;
  alCerrar: () => void;
  pendiente?: boolean;
  id?: string;
}) {
  const idTitulo = useId();
  return (
    <DialogoDlg id={id} abierto={abierto} ancho="w3" alCerrar={alCerrar} cerrarAlTocarFondo idTitulo={idTitulo} autoFocus="[data-accion]">
      <DlgCuerpo estilo={{ padding: "24px 24px 8px" }}>
        <h2 className="ask-t" id={idTitulo}>{titulo}</h2>
        <p className="ask-p">{texto}</p>
      </DlgCuerpo>
      <DlgPie sinBorde>
        <button type="button" className="btn sec" onClick={alCerrar}>Cancelar</button>
        <button type="button" className={`btn ${variante}`} data-accion disabled={pendiente} aria-busy={pendiente || undefined} onClick={alConfirmar}>
          {etiqueta}
        </button>
      </DlgPie>
    </DialogoDlg>
  );
}
