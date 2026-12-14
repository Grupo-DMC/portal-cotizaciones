"use client";

import { useEffect, useLayoutEffect, useMemo, useOptimistic, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { EstadoDocumentoDlg, type DocumentoEstado } from "@/components/documentos/estado-documento-dlg";
import { VistaDocumentoDlg } from "@/components/documentos/vista-documento-dlg";
import { ejecutarSeguimiento, textoAvisoEstado, type ResultadoOk } from "@/components/seguimiento/acciones-seguimiento";
import { MandarADlg, type DocumentoMandar } from "@/components/seguimiento/mandar-a-dlg";
import { Buscador } from "@/components/ui/buscador";
import { useAviso } from "@/components/ui/avisos";
import { Combobox } from "@/components/ui/combobox";
import { Icono, type NombreIcono } from "@/components/ui/icons";
import { ConfirmarDlg } from "@/components/ui/confirmar-dlg";
import { EstadoPill } from "@/components/ui/server";
import { OFRECE_MANDAR, type PasoAccion } from "@/lib/estados";
import { formatCLP, formatFechaCorta, MESES } from "@/lib/format";
import { alternarOrden, parametrosOrden, type ColumnaOrden, type OrdenDocs } from "@/lib/listado-documentos";
import { href } from "@/lib/urls";
import type { VistaDocumento } from "@/lib/vista-documento";
import { eliminarDocumentoAction, vistaDocumentoAction } from "@/server/actions/documentos";
import { nombreTipoDocumento, TIPOS_DOCUMENTO, type EstadoCodigo, type TipoDocumento } from "@/server/data/types";

const BASE = "/documentos";
/** La tabla mide 1120 px como mínimo: con menos ancho se pinta como tarjetas (igual que la demo). */
const ANCHO_TABLA = 1120;
const FLASH_MS = 1800;
const RETRASO_BUSQUEDA = 220;

export interface FilaListado {
  id: number;
  folio: number;
  /** "YYYY-MM-DD". */
  fecha: string;
  tipo: TipoDocumento;
  razonSocial: string;
  /** Solo constructoras: el cliente para el que se cotiza. */
  clienteFinal: string;
  /** Nombre de la sucursal o "". */
  sucursal: string;
  proyecto: string;
  neto: number;
  estado: EstadoCodigo;
  ejecutivo: string;
  /** Días sin seguimiento si toca recordarlo (Pendiente o Aprobada, 3 días o más); null si no. */
  diasSinSeguimiento: number | null;
}

export interface FiltrosListado {
  /** null = "Todos los años". */
  anio: number | null;
  /** 1-12; null = "Todos los meses". */
  mes: number | null;
  /** null = "Todos los clientes" (incluye a los clientes finales). */
  cliente: number | null;
  /** "" = "Todos los tipos". */
  tipo: "" | TipoDocumento;
  q: string;
}

interface Posicion { filtros: FiltrosListado; orden: OrdenDocs; pagina: number }

const TODOS = "todos";
const nf = new Intl.NumberFormat("es-CL");

/** URL del listado para una posición (filtros, orden y página). `destacar` marca una fila al llegar. */
function urlListado(p: Posicion, destacar?: number) {
  return href(BASE, {
    anio: p.filtros.anio ?? TODOS,
    mes: p.filtros.mes ?? TODOS,
    cliente: p.filtros.cliente ?? undefined,
    tipo: p.filtros.tipo || undefined,
    q: p.filtros.q.trim() || undefined,
    ...parametrosOrden(p.orden),
    pagina: p.pagina > 1 ? p.pagina : undefined,
    destacar,
  });
}

/** Botón de ícono de una fila (`.ib.sm`, 32×32): botón, o enlace si lleva `href`. Su nombre accesible lleva el folio. */
function Accion({
  act, d, etiqueta, icono, peligro, onClick, href: destino,
}: {
  act: string;
  d: FilaListado;
  etiqueta: string;
  icono: NombreIcono;
  peligro?: boolean;
  onClick?: () => void;
  href?: string;
}) {
  const comunes = {
    className: peligro ? "ib sm warn" : "ib sm",
    "data-act": act,
    "data-f": d.folio,
    "aria-label": `${etiqueta} ${d.folio}`,
    title: etiqueta,
  };
  return destino ? (
    <Link {...comunes} href={destino}><Icono nombre={icono} /></Link>
  ) : (
    <button type="button" {...comunes} onClick={onClick}><Icono nombre={icono} /></button>
  );
}

const haceDias = (n: number) => (n === 0 ? "hoy" : n === 1 ? "hace 1 día" : `hace ${n} días`);

/**
 * Listado de documentos: filtros, tabla ordenable (tarjetas si no cabe), pie con paginación y las cuatro ventanas
 * (vista, actualizar estado, eliminar y el aviso de descarga). Debe ir dentro de `div.page#p-docs`.
 *
 * Filtros, orden y página viven en la URL y la página las resuelve en el servidor (`paginaDocumentos`). Aquí se
 * muestran al instante (`useOptimistic`) mientras llega la respuesta.
 *
 * Fila marcada: `destacado` (de `?destacar=ID`) es el documento que debe verse; la página ya saltó a su página y,
 * si los filtros lo ocultaban, los reemplazó. Aquí se hace parpadear la fila, se trae a la vista y la URL queda
 * con los filtros reales (sin `destacar` ni `ver`).
 */
export function ListadoDocumentos({
  filas, filtros, orden, pagina, paginas, total, totalNeto, desde, hasta, destacado,
  anios, clientes, verInicial, descargarId,
}: {
  filas: FilaListado[];
  filtros: FiltrosListado;
  orden: OrdenDocs;
  pagina: number;
  paginas: number;
  total: number;
  totalNeto: number;
  desde: number;
  hasta: number;
  destacado: number | null;
  anios: number[];
  clientes: { id: number; razonSocial: string }[];
  /** `?ver=ID`: la vista abierta al llegar (desde el Inicio). */
  verInicial: VistaDocumento | null;
  /** PDF que se descarga solo al llegar (se guardó una edición). */
  descargarId: number | null;
}) {
  const router = useRouter();
  const avisar = useAviso();
  const [, iniciar] = useTransition();
  const [posicion, setPosicion] = useOptimistic<Posicion>({ filtros, orden, pagina });
  const vivo = useRef(posicion);
  useLayoutEffect(() => {
    vivo.current = posicion;
  });

  /* ----------------------------------------------------------------- Búsqueda */
  const [q, setQ] = useState(filtros.q);
  const [qServidor, setQServidor] = useState(filtros.q);
  const [escribiendo, setEscribiendo] = useState(false);
  // Si la URL cambia el texto por su cuenta (p. ej. al mostrar una fila que la búsqueda ocultaba) y no se está escribiendo.
  if (qServidor !== filtros.q) {
    setQServidor(filtros.q);
    if (!escribiendo) setQ(filtros.q);
  }
  const temporizador = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(temporizador.current), []);

  /* ----------------------------------------------------------------- Navegación */
  /** Cambia la posición y la refleja en la URL. Un cambio de filtros u orden vuelve a la página 1. */
  function ir(cambios: { filtros?: Partial<FiltrosListado>; orden?: OrdenDocs; pagina?: number }, { destacar }: { destacar?: number } = {}) {
    clearTimeout(temporizador.current);
    const actual = vivo.current;
    const siguiente: Posicion = {
      filtros: { ...actual.filtros, q, ...cambios.filtros },
      orden: cambios.orden ?? actual.orden,
      pagina: cambios.pagina ?? 1,
    };
    iniciar(() => {
      setPosicion(siguiente);
      router.replace(urlListado(siguiente, destacar), { scroll: false });
    });
  }
  const cambiarFiltro = (f: Partial<FiltrosListado>) => ir({ filtros: f });

  function alEscribir(texto: string) {
    setQ(texto);
    clearTimeout(temporizador.current);
    temporizador.current = setTimeout(() => ir({ filtros: { q: texto } }), RETRASO_BUSQUEDA);
  }

  /** Muestra la fila aunque los filtros la oculten: la página lo resuelve y devuelve `destacado`. */
  const revelar = (id: number) => ir({ pagina: vivo.current.pagina }, { destacar: id });

  /* ------------------------------------------------------------- Tabla o tarjetas */
  const [tarjetas, setTarjetas] = useState(false);
  const envoltura = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = envoltura.current;
    if (!el) return;
    const medir = () => { if (el.clientWidth) setTarjetas(el.clientWidth < ANCHO_TABLA); };
    medir();
    const observador = new ResizeObserver(() => requestAnimationFrame(medir));
    observador.observe(el);
    return () => observador.disconnect();
  }, []);

  /* ----------------------------------------------------------- Fila marcada y URL */
  useEffect(() => {
    if (destacado == null) return;
    const fila = document.querySelector<HTMLElement>(`#docs-rows tr[data-id="${destacado}"]`);
    let t: ReturnType<typeof setTimeout> | undefined;
    if (fila) {
      fila.classList.remove("flash");
      void fila.offsetWidth; // reinicia la animación si ya estaba marcada
      fila.classList.add("flash");
      fila.scrollIntoView({ block: "nearest" });
      t = setTimeout(() => fila.classList.remove("flash"), FLASH_MS);
    }
    // La URL conserva lo que se ve (los filtros pueden haber cambiado) y pierde `destacar` y `ver`.
    const u = new URL(window.location.href);
    const real = urlListado({ filtros, orden, pagina });
    const nueva = new URL(real, window.location.origin);
    for (const k of ["destacar", "ver", "anio", "mes", "cliente", "tipo", "q", "orden", "dir", "pagina"]) u.searchParams.delete(k);
    nueva.searchParams.forEach((v, k) => u.searchParams.set(k, v));
    window.history.replaceState(null, "", u.pathname + u.search);
    return () => clearTimeout(t);
    // `filas` cambia en cada respuesta del servidor: así la marca se repite si se actúa dos veces sobre la misma fila.
  }, [destacado, filas, filtros, orden, pagina]);

  // Si el servidor ajustó la página (p. ej. se eliminó la última fila de la última página), la URL deja de decir una página que no existe.
  useEffect(() => {
    const u = new URL(window.location.href);
    const enUrl = u.searchParams.get("pagina");
    if (enUrl == null) return;
    const esperada = pagina > 1 ? String(pagina) : null;
    if (enUrl === esperada) return;
    if (esperada) u.searchParams.set("pagina", esperada);
    else u.searchParams.delete("pagina");
    window.history.replaceState(null, "", u.pathname + u.search);
  }, [pagina, filas]);

  /* -------------------------------------------------------------- Descarga de PDF */
  const descargado = useRef<number | null>(null);
  function descargar(id: number, folio: number) {
    const a = document.createElement("a");
    a.href = `/api/documentos/${id}/pdf`;
    a.download = "";
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    a.remove();
    avisar(`Preparando el documento ${folio}…`);
  }
  useEffect(() => {
    // La edición recién guardada baja su PDF (una vez: el aviso de la URL limpia `descargar`).
    if (descargarId == null || descargado.current === descargarId) return;
    descargado.current = descargarId;
    const a = document.createElement("a");
    a.href = `/api/documentos/${descargarId}/pdf`;
    a.download = "";
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }, [descargarId]);

  /* -------------------------------------------------------------------- Ventanas */
  const [vista, setVista] = useState<VistaDocumento | null>(verInicial);
  const [verVisto, setVerVisto] = useState(verInicial);
  if (verVisto !== verInicial) {
    setVerVisto(verInicial);
    if (verInicial) setVista(verInicial);
  }
  const [estadoDe, setEstadoDe] = useState<DocumentoEstado | null>(null);
  const [mandarA, setMandarA] = useState<DocumentoMandar | null>(null);
  const [eliminarDe, setEliminarDe] = useState<FilaListado | null>(null);
  const [eliminando, setEliminando] = useState(false);
  const abriendo = useRef(false);

  async function abrirVista(id: number) {
    if (abriendo.current) return;
    abriendo.current = true;
    try {
      const v = await vistaDocumentoAction(id);
      if (v) setVista(v);
      else {
        avisar("El documento no existe o fue eliminado.");
        router.refresh();
      }
    } catch {
      avisar("No se pudo abrir el documento.");
    } finally {
      abriendo.current = false;
    }
  }

  async function guardarEstado(d: DocumentoEstado, pasos: PasoAccion[]): Promise<string | null> {
    const r = await ejecutarSeguimiento(d.id, pasos);
    if ("error" in r) return r.error;
    const ids = pasos.map((p) => p.accion);
    setEstadoDe(null);
    avisar(textoAvisoEstado(ids, r));
    if (OFRECE_MANDAR && ids.length === 1 && ids[0] === "aprobar" && r.estado === "A") {
      // Recién aprobada: salta de inmediato "¿A dónde la mandamos?". La fila se revela cuando ese diálogo se cierra.
      setMandarA({ id: d.id, folio: d.folio, cliente: d.razonSocial, detalle: `${d.proyecto} · ${formatFechaCorta(d.fecha)}`, monto: d.neto });
    } else {
      revelar(d.id);
    }
    return null;
  }

  /** "Ahora no", Escape o la X: la cotización queda Aprobada. */
  function cerrarMandar() {
    const id = mandarA?.id;
    setMandarA(null);
    if (id !== undefined) revelar(id);
  }

  function mandado(r: ResultadoOk, pasos: PasoAccion[]) {
    const id = mandarA?.id;
    setMandarA(null);
    avisar(textoAvisoEstado(pasos.map((p) => p.accion), r));
    if (id !== undefined) revelar(id);
  }

  async function eliminar() {
    if (!eliminarDe || eliminando) return;
    setEliminando(true);
    try {
      const r = await eliminarDocumentoAction(eliminarDe.id);
      setEliminarDe(null);
      avisar("error" in r ? r.error : `Documento ${r.folio} eliminado`);
      // El servidor ya recargó el listado (ajusta la página si quedó fuera de rango).
    } catch {
      avisar("No se pudo eliminar el documento.");
    } finally {
      setEliminando(false);
    }
  }

  /* --------------------------------------------------------------------- Opciones */
  const opcionesAnio = useMemo(() => [{ value: "", label: "Todos los años" }, ...anios.map((a) => ({ value: String(a), label: String(a) }))], [anios]);
  const opcionesMes = useMemo(() => [{ value: "", label: "Todos los meses" }, ...MESES.map((m, i) => ({ value: String(i + 1), label: m }))], []);
  const opcionesCliente = useMemo(() => [{ value: 0, label: "Todos los clientes" }, ...clientes.map((c) => ({ value: c.id, label: c.razonSocial }))], [clientes]);
  const opcionesTipo = useMemo(() => [{ value: "", label: "Todos los tipos" }, ...TIPOS_DOCUMENTO.map((t) => ({ value: t.codigo as string, label: t.nombre }))], []);

  const f = posicion.filtros;
  const columnaOrdenable = (col: ColumnaOrden, titulo: string, clase?: string) => {
    const activa = posicion.orden.col === col;
    return (
      <th role="columnheader" scope="col" className={clase} aria-sort={activa ? (posicion.orden.dir === "asc" ? "ascending" : "descending") : "none"}>
        <button type="button" className="th-btn" onClick={() => ir({ orden: alternarOrden(vivo.current.orden, col) })}>{titulo}</button>
      </th>
    );
  };
  const pasarPagina = (n: number) => ir({ pagina: n });

  return (
    <>
      <section className="panel flush" aria-label="Listado de documentos">
        <div className="dtools" role="search">
          <div className="field">
            <label htmlFor="docs-year">Año</label>
            <Combobox<string>
              id="docs-year"
              options={opcionesAnio}
              value={f.anio === null ? "" : String(f.anio)}
              onChange={(v) => cambiarFiltro({ anio: v ? Number(v) : null })}
              abrirAlEnfocar
              valorVacio=""
            />
          </div>
          <div className="field">
            <label htmlFor="docs-month">Mes</label>
            <Combobox<string>
              id="docs-month"
              options={opcionesMes}
              value={f.mes === null ? "" : String(f.mes)}
              onChange={(v) => cambiarFiltro({ mes: v ? Number(v) : null })}
              abrirAlEnfocar
              valorVacio=""
            />
          </div>
          <div className="field">
            <label htmlFor="docs-client">Cliente</label>
            <Combobox<number>
              id="docs-client"
              options={opcionesCliente}
              value={f.cliente ?? 0}
              onChange={(v) => cambiarFiltro({ cliente: v ? v : null })}
              abrirAlEnfocar
              valorVacio={0}
            />
          </div>
          <div className="field">
            <label htmlFor="docs-tipo">Tipo de documento</label>
            <Combobox<string>
              id="docs-tipo"
              options={opcionesTipo}
              value={f.tipo}
              onChange={(v) => cambiarFiltro({ tipo: (v ?? "") as FiltrosListado["tipo"] })}
              abrirAlEnfocar
              valorVacio=""
            />
          </div>
          <Buscador
            id="docs-q"
            className="wide"
            etiqueta="Buscar"
            placeholder="Folio, cliente o proyecto…"
            value={q}
            maxLength={80}
            onFocus={() => setEscribiendo(true)}
            onBlur={() => setEscribiendo(false)}
            onChange={(e) => alEscribir(e.target.value)}
          />
        </div>

        <div className={tarjetas ? "table-wrap cards" : "table-wrap"} ref={envoltura}>
          <table role="table" style={{ minWidth: ANCHO_TABLA }}>
            <caption className="sr">Documentos</caption>
            <thead role="rowgroup">
              <tr role="row">
                {columnaOrdenable("folio", "Folio")}
                {columnaOrdenable("fecha", "Fecha")}
                {columnaOrdenable("cliente", "Razón social")}
                <th role="columnheader" scope="col">Proyecto</th>
                {columnaOrdenable("total", "Total neto", "r")}
                <th role="columnheader" scope="col">Estado</th>
                <th role="columnheader" scope="col">Ejecutivo</th>
                <th role="columnheader" scope="col" className="r">Funciones</th>
              </tr>
            </thead>
            <tbody role="rowgroup" id="docs-rows">
              {filas.length === 0 && (
                <tr role="row">
                  <td role="cell" colSpan={8} className="full" data-label="">
                    <div className="empty"><b>Sin documentos</b>Prueba con otro mes, cliente o búsqueda.</div>
                  </td>
                </tr>
              )}
              {filas.map((d) => (
                <tr
                  key={d.id}
                  role="row"
                  data-id={d.id}
                  data-f={d.folio}
                  onClick={(e) => {
                    if ((e.target as Element).closest("a, button")) return;
                    void abrirVista(d.id);
                  }}
                >
                  <td role="cell" className="num" data-label="Folio"><b>{d.folio}</b></td>
                  <td role="cell" className="num" data-label="Fecha">{formatFechaCorta(d.fecha)}</td>
                  <td role="cell" className="full" data-label="Razón social">
                    {d.clienteFinal && <span className="cons-tag">Constructora</span>}
                    {d.razonSocial}
                    {d.clienteFinal && (
                      <span className="s2">Para <b>{d.clienteFinal}</b>{d.sucursal ? ` · ${d.sucursal}` : ""}</span>
                    )}
                  </td>
                  <td role="cell" className="proj" data-label="Proyecto">{d.proyecto}</td>
                  <td role="cell" className="r num money tot" data-label="Total neto">{formatCLP(d.neto)}</td>
                  <td role="cell" data-label="Estado">
                    <EstadoPill codigo={d.estado} />
                    {d.diasSinSeguimiento != null && (
                      <span className="fu-chip" title={`Sin seguimiento ${haceDias(d.diasSinSeguimiento)}`}>{d.diasSinSeguimiento} d</span>
                    )}
                  </td>
                  <td role="cell" data-label="Ejecutivo" title={d.ejecutivo}>{d.ejecutivo.split(" ")[0]}</td>
                  <td role="cell" className="r full" data-label="">
                    <div className="acts">
                      <Accion act="view" d={d} etiqueta="Ver documento" icono="ojo" onClick={() => void abrirVista(d.id)} />
                      <Accion act="dl" d={d} etiqueta="Descargar documento" icono="descargar" onClick={() => descargar(d.id, d.folio)} />
                      <Accion act="edit" d={d} etiqueta="Editar documento" icono="editar" href={href("/documentos/cotizacion", { editar: d.id })} />
                      <Accion act="dup" d={d} etiqueta="Duplicar documento" icono="duplicar" href={href("/documentos/cotizacion", { clonar: d.id })} />
                      <Accion
                        act="state"
                        d={d}
                        etiqueta="Actualizar estado del documento"
                        icono="actualizar"
                        onClick={() => setEstadoDe({ id: d.id, folio: d.folio, razonSocial: d.razonSocial, proyecto: d.proyecto, fecha: d.fecha, neto: d.neto, estado: d.estado })}
                      />
                      <Accion act="del" d={d} etiqueta="Eliminar documento" icono="eliminar" peligro onClick={() => setEliminarDe(d)} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="tfoot">
          <span id="docs-count" aria-live="polite">
            {total > 0
              ? `Mostrando ${desde}–${hasta} de ${nf.format(total)} ${total === 1 ? "documento" : "documentos"} · Total neto ${formatCLP(totalNeto)}`
              : "Sin documentos"}
          </span>
          <span className="pager">
            <button type="button" className="btn sec" id="docs-prev" disabled={posicion.pagina <= 1} onClick={() => pasarPagina(posicion.pagina - 1)}>Anterior</button>
            <span><b id="docs-pg">{posicion.pagina}</b> / <span id="docs-pgs">{paginas}</span></span>
            <button type="button" className="btn sec" id="docs-next" disabled={posicion.pagina >= paginas} onClick={() => pasarPagina(posicion.pagina + 1)}>Siguiente</button>
          </span>
        </div>
      </section>

      <VistaDocumentoDlg vista={vista} alCerrar={() => setVista(null)} alDescargar={(v) => descargar(v.id, v.folio)} />
      <EstadoDocumentoDlg documento={estadoDe} alCerrar={() => setEstadoDe(null)} alGuardar={guardarEstado} />
      <MandarADlg documento={mandarA} alCerrar={cerrarMandar} alTerminar={mandado} />
      <ConfirmarDlg
        id="docs-adlg"
        abierto={eliminarDe !== null}
        titulo={eliminarDe ? `¿Eliminar el documento ${eliminarDe.folio}?` : ""}
        texto={eliminarDe ? `${nombreTipoDocumento(eliminarDe.tipo)} de ${eliminarDe.razonSocial} por ${formatCLP(eliminarDe.neto)}. Se quitará del listado y no se puede deshacer.` : ""}
        etiqueta="Eliminar"
        pendiente={eliminando}
        alConfirmar={() => void eliminar()}
        alCerrar={() => setEliminarDe(null)}
      />
    </>
  );
}
