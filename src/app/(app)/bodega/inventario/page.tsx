import type { Metadata } from "next";
import { InventarioVista } from "@/components/bodega/inventario-vista";
import { requirePermission } from "@/server/auth/dal";
import { inventario } from "@/server/data/queries";

export const metadata: Metadata = { title: "Inventario" };

export default async function Inventario() {
  await requirePermission(101);
  // Todo el conjunto: el filtrado, el orden y el conteo de los KPI se hacen en el cliente, en vivo.
  const filas = await inventario();

  return (
    <div className="page" id="p-inv">
      <InventarioVista
        filas={filas.map((x) => ({
          id: x.id,
          familiaId: x.familiaId,
          familia: x.familia,
          codigo: x.codigo,
          descripcion: x.descripcion,
          estado: x.estado,
          total: x.total,
        }))}
      />
    </div>
  );
}
