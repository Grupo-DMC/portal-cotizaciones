"use client";

/**
 * Inventario (`#p-inv` del prototipo): KPI-botones por nivel, buscador, familia y tabla ordenable,
 * todo filtrado y ordenado EN VIVO en el cliente (sin botón "Filtrar" ni recarga), con la exportación
 * a CSV de lo que se ve. La página servidor (`bodega/inventario/page.tsx`) aporta el `div.page#p-inv`
 * y los datos; la cabecera (con el botón "Exportar Excel") vive aquí porque necesita el estado filtrado.
 *
 * La tabla es `Tabla` con el orden controlado desde aquí (sin orden inicial, como el prototipo): así la exportación
 * lleva las filas en el orden que se ve (`ordenarFilas`).
 */
import Link from "next/link";
import { useMemo, useState } from "react";
import { ETIQUETA_NIVEL, esStockSuficiente, LeyendaStock, NivelStock } from "@/components/bodega/nivel-stock";
import { Boton } from "@/components/ui/button";
import { Buscador } from "@/components/ui/buscador";
import { Combobox, type OpcionCombo } from "@/components/ui/combobox";
import { useAviso } from "@/components/ui/avisos";
import { Icono } from "@/components/ui/icons";
import { PageHead, Pill, type TonoPill } from "@/components/ui/server";
import { ordenarFilas, Tabla, type Columna, type Orden } from "@/components/ui/tabla";
import { descargarCsv } from "@/lib/exportar-csv";
import { formatNum } from "@/lib/format";
import { nivelStock, type EstadoItem } from "@/server/data/types";

export interface FilaInventario {
  id: number;
  familiaId: number;
  /** Nombre de la familia ("Acrílicos"). */
  familia: string;
  codigo: string;
  descripcion: string;
  estado: EstadoItem;
  total: number;
}

type Grupo = "todos" | "cero" | "bajo" | "ok";

const GRUPOS: readonly { grp: Grupo; clase?: string; rotulo: string; nota: string }[] = [
  { grp: "todos", rotulo: "Productos", nota: "Todos los códigos maestros" },
  { grp: "cero", clase: "red", rotulo: "Sin stock", nota: "Saldo en 0" },
  { grp: "bajo", clase: "amber", rotulo: "Stock bajo", nota: "Entre 1 y 200 unidades" },
  { grp: "ok", clase: "green", rotulo: "Stock suficiente", nota: "Más de 200 unidades" },
];

const TONO_ESTADO: Record<EstadoItem, TonoPill> = { OK: "ok", "Reparación": "ambar", "Dañado": "rojo" };

const normalizar = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function enGrupo(saldo: number, g: Grupo) {
  if (g === "todos") return true;
  return g === "ok" ? esStockSuficiente(saldo) : nivelStock(saldo) === g;
}

const COLUMNAS: readonly Columna<FilaInventario>[] = [
  { clave: "f", titulo: "Familia", claseCelda: "fam", celda: (f) => f.familia, orden: (f) => f.familia },
  { clave: "c", titulo: "Código", claseCelda: "code", celda: (f) => f.codigo, orden: (f) => f.codigo },
  { clave: "d", titulo: "Descripción", completa: true, celda: (f) => f.descripcion },
  { clave: "e", titulo: "Estado", celda: (f) => <Pill tono={TONO_ESTADO[f.estado] ?? "ok"}>{f.estado}</Pill> },
  { clave: "s", titulo: "Stock total", alinear: "derecha", celda: (f) => <NivelStock saldo={f.total} />, orden: (f) => f.total },
  {
    clave: "mov",
    titulo: "Movimientos",
    rotuloSr: true,
    alinear: "derecha",
    celda: (f) => (
      <Link className="go" href={`/bodega/movimientos?producto=${f.id}`} aria-label={`Ver movimientos de ${f.codigo}`}>
        <Icono nombre="movimientos" />Movimientos
      </Link>
    ),
  },
];

export function InventarioVista({ filas }: { filas: readonly FilaInventario[] }) {
  const avisar = useAviso();
  const [q, setQ] = useState("");
  const [familiaId, setFamiliaId] = useState(0);
  const [grupo, setGrupo] = useState<Grupo>("todos");
  const [orden, setOrden] = useState<Orden | null>(null);

  // Familias en el orden de aparición de los datos (como el prototipo), con la opción "todas" como valor 0.
  const opciones = useMemo<OpcionCombo<number>[]>(() => {
    const vistas = new Map<number, string>();
    for (const f of filas) if (!vistas.has(f.familiaId)) vistas.set(f.familiaId, f.familia);
    return [{ value: 0, label: "Todas las familias" }, ...[...vistas].map(([value, label]) => ({ value, label }))];
  }, [filas]);

  const contadores = useMemo(
    () => Object.fromEntries(GRUPOS.map(({ grp }) => [grp, filas.filter((f) => enGrupo(f.total, grp)).length])) as Record<Grupo, number>,
    [filas],
  );

  const filtradas = useMemo(() => {
    const t = normalizar(q.trim());
    return filas.filter(
      (f) =>
        (!familiaId || f.familiaId === familiaId) &&
        enGrupo(f.total, grupo) &&
        (!t || normalizar(`${f.familia} ${f.codigo} ${f.descripcion}`).includes(t)),
    );
  }, [filas, q, familiaId, grupo]);
  // Las filas tal como se ven (para la exportación); `Tabla` aplica el mismo orden.
  const lista = useMemo(() => ordenarFilas(filtradas, COLUMNAS, orden), [filtradas, orden]);

  const hayFiltros = q !== "" || familiaId !== 0 || grupo !== "todos";

  function exportar() {
    const n = descargarCsv(
      "inventario-dmc",
      ["Familia", "Código", "Descripción", "Estado", "Stock total", "Nivel"],
      lista.map((f) => [f.familia, f.codigo, f.descripcion, f.estado, f.total, ETIQUETA_NIVEL[nivelStock(f.total)]]),
    );
    avisar(`Se exportaron ${n} fila${n === 1 ? "" : "s"}`);
  }

  return (
    <>
      <PageHead
        migas={[{ label: "Inicio", href: "/inicio" }, { label: "Bodega", href: "/bodega/inventario" }, { label: "Inventario" }]}
        title="Inventario"
        sub="Vistazo rápido de los saldos por familia y código maestro. El detalle completo está en el sistema de bodega."
        actions={<Boton variante="secundario" icono="exportar" id="inv-export" onClick={exportar}>Exportar Excel</Boton>}
      />

      <section className="kpis" aria-label="Resumen por nivel de stock">
        {GRUPOS.map((g) => (
          <button
            key={g.grp}
            type="button"
            className={g.clase ? `kt ${g.clase}` : "kt"}
            data-grp={g.grp}
            aria-pressed={grupo === g.grp}
            onClick={() => setGrupo(g.grp)}
          >
            <span className="kt-label">{g.rotulo}</span>
            <span className="kt-value num">{formatNum(contadores[g.grp])}</span>
            <span className="kt-note">{g.nota}</span>
          </button>
        ))}
      </section>

      <section className="panel flush" aria-label="Listado de productos">
        <div className="tools">
          <Buscador id="inv-q" etiqueta="Buscar" placeholder="Código, descripción o familia…" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="field">
            <label htmlFor="inv-fam">Familia</label>
            <Combobox id="inv-fam" options={opciones} value={familiaId} onChange={(v) => setFamiliaId(v ?? 0)} abrirAlEnfocar valorVacio={0} />
          </div>
          <Boton
            variante="secundario"
            id="inv-clear"
            hidden={!hayFiltros}
            onClick={() => { setQ(""); setFamiliaId(0); setGrupo("todos"); }}
          >
            Limpiar filtros
          </Boton>
        </div>

        <Tabla
          etiqueta="Inventario por producto"
          columnas={COLUMNAS}
          filas={filtradas}
          idFila={(f) => f.id}
          orden={orden}
          alOrdenar={setOrden}
          porPagina={0}
          textoConteo={() => `Mostrando ${filtradas.length} de ${filas.length} productos`}
          pieDerecha={<LeyendaStock />}
          vacio={<div className="empty"><b>Sin resultados</b>Prueba con otra búsqueda o limpia los filtros.</div>}
        />
      </section>
    </>
  );
}
