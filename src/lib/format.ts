const clp = new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP", maximumFractionDigits: 0 });
const num = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 2 });

export const formatCLP = (n: number) => clp.format(Math.round(n)).replace(/ /g, " ");
export const formatNum = (n: number) => num.format(n);

const clpDec = new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP", minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Precio que puede tener decimales: entero → $1.234; con decimales → $1.234,50 (siempre 2). */
export const formatPrecio = (n: number) => {
  const c = Math.round(n * 100) / 100;
  return Number.isInteger(c) ? formatCLP(c) : clpDec.format(c).replace(/ /g, " ");
};

/** "2026-11-18" → "18-11-2026" (solo parte de fecha, sin zonas horarias). */
export function formatFecha(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}-${m}-${y}`;
}

/** "2026-12-07" → "07/12/26" (listado de documentos y ventanas). */
export function formatFechaCorta(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y.slice(2)}`;
}

/** "2026-12-07" → "7 de diciembre de 2026" (encabezado del documento y PDF). */
export function formatFechaLarga(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return `${d} de ${MESES[m - 1].toLowerCase()} de ${y}`;
}

export function formatHora(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export const MESES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];
