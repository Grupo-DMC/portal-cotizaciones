"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Boton } from "@/components/ui/button";
import { Combobox, type OpcionCombo } from "@/components/ui/combobox";
import { Segmentado } from "@/components/ui/segmentado";
import { EstadoVacio, PageHead, Pill } from "@/components/ui/server";
import { Tabla, type Columna } from "@/components/ui/tabla";
import { useAviso } from "@/components/ui/avisos";
import { fdate, MESES_GRAFICO, mesesDeMovimientos, signed } from "@/lib/bodega";
import { descargarCsv } from "@/lib/exportar-csv";
import { formatNum } from "@/lib/format";
import { href } from "@/lib/urls";
import { GraficoFlujo } from "./grafico-flujo";
import { RankingSalidas } from "./ranking-salidas";

export interface MovimientoFila {
  id: number;
  /** "AAAA-MM-DD". */
  fecha: string;
  bodegaId: number;
  bodega: string;
  documento: string;
  entrada: number;
  salida: number;
  observacion: string;
  /** Vacío si no hay usuario. */
  usuario: string;
}

type Tipo = "" | "in" | "out";

/** Cuántos movimientos recientes muestra el detalle: 20 y 50 recortan la tabla; 0 = todos (paginados de a `POR_PAGINA`). */
type Mostrar = 20 | 50 | 0;
const MOSTRAR_INICIAL: Mostrar = 20;
const POR_PAGINA = 20;
const OPCIONES_MOSTRAR: readonly OpcionCombo<Mostrar>[] = [
  { value: 20, label: "Últimos 20" },
  { value: 50, label: "Últimos 50" },
  { value: 0, label: "Todos los movimientos" },
];

const minuscula = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const plural = (n: number) => `${n} ${n === 1 ? "movimiento" : "movimientos"}`;
const cantidad = (m: MovimientoFila) => (m.entrada > 0 ? m.entrada : -m.salida);

const COLUMNAS: readonly Columna<MovimientoFila>[] = [
  { clave: "fecha", titulo: "Fecha", claseCelda: "num", estiloCelda: { whiteSpace: "nowrap" }, celda: (m) => fdate(m.fecha) },
  { clave: "documento", titulo: "Documento", claseCelda: "doc num", celda: (m) => m.documento },
  { clave: "bodega", titulo: "Bodega", celda: (m) => m.bodega },
  {
    clave: "tipo",
    titulo: "Tipo",
    celda: (m) =>
      m.entrada > 0 ? <Pill tono="verde">Entrada</Pill> : m.salida > 0 ? <Pill tono="morado">Salida</Pill> : <Pill tono="gris">Sin cambio</Pill>,
  },
  {
    clave: "cantidad",
    titulo: "Cantidad",
    alinear: "derecha",
    claseCelda: (m) => (cantidad(m) > 0 ? "qty num pos" : "qty num"),
    estiloCelda: (m) => {
      const n = cantidad(m);
      return n < 0 ? { color: "var(--purple)" } : n === 0 ? { color: "var(--grey)" } : undefined;
    },
    celda: (m) => signed(cantidad(m)),
  },
  { clave: "observacion", titulo: "Observaciones", completa: true, celda: (m) => m.observacion },
  { clave: "usuario", titulo: "Usuario", claseCelda: "muted", celda: (m) => m.usuario || "—" },
];

/**
 * Movimientos por producto (`#p-mov`): el producto elegido se consulta en el servidor (`?producto=id`);
 * bodega, tipo y texto filtran en vivo aquí. Los KPI de entradas, salidas y neto, el gráfico, el ranking y la
 * exportación usan SIEMPRE todas las filas filtradas (`filas`); el stock actual es el saldo total del producto.
 * "Mostrar" (Últimos 20 · Últimos 50 · Todos) recorta únicamente las filas que pinta la tabla del detalle
 * (`visibles`); con "Todos" la tabla pagina de a 20. Cualquier cambio de producto, bodega, tipo o texto vuelve a "Últimos 20".
 */
export function MovimientosVista({ producto, productos, bodegas, movimientos }: {
  producto: { id: number; codigo: string; descripcion: string; stock: number };
  productos: readonly OpcionCombo<number>[];
  bodegas: readonly { id: number; nombre: string }[];
  movimientos: readonly MovimientoFila[];
}) {
  const router = useRouter();
  const avisar = useAviso();
  const [, navegar] = useTransition();
  const [bodegaId, setBodegaId] = useState(0);
  const [tipo, setTipo] = useState<Tipo>("");
  const [texto, setTexto] = useState("");
  const [mostrar, setMostrar] = useState<Mostrar>(MOSTRAR_INICIAL);
  // El producto llega por la URL: la vista sigue montada al cambiarlo, así que se vuelve a "Últimos 20" al detectarlo.
  const [productoPrevio, setProductoPrevio] = useState(producto.id);
  if (productoPrevio !== producto.id) {
    setProductoPrevio(producto.id);
    setMostrar(MOSTRAR_INICIAL);
  }

  const opcionesBodega = useMemo<OpcionCombo<number>[]>(
    () => [{ value: 0, label: "Todas las bodegas" }, ...bodegas.map((b) => ({ value: b.id, label: b.nombre }))],
    [bodegas],
  );

  const filas = useMemo(() => {
    const q = minuscula(texto.trim());
    return movimientos.filter(
      (m) =>
        (!bodegaId || m.bodegaId === bodegaId) &&
        (!tipo || (tipo === "in" ? m.entrada > 0 : m.salida > 0)) &&
        (!q || minuscula(`${m.documento} ${m.observacion}`).includes(q)),
    );
  }, [movimientos, bodegaId, tipo, texto]);

  const { entradas, salidas, ultimo } = useMemo(() => {
    let e = 0;
    let s = 0;
    let u = "";
    for (const m of filas) {
      e += m.entrada;
      s += m.salida;
      if (m.fecha > u) u = m.fecha;
    }
    return { entradas: e, salidas: s, ultimo: u };
  }, [filas]);
  const neto = entradas - salidas;
  // Solo la tabla se recorta; `filas` (KPI, gráfico, ranking, exportación) sigue completa. `filas` ya viene del más reciente al más antiguo.
  const visibles = useMemo(() => (mostrar ? filas.slice(0, mostrar) : filas), [filas, mostrar]);
  const meses = useMemo(() => mesesDeMovimientos(filas), [filas]);

  function exportar() {
    const n = descargarCsv(
      `movimientos-${producto.codigo.replace(/\W+/g, "-")}`,
      ["Fecha", "Documento", "Bodega", "Entrada", "Salida", "Observaciones", "Usuario"],
      filas.map((m) => [fdate(m.fecha), m.documento, m.bodega, m.entrada, m.salida, m.observacion, m.usuario]),
    );
    avisar(`Se exportaron ${n} ${n === 1 ? "fila" : "filas"}`);
  }

  return (
    <>
      <PageHead
        migas={[{ label: "Inicio", href: "/inicio" }, { label: "Bodega", href: "/bodega/inventario" }, { label: "Movimientos" }]}
        title="Movimientos por producto"
        sub="Qué entró y qué salió de bodega, hacia dónde y quién lo registró."
        actions={<Boton variante="secundario" icono="exportar" id="mov-export" onClick={exportar}>Exportar Excel</Boton>}
      />

      <section className="panel" aria-label="Filtros">
        <div className="filters">
          <div className="field">
            <label htmlFor="mov-prod">Producto</label>
            <Combobox
              id="mov-prod"
              options={productos}
              value={producto.id}
              abrirAlEnfocar
              onChange={(v) => {
                if (v !== null && v !== producto.id) navegar(() => router.push(href("/bodega/movimientos", { producto: v })));
              }}
            />
          </div>
          <div className="field">
            <label htmlFor="mov-bod">Bodega</label>
            <Combobox id="mov-bod" options={opcionesBodega} value={bodegaId} valorVacio={0} abrirAlEnfocar onChange={(v) => { setBodegaId(v ?? 0); setMostrar(MOSTRAR_INICIAL); }} />
          </div>
          <div className="field">
            <label htmlFor="mov-q">Buscar en documento u observación</label>
            <input
              className="input"
              id="mov-q"
              type="search"
              placeholder="Ej: TIENDA, 90004, ajuste…"
              autoComplete="off"
              value={texto}
              onChange={(e) => { setTexto(e.target.value); setMostrar(MOSTRAR_INICIAL); }}
            />
          </div>
          <div className="field seg-wrap">
            <label id="mov-tl">Tipo</label>
            <Segmentado
              aria-labelledby="mov-tl"
              value={tipo}
              onChange={(v) => { setTipo(v); setMostrar(MOSTRAR_INICIAL); }}
              opciones={[
                { value: "", label: "Todos" },
                { value: "in", label: "Entradas" },
                { value: "out", label: "Salidas" },
              ]}
            />
          </div>
        </div>
      </section>

      <section className="kpis" aria-label="Resumen del producto">
        <div className="kpi">
          <span className="kpi-label">Stock actual</span>
          <span className="kpi-value num" id="mov-k-stock" style={{ color: producto.stock <= 0 ? "var(--red)" : "var(--ink)" }}>{formatNum(producto.stock)}</span>
          <span className="kpi-note" id="mov-k-stock-n">{producto.descripcion}</span>
          <Link className="link-sm" href="/bodega/inventario">Ver en inventario →</Link>
        </div>
        <div className="kpi">
          <span className="kpi-label">Entradas</span>
          <span className="kpi-value num pos" id="mov-k-in">{formatNum(entradas)}</span>
          <span className="kpi-note">Unidades que ingresaron</span>
        </div>
        <div className="kpi">
          <span className="kpi-label">Salidas</span>
          <span className="kpi-value num" style={{ color: "var(--purple)" }} id="mov-k-out">{formatNum(salidas)}</span>
          <span className="kpi-note">Unidades que salieron</span>
        </div>
        <div className="kpi">
          <span className="kpi-label">Neto del período</span>
          <span className={`kpi-value num ${neto > 0 ? "pos" : neto < 0 ? "neg" : "zero"}`} id="mov-k-net">{signed(neto)}</span>
          <span className="kpi-note" id="mov-k-net-n">{filas.length ? `${plural(filas.length)} · último ${fdate(ultimo)}` : "Sin movimientos"}</span>
        </div>
      </section>

      <div className="row">
        <section className="panel" aria-labelledby="mov-mc-t">
          <div className="panel-head">
            <div>
              <h2 id="mov-mc-t">Entradas y salidas por mes</h2>
              <p className="panel-sub">
                Unidades que entraron y salieron, con el neto de cada mes.
                {meses.length === MESES_GRAFICO && ` Se muestran hasta ${MESES_GRAFICO} meses; los totales y la tabla incluyen todo.`}
              </p>
            </div>
          </div>
          <div id="mov-mchart-box">{filas.length ? <GraficoFlujo datos={meses} /> : <div className="empty">Sin datos para graficar.</div>}</div>
          <div className="legend">
            <span><i style={{ background: "var(--green)" }} />Entradas</span>
            <span><i style={{ background: "var(--violet)" }} />Salidas</span>
          </div>
        </section>
        <section className="panel" aria-labelledby="mov-rk-t">
          <div className="panel-head">
            <div>
              <h2 id="mov-rk-t">A dónde salió</h2>
              <p className="panel-sub">Salidas agrupadas por observación.</p>
            </div>
          </div>
          <RankingSalidas filas={filas} />
        </section>
      </div>

      <section className="panel flush" aria-labelledby="mov-mv-t">
        <div className="panel-head" style={{ padding: "20px 24px 14px" }}>
          <div>
            <h2 id="mov-mv-t">Detalle de movimientos</h2>
            <p className="panel-sub" id="mov-mv-sub">{`${producto.codigo} · ${producto.descripcion} — del más reciente al más antiguo`}</p>
          </div>
          <div className="field mov-mostrar">
            <label htmlFor="mov-mostrar">Mostrar</label>
            <Combobox
              id="mov-mostrar"
              options={OPCIONES_MOSTRAR}
              value={mostrar}
              abrirAlEnfocar
              onChange={(v) => { if (v !== null) setMostrar(v); }}
            />
          </div>
        </div>
        <Tabla
          etiqueta="Detalle de movimientos"
          columnas={COLUMNAS}
          filas={visibles}
          idFila={(m) => m.id}
          porPagina={mostrar === 0 ? POR_PAGINA : 0}
          reinicio={`${producto.id}|${bodegaId}|${tipo}|${texto}|${mostrar}`}
          anchoMinimo={740}
          textoConteo={({ desde, hasta, total }) => (total ? `Mostrando ${hasta - desde + 1} de ${plural(filas.length)}` : "Sin movimientos")}
          pieDerecha={<span id="mov-sum">{filas.length ? `Entradas ${formatNum(entradas)} · Salidas ${formatNum(salidas)} · Neto ${signed(neto)}` : ""}</span>}
          vacio={
            <EstadoVacio titulo="Sin movimientos">
              {movimientos.length ? "Ningún movimiento coincide con los filtros." : "Este producto no tiene movimientos registrados."}
            </EstadoVacio>
          }
        />
      </section>
    </>
  );
}
