/** Reglas puras de precios: las usan el editor (navegador) y el servidor. */
import type { OrigenPrecio } from "@/server/data/types";

/** Precio que se sugiere desde una línea de lista: venta; si no hay, lista; si no hay ninguno, null. */
export function precioSugerido(item: { precioLista: number; precioVenta: number } | null | undefined): number | null {
  if (!item) return null;
  if (item.precioVenta > 0) return item.precioVenta;
  return item.precioLista > 0 ? item.precioLista : null;
}

/**
 * Precio de una línea al cambiar de cliente.
 * - Un precio editado no se toca.
 * - Con precio en la lista nueva, se usa ese.
 * - Sin precio en la lista nueva: una línea cargada desde un documento (editar o duplicar) conserva
 *   su precio (nunca queda en $0); una línea nueva queda "sin precio".
 */
export function repreciar(
  linea: { valorNeto: number; origenPrecio: OrigenPrecio; deDocumento: boolean },
  precioNuevo: number | null,
): { valorNeto: number; origenPrecio: OrigenPrecio } {
  if (linea.origenPrecio === "editado") return { valorNeto: linea.valorNeto, origenPrecio: "editado" };
  if (precioNuevo != null) return { valorNeto: precioNuevo, origenPrecio: "lista" };
  if (linea.deDocumento && linea.valorNeto > 0) return { valorNeto: linea.valorNeto, origenPrecio: "editado" };
  return { valorNeto: 0, origenPrecio: "sin-precio" };
}
