"use client";

import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { EstadoVacio } from "./server";

export interface Columna<F> {
  clave: string;
  titulo: string;
  celda: (fila: F) => ReactNode;
  /** Valor para ordenar; sin él la columna no es ordenable. */
  orden?: (fila: F) => string | number | null;
  alinear?: "derecha" | "centro";
  /** Clase(s) CSS de la `<td>` (p. ej. `"doc num"`, `"muted"`), además de la de `alinear`. Puede depender de la fila. */
  claseCelda?: string | ((fila: F) => string | undefined);
  /** Estilo en línea de la `<td>` (p. ej. un color puntual). Puede depender de la fila. */
  estiloCelda?: CSSProperties | ((fila: F) => CSSProperties | undefined);
  /** En modo tarjeta ocupa toda la fila. */
  completa?: boolean;
  /** Sin rótulo en la celda de las tarjetas y ocupando toda la fila (p. ej. la columna de acciones). */
  sinRotulo?: boolean;
  /**
   * Rótulo solo para lector de pantalla: el encabezado lleva `<span class="sr">` y la celda no muestra etiqueta
   * en las tarjetas (como la columna de acción del prototipo). A diferencia de `sinRotulo`, la celda no ocupa toda la fila.
   */
  rotuloSr?: boolean;
}

export interface Orden { clave: string; dir: "asc" | "desc" }

/** Lo que recibe `paginador`: página actual (ya acotada), total de páginas y la función para cambiarla. */
export interface InfoPaginador { pagina: number; paginas: number; irA: (pagina: number) => void }

/** Datos para el texto del pie: filas mostradas (`desde`–`hasta`), filas tras filtrar (`total`) y página. */
export interface InfoConteo { desde: number; hasta: number; total: number; pagina: number; paginas: number }

const colacion = new Intl.Collator("es", { numeric: true, sensitivity: "base" });
const CLASE_ALINEAR = { derecha: "r", centro: "c" } as const;

/** Siguiente orden al pulsar el encabezado de `clave`: primera vez ascendente; repetido, invierte. */
export const siguienteOrden = (actual: Orden | null | undefined, clave: string): Orden => ({
  clave,
  dir: actual?.clave === clave && actual.dir === "asc" ? "desc" : "asc",
});

/**
 * La misma ordenación que aplica `Tabla` (colación "es" numérica; vacíos al final; empates en el orden de entrada).
 * Úsela para obtener la lista tal como se ve (exportaciones, navegación de una ficha) con el `orden` de la tabla.
 */
export function ordenarFilas<F>(filas: readonly F[], columnas: readonly Columna<F>[], orden: Orden | null | undefined): readonly F[] {
  const valorOrden = columnas.find((c) => c.clave === orden?.clave)?.orden;
  if (!valorOrden || !orden) return filas;
  return [...filas].sort((a, b) => {
    const x = valorOrden(a);
    const y = valorOrden(b);
    // Los vacíos van siempre al final.
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    const r = typeof x === "number" && typeof y === "number" ? x - y : colacion.compare(String(x), String(y));
    return orden.dir === "desc" ? -r : r;
  });
}

/**
 * Tabla con orden por columna y paginación, que pasa a tarjetas cuando su
 * contenedor es más angosto que `anchoMinimo`. Las columnas llevan funciones,
 * así que se declara desde un componente de cliente.
 *
 * `alPulsarFila` es un atajo para el ratón: incluya además un botón o enlace
 * en alguna celda para el teclado.
 *
 * Props de la versión del prototipo (todas opcionales; sin ellas la tabla se comporta como antes):
 * - `vacio`: sin filas se pinta DENTRO del tbody (fila con `colSpan`), con el thead visible.
 * - `textoConteo(info)`: texto de la izquierda del pie ("Mostrando N de M productos", "Sin productos"...).
 *   Con él el pie aparece también sin filas.
 * - `pieDerecha`: contenido a la derecha del pie (p. ej. la leyenda de stock); va antes del paginador.
 * - `porPagina={0}`: sin paginación (el pie no lleva "Anterior / Siguiente").
 * - `claseFila(fila)` / `datosFila(fila)`: clase extra y atributos `data-*` de cada `<tr>`.
 * - `Columna.rotuloSr`: encabezado solo para lector de pantalla.
 * - `orden` + `alOrdenar`: orden controlado desde fuera (`null` = sin orden). Sin `orden`, la tabla lo guarda ella (`ordenInicial`).
 *   `alOrdenar` se llama con el nuevo orden en cada clic de encabezado; `ordenarFilas` da la misma lista que ve la tabla.
 * - `Columna.claseCelda` / `Columna.estiloCelda`: clase y estilo de la `<td>` (el prototipo los pone en la celda, no en un `<span>`).
 * - `pagina` + `alCambiarPagina`: página CONTROLADA desde fuera (la vista puede saltar a la página de una fila y resaltarla,
 *   como el `reveal` del prototipo). Se acota a 1…páginas; el cambio de orden y de página piden `alCambiarPagina`. Con ella,
 *   `reinicio` no se usa (la vista decide cuándo volver a la página 1).
 * - `umbralTarjetas`: ancho del contenedor por debajo del cual se pintan tarjetas; por defecto `anchoMinimo`. El prototipo los separa
 *   (Clientes: tabla de 1120 px y tarjetas bajo 1200; Sucursales 1080; lista de precios 560). Se mide como la demo (`clientWidth`).
 * - `claseContenedor` / `clasePie`: clases del contenedor y del pie (`table-wrap` / `tfoot` por defecto; `pl-wrap` / `pl-foot` en la lista de precios).
 * - `paginador(info)`: reemplaza los botones "Anterior / Siguiente" del pie (p. ej. la paginación numerada `.pgs`; devuelva `null` si no hay nada que pintar).
 * - Cada `td` lleva `data-label` (vacío si no tiene rótulo) y `full` cuando la columna es `completa` o `sinRotulo` (acciones, Razón social, Descripción, Nombre).
 * - `anchoMinimo` distinto de 740 fija además `min-width` en la tabla (el prototipo usa 820 en Productos).
 */
export function Tabla<F>({
  etiqueta, columnas, filas, idFila, ordenInicial, orden: ordenControlado, alOrdenar, porPagina = 10, anchoMinimo = 740,
  pagina: paginaControlada, alCambiarPagina, umbralTarjetas, claseContenedor = "table-wrap", clasePie = "tfoot", paginador: paginadorPropio,
  unidad = ["registro", "registros"], resumen, vacio, reinicio, alPulsarFila, filaDestacada,
  textoConteo, pieDerecha, claseFila, datosFila,
}: {
  /** Nombre accesible de la tabla. */
  etiqueta: string;
  columnas: readonly Columna<F>[];
  filas: readonly F[];
  idFila: (fila: F) => string | number;
  ordenInicial?: Orden;
  /** Orden controlado desde fuera (`null` = sin orden); requiere `alOrdenar`. */
  orden?: Orden | null;
  alOrdenar?: (orden: Orden) => void;
  /** 0 para no paginar. */
  porPagina?: number;
  anchoMinimo?: number;
  /** Página controlada desde fuera (1…); requiere `alCambiarPagina`. */
  pagina?: number;
  alCambiarPagina?: (pagina: number) => void;
  /** Ancho del contenedor bajo el cual se pintan tarjetas (por defecto, `anchoMinimo`). */
  umbralTarjetas?: number;
  claseContenedor?: string;
  clasePie?: string;
  /** Reemplaza los botones del pie ("Anterior / Siguiente"). */
  paginador?: (info: InfoPaginador) => ReactNode;
  unidad?: readonly [singular: string, plural: string];
  /** Texto extra del pie, p. ej. "Total neto $1.000.000". */
  resumen?: ReactNode;
  /** Contenido del estado vacío (dentro de la tabla). */
  vacio?: ReactNode;
  /** Al cambiar (p. ej. con los filtros) se vuelve a la primera página. */
  reinicio?: string | number;
  alPulsarFila?: (fila: F) => void;
  /** Fila que se resalta un momento (recién creada o editada). */
  filaDestacada?: string | number;
  /** Texto de la izquierda del pie; reemplaza al "Mostrando a–b de N" por defecto. */
  textoConteo?: (info: InfoConteo) => ReactNode;
  /** Contenido a la derecha del pie (leyenda, totales...). */
  pieDerecha?: ReactNode;
  /** Clase CSS extra de cada fila. */
  claseFila?: (fila: F) => string | undefined;
  /** Atributos `data-*` de cada fila, p. ej. `{ "data-i": 3 }`. */
  datosFila?: (fila: F) => Record<`data-${string}`, string | number | undefined>;
}) {
  const raiz = useRef<HTMLDivElement>(null);
  const limite = umbralTarjetas ?? anchoMinimo;
  const [tarjetas, setTarjetas] = useState(false);
  const [ordenPropio, setOrdenPropio] = useState<Orden | undefined>(ordenInicial);
  const orden = ordenControlado === undefined ? ordenPropio : (ordenControlado ?? undefined);
  const [posicion, setPosicion] = useState({ pagina: 1, reinicio });

  useEffect(() => {
    const el = raiz.current;
    if (!el) return;
    // Como el prototipo: con ancho 0 (contenedor oculto) no se decide nada.
    const observador = new ResizeObserver(() => { if (el.clientWidth) setTarjetas(el.clientWidth < limite); });
    observador.observe(el);
    return () => observador.disconnect();
  }, [limite]);

  const ordenadas = ordenarFilas(filas, columnas, orden);

  const total = ordenadas.length;
  const tam = porPagina > 0 ? porPagina : total || 1;
  const paginas = Math.max(1, Math.ceil(total / tam));
  const pagina = Math.max(1, Math.min(paginaControlada ?? (posicion.reinicio === reinicio ? posicion.pagina : 1), paginas));
  const visibles = ordenadas.slice((pagina - 1) * tam, pagina * tam);
  const irA = (p: number) => {
    if (paginaControlada === undefined) setPosicion({ pagina: p, reinicio });
    alCambiarPagina?.(p);
  };
  const desde = total === 0 ? 0 : (pagina - 1) * tam + 1;
  const hasta = Math.min(total, pagina * tam);

  function ordenar(clave: string) {
    const siguiente = siguienteOrden(orden, clave);
    setOrdenPropio(siguiente);
    alOrdenar?.(siguiente);
    irA(1);
  }
  function pulsar(e: MouseEvent, fila: F) {
    if ((e.target as Element).closest("a, button, input, select, textarea, label, dialog, [role=listbox]")) return;
    alPulsarFila?.(fila);
  }

  const conPie = total > 0 || textoConteo !== undefined || pieDerecha !== undefined;
  const paginador =
    porPagina > 0 && paginadorPropio ? (
      paginadorPropio({ pagina, paginas, irA })
    ) : porPagina > 0 ? (
      <nav className="pager" aria-label="Paginación">
        <button type="button" className="btn sec sm" disabled={pagina <= 1} onClick={() => irA(pagina - 1)}>Anterior</button>
        <span><b>{pagina}</b> / {paginas}</span>
        <button type="button" className="btn sec sm" disabled={pagina >= paginas} onClick={() => irA(pagina + 1)}>Siguiente</button>
      </nav>
    ) : null;

  // Los roles explícitos conservan la semántica de tabla cuando el CSS la muestra como tarjetas.
  return (
    <>
      <div className={tarjetas ? `${claseContenedor} cards` : claseContenedor} ref={raiz}>
        <table role="table" aria-label={etiqueta} style={anchoMinimo === 740 ? undefined : { minWidth: anchoMinimo }}>
          <thead role="rowgroup" className={columnas.some((c) => c.orden) ? undefined : "nosort"}>
            <tr role="row">
              {columnas.map((c) => {
                const dir = orden?.clave === c.clave ? orden.dir : null;
                return (
                  <th
                    key={c.clave}
                    role="columnheader"
                    scope="col"
                    className={c.alinear && CLASE_ALINEAR[c.alinear]}
                    aria-sort={c.orden ? (dir === "asc" ? "ascending" : dir === "desc" ? "descending" : "none") : undefined}
                  >
                    {c.orden ? (
                      // La flecha de orden (↕ ↑ ↓) la dibuja la hoja (`.th-btn::after`).
                      <button type="button" className="th-btn" onClick={() => ordenar(c.clave)}>
                        {c.titulo}
                      </button>
                    ) : c.rotuloSr ? (
                      <span className="sr">{c.titulo}</span>
                    ) : (
                      c.titulo
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody role="rowgroup">
            {total === 0 && (
              <tr role="row">
                <td role="cell" colSpan={columnas.length} className="full" data-label="">
                  {vacio ?? <EstadoVacio titulo="Sin registros" />}
                </td>
              </tr>
            )}
            {visibles.map((fila) => {
              const id = idFila(fila);
              const clases = [alPulsarFila && "clickable", id === filaDestacada && "flash", claseFila?.(fila)].filter(Boolean).join(" ");
              return (
                <tr key={id} role="row" className={clases || undefined} {...datosFila?.(fila)} onClick={alPulsarFila ? (e) => pulsar(e, fila) : undefined}>
                  {columnas.map((c) => (
                    <td
                      key={c.clave}
                      role="cell"
                      data-label={c.sinRotulo || c.rotuloSr ? "" : c.titulo}
                      className={
                        [
                          c.alinear && CLASE_ALINEAR[c.alinear],
                          typeof c.claseCelda === "function" ? c.claseCelda(fila) : c.claseCelda,
                          (c.completa || c.sinRotulo) && "full",
                        ].filter(Boolean).join(" ") || undefined
                      }
                      style={typeof c.estiloCelda === "function" ? c.estiloCelda(fila) : c.estiloCelda}
                    >
                      {c.celda(fila)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {conPie && (
        <div className={clasePie}>
          <span aria-live="polite">
            {textoConteo ? (
              textoConteo({ desde, hasta, total, pagina, paginas })
            ) : (
              <>
                Mostrando {desde}–{hasta} de {total} {total === 1 ? unidad[0] : unidad[1]}
                {resumen && <> · {resumen}</>}
              </>
            )}
          </span>
          {pieDerecha && paginador ? (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>{pieDerecha}{paginador}</span>
          ) : (
            (pieDerecha ?? paginador)
          )}
        </div>
      )}
    </>
  );
}
