export const IVA_PCT = 19;

export interface LineaCalculo { cantidad: number; valorNeto: number; descuento: number }

/** Redondea a centavos evitando artefactos de coma flotante (p. ej. 1,1 × 3 = 3,3000000000000003). */
export const aCentavos = (n: number) => Math.round((n + Math.sign(n) * Number.EPSILON) * 100) / 100;

/** true si el número tiene como máximo 2 decimales (cantidad y precio base del antiguo: decimal(…,2)). */
export const maxDosDecimales = (n: number) => Number.isFinite(n) && Math.abs(n * 100 - Math.round(n * 100)) < 1e-6;

/**
 * Cálculo de totales de una cotización.
 * Es la ÚNICA fórmula: la usa el editor en el navegador para mostrar el resultado
 * y el servidor para recalcular y guardar (nunca se confía en totales enviados).
 *
 * Cantidad y precio base admiten hasta 2 decimales; el total de línea, neto, IVA
 * y total se guardan en pesos enteros. El producto intermedio se lleva a centavos
 * antes de aplicar el descuento para que el redondeo final no dependa de errores
 * de punto flotante.
 */
export function calcularLinea(l: LineaCalculo) {
  const bruto = aCentavos(l.cantidad * l.valorNeto);
  const totalLinea = Math.round(aCentavos(bruto * (1 - l.descuento / 100)));
  // Precio unitario neto con descuento (puede tener decimales, como el precio base).
  const valorUnitario = l.cantidad > 0 ? aCentavos(l.valorNeto * (1 - l.descuento / 100)) : 0;
  return { totalLinea, valorUnitario };
}

/** Precio base del documento (antes de descuentos): Σ round(cantidad × precio base). */
export function precioBase(lineas: Pick<LineaCalculo, "cantidad" | "valorNeto">[]) {
  return lineas.reduce((t, l) => t + Math.round(aCentavos(l.cantidad * l.valorNeto)), 0);
}

/** Cuánto se rebajó: precio base − neto (nunca negativo). Solo se muestra si es mayor que 0. */
export function descuentos(lineas: Pick<LineaCalculo, "cantidad" | "valorNeto">[], neto: number) {
  return Math.max(0, precioBase(lineas) - neto);
}

export function calcularTotales(lineas: LineaCalculo[]) {
  const detalle = lineas.map(calcularLinea);
  const neto = detalle.reduce((t, d) => t + d.totalLinea, 0);
  const iva = Math.round((neto * IVA_PCT) / 100);
  return { detalle, base: precioBase(lineas), descuentos: descuentos(lineas, neto), neto, iva, total: neto + iva };
}
