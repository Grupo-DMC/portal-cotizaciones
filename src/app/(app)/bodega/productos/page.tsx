import type { Metadata } from "next";
import { PageHead } from "@/components/ui/server";
import { ProductosVista, type FilaProducto } from "@/components/bodega/productos-vista";
import { requirePermission } from "@/server/auth/dal";
import { listarProductos } from "@/server/data/queries";
import { entero, type SearchParams } from "@/lib/urls";

export const metadata: Metadata = { title: "Maestro de productos" };

export default async function Productos({ searchParams }: { searchParams: SearchParams }) {
  await requirePermission(104);
  const sp = await searchParams;
  const productos = await listarProductos();

  // Solo lo que usa la pantalla (sin la imagen en base64): todo el filtrado, orden y paginación ocurre en el cliente.
  const filas: FilaProducto[] = productos.map((p) => ({
    id: p.id,
    codigo: p.codigo,
    descripcion: p.descripcion,
    cantidad: p.cantidad,
    formato: p.formato,
    familia: p.familia,
    subfamilia: p.subfamilia,
    estado: p.estado,
    activo: p.activo,
    stock: p.stock,
  }));

  return (
    <div className="page" id="p-prod">
      <PageHead
        migas={[{ label: "Inicio", href: "/inicio" }, { label: "Bodega", href: "/bodega/inventario" }, { label: "Maestro de productos" }]}
        title="Maestro de productos"
        sub="Catálogo completo de códigos maestros. Abre cualquier producto para ver su ficha."
      />
      {/* `?ver=id` (enlaces antiguos) abre la ficha de ese producto al cargar. */}
      <ProductosVista filas={filas} verInicial={entero(sp, "ver")} />
    </div>
  );
}
