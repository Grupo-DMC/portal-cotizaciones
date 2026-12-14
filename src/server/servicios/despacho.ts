import "server-only";
import type { Documento } from "@/server/data/types";

/**
 * Punto de conexión con DESPACHO (bodega). Se llama DESPUÉS de confirmar la acción "Mandar a despacho", con la
 * cotización ya actualizada (estado "Por despachar"). Si esta función falla, el cambio de estado ya quedó guardado.
 *
 * TODO(bodega/facturación): aquí se conectará la creación de la orden de despacho en el módulo de bodega
 * (productos, cantidades, dirección y contacto de entrega, indicaciones que escribió el ejecutivo en la nota del seguimiento).
 * Hoy NO hace nada a propósito: la lógica se define cuando se acuerde la integración con bodega.
 */
export async function enviarADespacho(documento: Documento): Promise<void> {
  void documento;
}
