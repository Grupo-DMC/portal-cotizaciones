/**
 * Utilidades puras de Bodega (sin servidor ni React), con las fórmulas exactas del prototipo.
 *
 * - `signed(n)`: "+170", "−15" (signo menos U+2212), "0".
 * - `fdate("2025-03-28")` → "28-03-2025" (= `formatFecha` de format.ts).
 * - `etiquetaMes(año, mes)`: "ene 25".
 * - `mesesDeMovimientos(filas)`: serie mensual {l, i, o} desde el mes más antiguo al más reciente, rellenando meses
 *   sin movimientos con 0 (como máximo `MESES_GRAFICO`). `filas` = `{ fecha: "AAAA-MM-DD", entrada, salida }`.
 * - `escalaFlujo(datos, avail)`: geometría del gráfico de pares (W, H, l, t, b, paso, max, gw, bw) y `y(v)`.
 * - `agruparSalidas(filas)`: ranking de salidas por observación (top 5 + "Otros (n)", porcentaje "<1").
 */
import { formatFecha, formatNum } from "./format";

const MENOS = "−";
export const MES_CORTO = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"] as const;

export const fdate = formatFecha;

export function signed(n: number): string {
  return (n > 0 ? "+" : n < 0 ? MENOS : "") + formatNum(Math.abs(n));
}

export const etiquetaMes = (anio: number, mes: number) => `${MES_CORTO[mes - 1]} ${String(anio).slice(2)}`;

export interface FilaFlujo { fecha: string; entrada: number; salida: number }
export interface MesFlujo { l: string; i: number; o: number }

/** Tope de la serie: un movimiento antiguo mal fechado (año 1900) no debe dibujar más de un siglo de meses. */
export const MESES_GRAFICO = 36;

export function mesesDeMovimientos(filas: readonly FilaFlujo[]): MesFlujo[] {
  if (filas.length === 0) return [];
  // Meses contados desde el año 0: así se restan y recorren sin armar fechas.
  const indice = (fecha: string) => Number(fecha.slice(0, 4)) * 12 + Number(fecha.slice(5, 7)) - 1;
  const sumas = new Map<number, { i: number; o: number }>();
  let min = Infinity;
  let max = -Infinity;
  for (const f of filas) {
    const n = indice(f.fecha);
    min = Math.min(min, n);
    max = Math.max(max, n);
    const x = sumas.get(n) ?? { i: 0, o: 0 };
    x.i += f.entrada;
    x.o += f.salida;
    sumas.set(n, x);
  }
  const meses: MesFlujo[] = [];
  for (let n = Math.max(min, max - MESES_GRAFICO + 1); n <= max; n++) {
    meses.push({ l: etiquetaMes(Math.floor(n / 12), (n % 12) + 1), ...(sumas.get(n) ?? { i: 0, o: 0 }) });
  }
  return meses;
}

export interface EscalaFlujo {
  W: number; H: number; l: number; t: number; b: number;
  paso: number; max: number; gw: number; bw: number;
  y: (v: number) => number;
}

/** `avail` = ancho disponible del contenedor; el gráfico crece (con scroll) si `l + n*84` lo supera. */
export function escalaFlujo(datos: readonly MesFlujo[], avail: number): EscalaFlujo {
  const l = 36, H = 270, t = 24, b = 50;
  const W = Math.max(avail, l + datos.length * 84);
  const top = (datos.length ? Math.max(...datos.map((d) => Math.max(d.i, d.o))) : 0) || 1;
  const pow = Math.pow(10, Math.floor(Math.log10(top / 3 || 1)));
  let paso = [1, 2, 2.5, 5, 10].map((k) => k * pow).filter((k) => k * 3 >= top)[0];
  paso = Math.max(1, Math.ceil(paso));
  const max = paso * 3;
  const gw = (W - l) / datos.length;
  const bw = Math.min(22, gw / 4);
  return { W, H, l, t, b, paso, max, gw, bw, y: (v) => t + (1 - v / max) * (H - t - b) };
}

export interface FilaSalida { salida: number; observacion: string }
export interface ItemSalida { nombre: string; cantidad: number; /** "12" o "<1" */ pct: string; /** 4–100 */ ancho: number; otros: boolean }

export function agruparSalidas(filas: readonly FilaSalida[]): ItemSalida[] {
  const g = new Map<string, number>();
  let tot = 0;
  for (const f of filas) {
    if (f.salida > 0) {
      g.set(f.observacion, (g.get(f.observacion) ?? 0) + f.salida);
      tot += f.salida;
    }
  }
  const arr = [...g].sort((a, b) => b[1] - a[1]);
  if (arr.length === 0) return [];
  const resto = arr.slice(5).reduce((a, x) => a + x[1], 0);
  const items: [string, number, boolean][] = arr.slice(0, 5).map(([n, q]) => [n, q, false]);
  if (resto) items.push([`Otros (${arr.length - 5})`, resto, true]);
  return items.map(([nombre, cantidad, otros]) => {
    const pct = Math.round((cantidad / tot) * 100);
    return { nombre, cantidad, pct: pct < 1 ? "<1" : String(pct), ancho: Math.min(Math.max(Math.round((cantidad / arr[0][1]) * 100), 4), 100), otros };
  });
}
