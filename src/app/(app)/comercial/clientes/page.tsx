import type { Metadata } from "next";
import { ClientesVista } from "@/components/clientes/clientes-vista";
import { entero, uno, type SearchParams } from "@/lib/urls";
import { puede, requirePermission } from "@/server/auth/dal";
import { catalogosCliente, listarClientesVista } from "@/server/data/queries";

export const metadata: Metadata = { title: "Maestro de clientes" };

export default async function Clientes({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePermission(201);
  const sp = await searchParams;
  // Filas livianas (sin foto: la sirve /api/clientes/[id]/foto): el filtrado, orden y paginación ocurren en el navegador.
  const [filas, catalogos] = await Promise.all([listarClientesVista(), catalogosCliente()]);

  return (
    <div className="page" id="p-cli">
      {/* `?ver=ID`, `?editar=ID` y `?nuevo=1` (enlaces antiguos) solo fijan el estado inicial de las ventanas. */}
      <ClientesVista
        filas={filas}
        catalogos={catalogos}
        puedeEditarPrecios={puede(user, 202)}
        verInicial={entero(sp, "ver")}
        editarInicial={entero(sp, "editar")}
        nuevoInicial={uno(sp, "nuevo") === "1"}
      />
    </div>
  );
}
