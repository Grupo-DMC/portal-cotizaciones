import type { FilaSucursal } from "@/lib/clientes";

/** Mismo orden que `sucursalesVista` en el servidor: orden de ingreso (id ascendente), como la demo. */
export const porIngreso = (a: FilaSucursal, b: FilaSucursal) => a.id - b.id;

/**
 * Incorpora una sucursal recién guardada a la lista de la pantalla sin esperar el re-render del servidor:
 * reemplaza la de igual id (o la agrega al final, por ser la de mayor id) y, como el servidor, una sola casa matriz por cliente (marcar una quita
 * la marca a las demás). No modifica la lista recibida.
 */
export function fusionarSucursal(lista: readonly FilaSucursal[], guardada: FilaSucursal): FilaSucursal[] {
  const otras = lista
    .filter((s) => s.id !== guardada.id)
    .map((s) => (guardada.casaMatriz && s.casaMatriz ? { ...s, casaMatriz: false } : s));
  return [...otras, guardada].sort(porIngreso);
}
