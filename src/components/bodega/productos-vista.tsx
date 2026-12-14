"use client";

import { useMemo, useState } from "react";
import { Buscador } from "@/components/ui/buscador";
import { BotonIcono } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Segmentado } from "@/components/ui/segmentado";
import { ActivoChip, Pill } from "@/components/ui/server";
import { ordenarFilas, Tabla, type Columna, type Orden } from "@/components/ui/tabla";
import { formatNum } from "@/lib/format";
import { FichaProducto } from "./ficha-producto";

/** Lo que necesita la pantalla de cada producto (sin imagen: no se muestra). `stock` es `null` si no tiene control de stock. */
export interface FilaProducto {
  id: number;
  codigo: string;
  descripcion: string;
  cantidad: number;
  formato: string;
  familia: string;
  /** "" si no tiene. */
  subfamilia: string;
  estado: string;
  activo: boolean;
  stock: number | null;
}

type Actividad = "all" | "S" | "N";

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const colacion = new Intl.Collator("es", { numeric: true, sensitivity: "base" });

const ORDEN_INICIAL: Orden = { clave: "codigo", dir: "asc" };

/**
 * Maestro de productos del prototipo: panel con buscador, familia y estado; tabla ordenable (10 por página) y ficha.
 * Todo es en vivo en el cliente. La ficha recorre la lista filtrada y ordenada completa, no solo la página visible:
 * el orden vive aquí (`Tabla` lo recibe controlado) y `ordenarFilas` da la misma lista que ve la tabla.
 */
export function ProductosVista({ filas, verInicial }: { filas: readonly FilaProducto[]; verInicial?: number }) {
  const [q, setQ] = useState("");
  const [familia, setFamilia] = useState("");
  const [actividad, setActividad] = useState<Actividad>("all");
  const [orden, setOrden] = useState<Orden>(ORDEN_INICIAL);
  const [fichaId, setFichaId] = useState<number | null>(verInicial ?? null);

  const familias = useMemo(
    () => [...new Set(filas.map((f) => f.familia))].sort(colacion.compare).map((f) => ({ value: f, label: f })),
    [filas],
  );

  const filtradas = useMemo(() => {
    const n = norm(q);
    return filas.filter(
      (f) =>
        (!familia || f.familia === familia) &&
        (actividad === "all" || (actividad === "S") === f.activo) &&
        (!n || norm(`${f.codigo} ${f.descripcion} ${f.familia} ${f.subfamilia}`).includes(n)),
    );
  }, [filas, q, familia, actividad]);

  const columnas = useMemo<readonly Columna<FilaProducto>[]>(() => [
    {
      clave: "codigo",
      titulo: "Código",
      celda: (f) => <button type="button" className="lnk" onClick={() => setFichaId(f.id)}>{f.codigo}</button>,
      orden: (f) => f.codigo,
    },
    { clave: "descripcion", titulo: "Descripción", celda: (f) => f.descripcion, orden: (f) => f.descripcion, completa: true },
    {
      clave: "fam",
      titulo: "Familia / subfamilia",
      celda: (f) => (
        <>
          <span className="fam">{f.familia}</span>
          {f.subfamilia && <span className="sub">{f.subfamilia}</span>}
        </>
      ),
      orden: (f) => `${f.familia} ${f.subfamilia}`,
    },
    { clave: "presentacion", titulo: "Presentación", celda: (f) => <span className="num">{f.cantidad} {f.formato}</span> },
    { clave: "estado", titulo: "Estado", celda: (f) => <Pill tono="ok">{f.estado}</Pill> },
    { clave: "activo", titulo: "Activo", celda: (f) => <ActivoChip activo={f.activo} textoInactivo="Inactivo" /> },
    {
      clave: "ficha",
      titulo: "Ficha",
      rotuloSr: true,
      alinear: "derecha",
      celda: (f) => (
        <BotonIcono icono="ojo" etiqueta={`Ver ficha de ${f.codigo} · ${f.descripcion}`} titulo="Ver ficha" onClick={() => setFichaId(f.id)} />
      ),
    },
  ], []);

  // La lista tal como se ve (todas las páginas): la recorre la ficha y da el `data-i` de cada fila.
  const vista = useMemo(() => ordenarFilas(filtradas, columnas, orden), [filtradas, columnas, orden]);

  const indicePorId = useMemo(() => new Map(vista.map((f, i) => [f.id, i])), [vista]);
  const indiceFicha = fichaId === null ? -1 : (indicePorId.get(fichaId) ?? -1);

  const abrir = (f: FilaProducto) => setFichaId(f.id);

  return (
    <>
      <section className="panel flush" aria-label="Listado de productos">
        <div className="tools">
          <Buscador
            id="prod-q"
            etiqueta="Buscar"
            placeholder="Código, descripción, familia o subfamilia…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <div className="field">
            <label htmlFor="prod-fam">Familia</label>
            <Combobox<string>
              id="prod-fam"
              options={[{ value: "", label: "Todas las familias" }, ...familias]}
              value={familia}
              onChange={(v) => setFamilia(v ?? "")}
              abrirAlEnfocar
              valorVacio=""
            />
          </div>
          <div className="field seg-wrap">
            <label id="prod-al">Estado del producto</label>
            <Segmentado<Actividad>
              aria-labelledby="prod-al"
              opciones={[
                { value: "all", label: "Todos" },
                { value: "S", label: "Activos" },
                { value: "N", label: "Inactivos" },
              ]}
              value={actividad}
              onChange={setActividad}
            />
          </div>
        </div>
        <Tabla
          etiqueta="Productos"
          columnas={columnas}
          filas={filtradas}
          idFila={(f) => f.id}
          orden={orden}
          alOrdenar={setOrden}
          porPagina={10}
          anchoMinimo={820}
          reinicio={`${q}|${familia}|${actividad}`}
          alPulsarFila={abrir}
          datosFila={(f) => ({ "data-i": indicePorId.get(f.id) })}
          vacio={<div className="empty"><b>Sin resultados</b>Prueba con otra búsqueda o cambia los filtros.</div>}
          textoConteo={({ desde, hasta, total }) =>
            total === 0 ? "Sin productos" : `Mostrando ${desde}–${hasta} de ${formatNum(total)} productos`
          }
        />
      </section>

      <FichaProducto
        lista={vista}
        indice={indiceFicha}
        alCambiar={(i) => setFichaId(vista[i]?.id ?? null)}
        alCerrar={() => setFichaId(null)}
      />
    </>
  );
}
