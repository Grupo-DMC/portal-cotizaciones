import "server-only";
import { aCentavos } from "@/lib/calculo";
import { formatPrecio } from "@/lib/format";
import { validarPrecio } from "@/lib/validar-cliente";
import { ErrorCampos, ErrorNegocio } from "../errores";
import { repos } from "../repositorios";
import { notificar } from "./notificar";

export interface PrecioInput {
  listaId: number;
  productoId: number;
  precioLista: number;
  /** null = igual al de lista. */
  precioVenta: number | null;
}

/**
 * Agrega o actualiza el precio de un producto activo en una lista (identidad = productoId). Requiere el permiso 202
 * (lo exige la action). Valida con las mismas reglas y textos que el formulario ("Elige un producto.", ...).
 * Devuelve la línea guardada, si ya existía y cuántos clientes (activos e inactivos, como la demo) usan la lista.
 */
export function guardarPrecio(i: PrecioInput, actorId: number) {
  return repos().transaccion(async (tx) => {
    const v = validarPrecio(i);
    if (!v.datos) throw new ErrorCampos(v.errores);
    const lista = await tx.precios.listaPorId(i.listaId);
    if (!lista) throw new ErrorNegocio("La lista no existe.");
    const producto = await tx.productos.porId(v.datos.productoId);
    if (!producto?.activo) throw new ErrorCampos({ productoId: "El producto no existe o está inactivo." });
    const precioLista = aCentavos(v.datos.precioLista);
    const precioVenta = aCentavos(v.datos.precioVenta);
    const existente = (await tx.precios.lineas(i.listaId)).find((p) => p.productoId === producto.id);
    let id: number;
    if (existente) {
      await tx.precios.actualizarLinea(existente.id, { precioLista, precioVenta });
      id = existente.id;
    } else {
      id = (await tx.precios.crearLinea({
        listaId: lista.id, productoId: producto.id, codigo: producto.codigo, descripcion: producto.descripcion, precioLista, precioVenta,
      })).id;
    }
    await notificar(tx, {
      tipo: "precio", actorId, referencia: producto.codigo,
      verbo: existente ? ["cambió el precio de", "cambiaste el precio de"] : [`agregó a la lista ${lista.nombre}`, `agregaste a la lista ${lista.nombre}`],
      lugar: `${formatPrecio(precioVenta)} precio venta`, href: "/comercial/clientes",
    });
    const linea = { id, listaId: lista.id, productoId: producto.id, codigo: existente?.codigo ?? producto.codigo, descripcion: existente?.descripcion ?? producto.descripcion, precioLista, precioVenta };
    const clientesQueUsanLista = (await tx.clientes.listar()).filter((c) => c.listaPrecioId === lista.id).length;
    return { actualizada: !!existente, linea, clientesQueUsanLista };
  });
}
