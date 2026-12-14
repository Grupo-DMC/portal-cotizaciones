/**
 * Stock con su nivel, como el prototipo (reemplaza a `saldo-semaforo.tsx`). Sin estado: sirve en servidor y cliente.
 *
 * - `NivelStock({ saldo })`: `<span class="stock"><b class="num">{saldo}</b><span class="pill {nivel}">{etiqueta}</span></span>`.
 *   Niveles de `nivelStock` (types.ts): cero (<=0), bajo (<=200), medio (<=1000), alto. `sinPill` deja solo el número.
 *   Los estilos `.stock` van bajo `#p-inv` (y `.cards`): la página debe tener `<div class="page" id="p-inv">`.
 * - `ETIQUETA_NIVEL`: texto de cada nivel ("Sin stock", "Stock bajo", "Medio", "Alto").
 * - `LeyendaStock()`: `<span class="legend">` con 3 puntos de 8 px (rojo, ámbar, verde) para el pie `.tfoot`.
 * - `esStockSuficiente(saldo)`: grupo "ok" de los KPI de Inventario (medio + alto, es decir más de 200).
 */
import { formatNum } from "@/lib/format";
import { nivelStock } from "@/server/data/types";

export type NivelDeStock = ReturnType<typeof nivelStock>;

export const ETIQUETA_NIVEL: Record<NivelDeStock, string> = {
  cero: "Sin stock",
  bajo: "Stock bajo",
  medio: "Medio",
  alto: "Alto",
};

export const esStockSuficiente = (saldo: number) => {
  const n = nivelStock(saldo);
  return n === "medio" || n === "alto";
};

export function NivelStock({ saldo, sinPill }: { saldo: number; sinPill?: boolean }) {
  const nivel = nivelStock(saldo);
  return (
    <span className="stock">
      <b className="num">{formatNum(saldo)}</b>
      {!sinPill && <span className={`pill ${nivel}`}>{ETIQUETA_NIVEL[nivel]}</span>}
    </span>
  );
}

export function LeyendaStock() {
  return (
    <span className="legend">
      <span><i style={{ background: "var(--red)" }} />Sin stock / bajo</span>
      <span><i style={{ background: "var(--amber-bar)" }} />Medio (hasta 1.000)</span>
      <span><i style={{ background: "var(--green)" }} />Alto</span>
    </span>
  );
}
