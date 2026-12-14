import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CotizacionEditor, type ClienteOpc, type Inicial, type ModoEditor } from "@/components/cotizacion-editor";
import { puede, requirePermission } from "@/server/auth/dal";
import {
  documentoPorId, ejecutivoDeDocumento, folioSiguiente, listarClientes, listarSucursales, mapaPrecios, productosParaCotizar,
} from "@/server/data/queries";
import { nombreEstado } from "@/server/data/types";
import { hoy } from "@/server/reloj";
import { entero, href, type SearchParams } from "@/lib/urls";
import { PERMISOS_COTIZACION } from "@/lib/permisos";

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const sp = await searchParams;
  return { title: entero(sp, "editar") ? "Editar cotización" : entero(sp, "clonar") ? "Duplicar cotización" : "Nueva cotización" };
}

/**
 * Nueva cotización, `?editar=ID` y `?clonar=ID` (duplicar): una sola pantalla.
 * Crear y duplicar: fecha de hoy, estado Pendiente, ejecutivo = usuario conectado. Editar conserva folio, fecha, estado y ejecutivo.
 */
export default async function Cotizacion({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePermission(...PERMISOS_COTIZACION);
  const sp = await searchParams;
  const editarId = entero(sp, "editar");
  const clonarId = entero(sp, "clonar");
  const origenId = editarId ?? clonarId;
  const origen = origenId ? await documentoPorId(origenId) : null;

  if (origenId && !origen) redirect(href("/documentos", { ok: "no-existe" }));
  const edicion = editarId && origen ? origen : null;
  const modo: ModoEditor = edicion ? "editar" : origen ? "duplicar" : "nueva";

  const [clientes, sucursales, productos, precios, folioNuevo] = await Promise.all([
    listarClientes(),
    listarSucursales(),
    productosParaCotizar(origen?.lineas.flatMap((l) => (l.productoId ? [l.productoId] : [])) ?? []),
    mapaPrecios(),
    folioSiguiente(),
  ]);

  // Solo clientes activos; al editar se conservan los que el documento ya tenía (al duplicar, un cliente inactivo no se puede cotizar).
  const clientesOpc: ClienteOpc[] = clientes
    .filter((c) => c.activo || c.id === edicion?.clienteId || c.id === edicion?.clienteFinalId)
    .map((c) => ({
      id: c.id, razonSocial: c.razonSocial, rut: c.rut, direccion: c.direccion, comuna: c.comuna, contacto: c.contacto, email: c.email,
      region: c.region, telefono: c.telefono,
      tipo: c.tipo, asociados: c.clientesAsociados, listaPrecioId: c.listaPrecioId, listaNombre: c.lista,
      sucursales: sucursales
        .filter((s) => s.clienteId === c.id && (s.activo || s.id === edicion?.sucursalId))
        .map((s) => ({ id: s.id, nombre: s.nombre, direccion: s.direccion, casaMatriz: s.casaMatriz })),
    }));

  const inicial: Inicial | undefined = origen
    ? {
        clienteId: clientesOpc.some((c) => c.id === origen.clienteId) ? origen.clienteId : null,
        clienteFinalId: clientesOpc.some((c) => c.id === origen.clienteFinalId) ? origen.clienteFinalId : null,
        sucursalId: clientesOpc.some((c) => c.sucursales.some((s) => s.id === origen.sucursalId)) ? origen.sucursalId : null,
        proyecto: origen.proyecto,
        observaciones: origen.observaciones,
        lineas: origen.lineas.map((l) => ({
          productoId: l.productoId, codigo: l.codigo, descripcion: l.descripcion, cantidad: l.cantidad,
          valorNeto: l.valorNeto, descuento: l.descuento, origenPrecio: l.origenPrecio,
        })),
      }
    : undefined;

  return (
    <CotizacionEditor
      // Cambiar de documento (o de modo) dentro de la misma ruta vuelve a montar el formulario.
      key={`${modo}-${origen?.id ?? 0}`}
      modo={modo}
      documentoId={edicion?.id}
      clonadoDe={modo === "duplicar" ? origen?.id : undefined}
      folioOrigen={modo === "duplicar" ? origen?.folio : undefined}
      estadoNombre={edicion ? nombreEstado(edicion.estado) : undefined}
      tipoDocumento={edicion ? edicion.tipo : "COT"}
      // La fecha no es editable: al crear (o duplicar) es la de hoy; al editar se conserva la original.
      fecha={edicion ? edicion.fecha : hoy()}
      folio={edicion ? edicion.folio : folioNuevo}
      ejecutivo={edicion ? await ejecutivoDeDocumento(edicion) : user.nombre}
      clientes={clientesOpc}
      productos={productos}
      precios={precios}
      inicial={inicial}
      puedeCrearCliente={puede(user, 201)}
    />
  );
}
