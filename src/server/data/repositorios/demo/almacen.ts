import "server-only";
import type {
  Bodega, Cliente, Documento, Familia, ListaPrecio, Movimiento, Notificacion, PrecioItem,
  PreferenciasNotificacion, Producto, Rol, Saldo, Seguimiento, Subfamilia, Sucursal, Usuario,
} from "../../types";
import { crearSemilla } from "./semilla";

/** Almacén en memoria. Solo la implementación demo lo conoce. */
export interface Almacen {
  roles: Rol[];
  usuarios: Usuario[];
  clientes: Cliente[];
  sucursales: Sucursal[];
  listas: ListaPrecio[];
  precios: PrecioItem[];
  familias: Familia[];
  subfamilias: Subfamilia[];
  productos: Producto[];
  bodegas: Bodega[];
  /** El saldo se deriva de entradas y salidas al entregarlo. */
  saldos: Omit<Saldo, "saldo">[];
  movimientos: Movimiento[];
  documentos: Documento[];
  seguimientos: Seguimiento[];
  notificaciones: Notificacion[];
  preferencias: PreferenciasNotificacion[];
  /** Último valor entregado por cada secuencia (como IDENTITY / SEQUENCE). */
  seq: Record<"cliente" | "sucursal" | "precio" | "documento" | "folio" | "seguimiento" | "notificacion", number>;
}

// Sobrevive a las recargas en caliente de Next y se reinicia al reiniciar el servidor.
const g = globalThis as unknown as { __dmcDemo?: Almacen };

export function almacen(): Almacen {
  g.__dmcDemo ??= crearSemilla();
  // El servidor de desarrollo conserva el almacén entre recargas: completa usuarios sembrados antes de
  // que existieran el nombre de acceso y el RUT, sin perder el resto de los datos.
  if (g.__dmcDemo.usuarios.some((u) => u.usuario === undefined)) g.__dmcDemo.usuarios = crearSemilla().usuarios;
  return g.__dmcDemo;
}

export function reiniciarAlmacen() {
  g.__dmcDemo = undefined;
}
