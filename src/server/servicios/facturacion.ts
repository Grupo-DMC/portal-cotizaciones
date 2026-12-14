import "server-only";
import type { Documento } from "@/server/data/types";

/**
 * Punto de conexión con FACTURACIÓN. Se llama DESPUÉS de confirmar la acción "Mandar a facturar", con la
 * cotización ya actualizada (estado "Por facturar"). Si esta función falla, el cambio de estado ya quedó guardado.
 *
 * TODO(bodega/facturación): aquí se conectará el envío de la cotización al sistema de facturación
 * (datos del cliente, líneas, totales, orden de compra y las indicaciones que escribió el ejecutivo en la nota del seguimiento).
 * Hoy NO hace nada a propósito: la lógica se define cuando se acuerde la integración con facturación.
 */
export async function enviarAFacturacion(documento: Documento): Promise<void> {
  void documento;
}
