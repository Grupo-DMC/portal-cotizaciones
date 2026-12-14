/**
 * Exportación a CSV en el navegador (el prototipo: `DMC.csv`). Solo para llamar desde componentes de cliente.
 *
 * `descargarCsv(nombre, columnas, filas, fecha?)`: genera `{nombre}-{AAAA-MM-DD}.csv` con separador `;`,
 * saltos `\r\n` y BOM UTF-8 (Excel lo abre directo), y lo descarga con un Blob. Devuelve la cantidad de filas
 * para que la vista avise "Se exportaron N fila(s)" con `useAviso`.
 * Sanitización de fórmulas: los TEXTOS que empiezan con `=`, `+`, `-`, `@`, tab o CR se prefijan con `'`
 * (los números, incluso negativos, no). Entrecomilla si la celda contiene `;`, `"`, CR o LF.
 */
export type CeldaCsv = string | number | boolean | null | undefined;

export function celdaCsv(v: CeldaCsv): string {
  let x = v == null ? "" : String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(x)) x = `'${x}`;
  return /[;"\r\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x;
}

export function textoCsv(columnas: readonly string[], filas: readonly (readonly CeldaCsv[])[]): string {
  return "﻿" + [columnas, ...filas].map((f) => f.map(celdaCsv).join(";")).join("\r\n");
}

function hoyLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function descargarCsv(nombre: string, columnas: readonly string[], filas: readonly (readonly CeldaCsv[])[], fecha: string = hoyLocal()): number {
  const blob = new Blob([textoCsv(columnas, filas)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${nombre}-${fecha}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return filas.length;
}
