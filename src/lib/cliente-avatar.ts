/**
 * Lógica pura del avatar y del RUT del prototipo (`cotizaciones-dmc (1).html`, P L2848-2873).
 * Se copia tal cual para que iniciales y color coincidan con la demo; no depende del servidor.
 */

/** `rutClean`: solo dígitos y K, en mayúsculas. */
export const rutLimpio = (s: string): string => String(s).replace(/[^0-9kK]/g, "").toUpperCase();

/** `rutShow`: puntos y guion ("90.001.001-K"); si tiene menos de 2 caracteres útiles se deja el texto original. */
export function rutConPuntos(s: string): string {
  const c = rutLimpio(s);
  return c.length < 2 ? s : `${c.slice(0, -1).replace(/\B(?=(\d{3})+(?!\d))/g, ".")}-${c.slice(-1)}`;
}

const OMITIR = /^(de|del|la|las|el|los|y|e|spa|sa|ltda|limitada|eirl|s\.a\.|s\.p\.a\.)$/i;

/** `initials`: se descartan artículos y formas societarias; 1 palabra → sus 2 primeras letras; si no, la inicial de las 2 primeras. */
export function iniciales(razonSocial: string): string {
  const w = String(razonSocial).trim().split(/\s+/).filter((x) => x && !OMITIR.test(x));
  if (!w.length) return "";
  if (w.length === 1) return w[0].slice(0, 2).toUpperCase();
  return (w[0][0] + w[1][0]).toUpperCase();
}

/** Índice de color 0-4 (`p0`…`p4`): suma de `charCodeAt` del RUT limpio módulo 5; sin RUT, 0. */
export function paletaDeRut(rut: string | null | undefined): number {
  return (rut ? [...rutLimpio(rut)].reduce((a, ch) => a + ch.charCodeAt(0), 0) : 0) % 5;
}
