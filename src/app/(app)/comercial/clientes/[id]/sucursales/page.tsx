import type { Metadata } from "next";
import { SucursalesVista } from "@/components/clientes/sucursales-vista";
import { requirePermission } from "@/server/auth/dal";
import { clienteResumen, sucursalesVista } from "@/server/data/queries";
import { entero, uno, type SearchParams } from "@/lib/urls";

export const metadata: Metadata = { title: "Sucursales del cliente" };

export default async function Sucursales({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SearchParams }) {
  await requirePermission(201);
  const { id } = await params;
  const sp = await searchParams;
  // Un id inválido o inexistente NO es un 404: la demo muestra "Cliente no encontrado" dentro de la misma pantalla.
  const clienteId = /^\d{1,9}$/.test(id) ? Number(id) : 0;
  const [resumen, sucursales] = clienteId ? await Promise.all([clienteResumen(clienteId), sucursalesVista(clienteId)]) : [null, []];

  return (
    <div className="page" id="p-suc">
      {/* `?nueva=1` / `?editar=ID` (enlaces antiguos) solo abren el formulario al cargar. */}
      <SucursalesVista
        key={resumen?.id ?? "sin-cliente"}
        resumen={resumen}
        sucursales={resumen ? sucursales : []}
        inicial={{ nueva: uno(sp, "nueva") === "1", editar: entero(sp, "editar") }}
      />
    </div>
  );
}
