"use client";

import { DocumentoHoja } from "@/components/documentos/documento-hoja";
import { DialogoDlg, DlgCuerpo, DlgPie } from "@/components/ui/dialogo-dlg";
import { Icono } from "@/components/ui/icons";
import { EstadoPill } from "@/components/ui/server";
import { formatFechaCorta } from "@/lib/format";
import type { MovimientoVista, VistaDocumento } from "@/lib/vista-documento";

/** Como `toLocaleDateString('es-CL') + ' ' + toLocaleTimeString('es-CL', {hour:'2-digit', minute:'2-digit'})` de la demo. */
function fechaHora(cuando: string) {
  const d = new Date(cuando);
  return `${d.toLocaleDateString("es-CL")} ${d.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" })}`;
}

/** `histHTML` de la demo: línea de tiempo con el punto de lo más nuevo en morado y "Creada" al final. */
function Seguimiento({ movimientos, creada }: { movimientos: MovimientoVista[]; creada: VistaDocumento["creada"] }) {
  return (
    <section className="fu-hist">
      <h3>Seguimiento</h3>
      <ol>
        {movimientos.map((m, i) => (
          <li key={i}>
            <div>
              <b>{m.que}</b>
              <small>{m.quien} · {fechaHora(m.cuando)}</small>
              {m.nota && <q>{m.nota}</q>}
            </div>
          </li>
        ))}
        <li>
          <div>
            <b>Creada</b>
            <small>{creada.quien} · {formatFechaCorta(creada.fecha)}{creada.nota ? ` · ${creada.nota}` : ""}</small>
          </div>
        </li>
      </ol>
    </section>
  );
}

/**
 * Ventana "Vista documento · Folio N" (940 px): la hoja del documento sobre el fondo gris y, debajo, el seguimiento.
 * Va dentro de `#p-docs` (ver `DialogoDlg`). Se cierra con la X, "Cerrar", Escape o el fondo.
 */
export function VistaDocumentoDlg({
  vista, alCerrar, alDescargar,
}: {
  vista: VistaDocumento | null;
  alCerrar: () => void;
  alDescargar: (v: VistaDocumento) => void;
}) {
  return (
    <DialogoDlg
      id="docs-vdlg"
      abierto={vista !== null}
      alCerrar={alCerrar}
      ancho="w2"
      estilo={{ width: "min(940px,calc(100vw - 32px))" }}
      titulo={vista ? `Vista documento · Folio ${vista.folio}` : ""}
      juntoAlTitulo={vista && <span id="docs-v-state"><EstadoPill codigo={vista.estado} /></span>}
      etiquetaCerrar="Cerrar vista"
      cerrarAlTocarFondo
    >
      {vista && (
        <>
          <DlgCuerpo clase="vbody">
            <div id="docs-v-doc">
              <DocumentoHoja documento={vista.documento} />
              <Seguimiento movimientos={vista.movimientos} creada={vista.creada} />
            </div>
          </DlgCuerpo>
          <DlgPie crudo>
            <button type="button" className="btn sec" id="docs-v-dl" onClick={() => alDescargar(vista)}>
              <Icono nombre="descargar" />Descargar PDF
            </button>
            <button type="button" className="btn pri" onClick={alCerrar}>Cerrar</button>
          </DlgPie>
        </>
      )}
    </DialogoDlg>
  );
}
