"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
import { useAviso } from "@/components/ui/avisos";
import { Icono } from "@/components/ui/icons";
import { EstadoPill } from "@/components/ui/server";
import { formatCLP } from "@/lib/format";
import { href } from "@/lib/urls";
import type { FilaReciente, FiltroRecientes } from "@/server/data/types";

const FILTROS: [FiltroRecientes, string][] = [
  ["todos", "Todos"], ["P", "Pendientes"], ["E", "Enviadas"], ["A", "Aprobadas"], ["PD", "Por despachar"], ["PF", "Por facturar"],
];
/** Bajo este ancho del contenedor la tabla pasa a tarjetas (igual que el prototipo). */
const ANCHO_TABLA = 690;

/** "2026-12-04" → "04/12/26" */
const fechaCorta = (f: string) => `${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(2, 4)}`;

export function DocumentosRecientes({ filas, verListado }: { filas: Record<FiltroRecientes, FilaReciente[]>; verListado: boolean }) {
  const [filtro, setFiltro] = useState<FiltroRecientes>("todos");
  const [tarjetas, setTarjetas] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const avisar = useAviso();

  useLayoutEffect(() => {
    const el = caja.current;
    if (!el) return;
    const medir = () => { if (el.clientWidth) setTarjetas(el.clientWidth < ANCHO_TABLA); };
    medir();
    const observador = new ResizeObserver(() => requestAnimationFrame(medir));
    observador.observe(el);
    return () => observador.disconnect();
  }, []);

  /** Abre el listado en el mes del documento y su vista, como `reveal` + `openDoc` del prototipo. */
  const ver = (d: FilaReciente) =>
    router.push(href("/documentos", { anio: Number(d.fecha.slice(0, 4)), mes: Number(d.fecha.slice(5, 7)), ver: d.id }));

  function descargar(d: FilaReciente) {
    const a = document.createElement("a");
    a.href = `/api/documentos/${d.id}/pdf`;
    a.download = "";
    a.click();
    avisar(`Preparando el documento ${d.folio}…`);
  }

  const lista = filas[filtro];

  // Los roles explícitos conservan la semántica de tabla cuando el CSS la muestra como tarjetas.
  return (
    <section className="panel flush" aria-labelledby="ini-docs-t">
      <div className="panel-head">
        <h2 id="ini-docs-t">Documentos recientes</h2>
        <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
          <div className="filters" role="group" aria-label="Filtrar por estado">
            {FILTROS.map(([clave, nombre]) => (
              <button key={clave} type="button" aria-pressed={filtro === clave} onClick={() => setFiltro(clave)}>{nombre}</button>
            ))}
          </div>
          {verListado && <Link className="link-sm" href="/documentos">Ver listado completo →</Link>}
        </div>
      </div>
      <div className={tarjetas ? "table-wrap cards" : "table-wrap"} ref={caja}>
        <table role="table" aria-labelledby="ini-docs-t">
          <thead className="nosort" role="rowgroup">
            <tr role="row">
              <th role="columnheader" scope="col">Folio</th>
              <th role="columnheader" scope="col">Fecha</th>
              <th role="columnheader" scope="col">Cliente y proyecto</th>
              <th role="columnheader" scope="col">Vendedor</th>
              <th role="columnheader" scope="col" className="r">Total neto</th>
              <th role="columnheader" scope="col">Estado</th>
              <th role="columnheader" scope="col" className="r"><span className="sr">Acciones</span></th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            {lista.length === 0 && (
              <tr role="row">
                <td role="cell" colSpan={7} className="full" data-label="">
                  <div className="empty"><b>Sin documentos</b>No hay documentos en este estado.</div>
                </td>
              </tr>
            )}
            {lista.map((d) => (
              <tr key={d.id} role="row">
                <td role="cell" className="num" data-label="Folio">
                  {verListado ? <button type="button" className="lnkf" onClick={() => ver(d)}>{d.folio}</button> : <b>{d.folio}</b>}
                </td>
                <td role="cell" className="num muted" data-label="Fecha">{fechaCorta(d.fecha)}</td>
                <td role="cell" className="cli full" data-label="Cliente y proyecto">
                  <b>{d.clienteFinal && <span className="cons-tag">Constructora</span>}{d.razonSocial}</b>
                  <span>{d.proyecto}{d.clienteFinal && ` · para ${d.clienteFinal}`}</span>
                </td>
                <td role="cell" className="muted" data-label="Vendedor">{d.vendedor}</td>
                <td role="cell" className="num r" data-label="Total neto"><b>{formatCLP(d.neto)}</b></td>
                <td role="cell" data-label="Estado">
                  <EstadoPill codigo={d.estado} />
                  {d.diasPendiente !== null && (
                    <span className="fu-chip" title={`Sin seguimiento hace ${d.diasPendiente} días`}>{d.diasPendiente} d</span>
                  )}
                </td>
                <td role="cell" className="r" data-label="">
                  <button type="button" className="btn-pdf" aria-label={`Descargar PDF del folio ${d.folio}`} onClick={() => descargar(d)}>
                    <Icono nombre="descargar" />PDF
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
