/** Utilidades para RUT chileno (módulo 11). */

export function limpiarRut(rut: string): string {
  return rut.replace(/[^0-9kK]/g, "").toUpperCase();
}

/**
 * Forma canónica para comparar RUTs: sin puntos, guiones ni espacios, K mayúscula y sin ceros
 * a la izquierda. "12.345.678-9", "12345678-9" y "123456789" producen el mismo valor.
 */
export function normalizarRut(rut: string): string {
  return limpiarRut(rut).replace(/^0+(?=\d)/, "");
}

/** true si ambos RUTs representan el mismo número, sin importar el formato con que se guardaron. */
export function mismoRut(a: string, b: string): boolean {
  const na = normalizarRut(a);
  return na !== "" && na === normalizarRut(b);
}

export function digitoVerificador(cuerpo: string): string {
  let suma = 0;
  let mult = 2;
  for (let i = cuerpo.length - 1; i >= 0; i--) {
    suma += Number(cuerpo[i]) * mult;
    mult = mult === 7 ? 2 : mult + 1;
  }
  const r = 11 - (suma % 11);
  return r === 11 ? "0" : r === 10 ? "K" : String(r);
}

export function validarRut(rut: string): boolean {
  // Solo dígitos, K, puntos, guion y espacios: no se aceptan otros caracteres que luego se descartarían.
  if (!/^[0-9kK.\-\s]+$/.test(rut)) return false;
  const l = normalizarRut(rut);
  if (l.length < 2 || l.length > 9) return false;
  const cuerpo = l.slice(0, -1);
  if (!/^\d+$/.test(cuerpo)) return false;
  return digitoVerificador(cuerpo) === l.slice(-1);
}

/** "761234567" → "76.123.456-7" */
export function formatearRut(rut: string): string {
  const l = normalizarRut(rut);
  if (l.length < 2) return rut;
  const cuerpo = l.slice(0, -1).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${cuerpo}-${l.slice(-1)}`;
}

/**
 * Validación del RUT de CLIENTES, con las reglas exactas de `rutOk` del prototipo:
 * se descarta todo lo que no sea dígito o K, quedan entre 7 y 9 caracteres (con el dígito verificador),
 * el cuerpo son solo dígitos y el DV calza (módulo 11). No quita ceros a la izquierda: "00090001001-K" es inválido.
 * `validarRut` (arriba) NO cambia: lo usan el login y el identificador.
 */
export function rutValidoPrototipo(rut: string): boolean {
  const c = limpiarRut(rut);
  if (c.length < 7 || c.length > 9) return false;
  const cuerpo = c.slice(0, -1);
  return /^\d+$/.test(cuerpo) && digitoVerificador(cuerpo) === c.slice(-1);
}
