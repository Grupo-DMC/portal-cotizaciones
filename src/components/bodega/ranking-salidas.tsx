import type { CSSProperties } from "react";
import { agruparSalidas, type FilaSalida } from "@/lib/bodega";
import { formatNum } from "@/lib/format";

/**
 * "A dónde salió": salidas agrupadas por observación (top 5 + "Otros (n)"), con la barra de fondo `--w`
 * proporcional a la mayor. Sin estado: sirve en servidor y cliente.
 */
export function RankingSalidas({ filas }: { filas: readonly FilaSalida[] }) {
  const items = agruparSalidas(filas);
  return (
    <ul className="rank">
      {items.length === 0 && <li className="muted" style={{ display: "block" }}>Sin salidas en el período.</li>}
      {items.map((x) => (
        <li key={`${x.otros ? "o" : "n"}-${x.nombre}`} className={x.otros ? "oth" : undefined} style={{ "--w": `${x.ancho}%` } as CSSProperties}>
          <span className="nm" title={x.nombre}>{x.nombre}</span>
          <span className="q num">{formatNum(x.cantidad)}<small>{`${x.pct}%`}</small></span>
        </li>
      ))}
    </ul>
  );
}
