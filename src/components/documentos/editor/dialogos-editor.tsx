"use client";

import { DocumentoHoja } from "@/components/documentos/documento-hoja";
import { DialogoDlg, DlgCuerpo, DlgPie } from "@/components/ui/dialogo-dlg";
import { Icono } from "@/components/ui/icons";
import { esAvisoDeStock } from "@/lib/cotizacion-editor";
import type { DocumentoImprimible } from "@/lib/documento-imprimible";
import { formatCLP } from "@/lib/format";

const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export interface LineaConAviso {
  /** Posición visible de la línea en este momento. */
  numero: number;
  codigo: string;
  descripcion: string;
  motivos: string[];
}

/** "Revisa antes de guardar" (`#nc-warn`, 440 px): lo que no bloquea pero conviene mirar. Foco inicial en "Revisar". */
export function AvisoRevisaDlg({
  lineas, alCerrar, alRevisar, alGuardarIgual,
}: {
  /** null = cerrada. */
  lineas: LineaConAviso[] | null;
  alCerrar: () => void;
  alRevisar: () => void;
  alGuardarIgual: () => void;
}) {
  const n = lineas?.length ?? 0;
  return (
    <DialogoDlg id="nc-warn" idTitulo="nc-warn-t" ancho="w3" abierto={lineas !== null} alCerrar={alCerrar} cerrarAlTocarFondo autoFocus="#nc-warn-fix">
      <DlgCuerpo estilo={{ padding: "26px 24px 8px" }}>
        <div className="fu-ic" aria-hidden="true"><Icono nombre="alerta" /></div>
        <h2 className="ask-t" id="nc-warn-t">Revisa antes de guardar</h2>
        <p className="ask-p" id="nc-warn-p">{(n === 1 ? "Hay 1 línea" : `Hay ${n} líneas`)} con detalles. Puedes guardar igual o volver a revisarlas.</p>
        <ul className="warn-l" id="nc-warn-l">
          {lineas?.map((x) => (
            <li key={x.numero}>
              <b>Línea {x.numero} · {x.codigo}</b>
              {x.descripcion && x.descripcion !== x.codigo && <span>{x.descripcion}</span>}
              <em>{x.motivos.map(mayuscula).join(" · ")}</em>
            </li>
          ))}
        </ul>
        {lineas?.some((x) => x.motivos.some(esAvisoDeStock)) && (
          <p className="warn-note" id="nc-warn-n">Bodega no podrá despachar lo que falta hasta que llegue stock.</p>
        )}
      </DlgCuerpo>
      <DlgPie sinBorde crudo>
        <div className="grp">
          <button type="button" className="btn sec" id="nc-warn-fix" onClick={alRevisar}>Revisar</button>
          <button type="button" className="btn pri" id="nc-warn-go" onClick={alGuardarIgual}>Guardar igual</button>
        </div>
      </DlgPie>
    </DialogoDlg>
  );
}

export interface DatosGuardada {
  folio: number;
  cliente: string;
  proyecto: string;
  total: number;
}

/**
 * "Listo, cotización N guardada" (`#nc-ok`, 440 px). Cerrarla (X no tiene; Escape sí) equivale a "Ver cotizaciones".
 * Foco inicial en "Hacer otra".
 */
export function GuardadaDlg({
  datos, alDescargar, alVerCotizaciones, alHacerOtra,
}: {
  datos: DatosGuardada | null;
  alDescargar: () => void;
  alVerCotizaciones: () => void;
  alHacerOtra: () => void;
}) {
  return (
    <DialogoDlg id="nc-ok" idTitulo="nc-ok-t" ancho="w3" abierto={datos !== null} alCerrar={alVerCotizaciones} autoFocus="#nc-ok-new">
      <DlgCuerpo estilo={{ padding: "26px 24px 8px" }}>
        <div className="ok-ic" aria-hidden="true"><Icono nombre="check" /></div>
        <h2 className="ask-t" id="nc-ok-t">{datos ? `Listo, cotización ${datos.folio} guardada` : ""}</h2>
        <p className="ask-p" id="nc-ok-p">Quedó en estado Pendiente. ¿Quieres hacer otra o ver las que ya creaste?</p>
        <div className="ok-sum">
          <span id="nc-ok-c">{datos ? `${datos.cliente} · ${datos.proyecto}` : ""}</span>
          <b className="num" id="nc-ok-tot">{datos ? formatCLP(datos.total) : ""}</b>
        </div>
      </DlgCuerpo>
      <DlgPie sinBorde crudo>
        <button type="button" className="btn sec" id="nc-ok-pdf" onClick={alDescargar}><Icono nombre="descargar" />Descargar PDF</button>
        <div className="grp">
          <button type="button" className="btn sec" id="nc-ok-list" onClick={alVerCotizaciones}>Ver cotizaciones</button>
          <button type="button" className="btn pri" id="nc-ok-new" onClick={alHacerOtra}><Icono nombre="mas" />Hacer otra</button>
        </div>
      </DlgPie>
    </DialogoDlg>
  );
}

/** "Vista previa" (`#nc-vdlg`, 940 px): la misma hoja del documento guardado, con "Seguir editando". */
export function VistaPreviaDlg({ documento, alCerrar }: { documento: DocumentoImprimible | null; alCerrar: () => void }) {
  return (
    <DialogoDlg
      id="nc-vdlg"
      idTitulo="nc-vdlg-t"
      ancho="w2"
      estilo={{ width: "min(940px,calc(100vw - 32px))" }}
      abierto={documento !== null}
      alCerrar={alCerrar}
      titulo="Vista previa"
      etiquetaCerrar="Cerrar vista previa"
      cerrarAlTocarFondo
    >
      <DlgCuerpo clase="vbody">
        <div id="nc-v-doc">{documento && <DocumentoHoja documento={documento} />}</div>
      </DlgCuerpo>
      {/* Como la demo: la nota y el botón son hermanos directos del pie (sin `.grp`), así en móvil el botón ocupa todo el ancho. */}
      <DlgPie crudo>
        <span className="muted">Así se verá el documento al guardarlo.</span>
        <button type="button" className="btn pri" onClick={alCerrar}>Seguir editando</button>
      </DlgPie>
    </DialogoDlg>
  );
}
