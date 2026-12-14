/** Utilidades de texto para búsquedas y nombres. */

/** Minúsculas y sin acentos. */
export const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

export function coincide(q: string | undefined, ...campos: (string | number | null | undefined)[]) {
  if (!q) return true;
  const n = norm(q.trim());
  if (!n) return true;
  return campos.some((c) => c != null && norm(String(c)).includes(n));
}

export function nombreCompleto(u: { nombre: string; apPaterno: string }) {
  return `${u.nombre} ${u.apPaterno}`.trim();
}
