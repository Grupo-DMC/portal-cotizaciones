import type { Metadata } from "next";
import { MovimientosVista } from "@/components/bodega/movimientos-vista";
import { EstadoVacio, PageHead } from "@/components/ui/server";
import { requirePermission } from "@/server/auth/dal";
import { inventario, listarBodegas, movimientosFiltrados, productoPorId, saldoTotal } from "@/server/data/queries";
import { entero, type SearchParams } from "@/lib/urls";

export const metadata: Metadata = { title: "Movimientos por producto" };

export default async function Movimientos({ searchParams }: { searchParams: SearchParams }) {
  await requirePermission(103);
  const sp = await searchParams;
  const pedido = entero(sp, "producto");

  // El producto es obligatorio: el pedido por la URL si existe, si no el primero de los que tienen saldo (como el prototipo).
  const conSaldo = await inventario();
  const elegido =
    conSaldo.find((p) => p.id === pedido) ??
    (pedido ? await productoPorId(pedido) : undefined) ??
    conSaldo[0];

  if (!elegido) {
    return (
      <div className="page" id="p-mov">
        <PageHead
          migas={[{ label: "Inicio", href: "/inicio" }, { label: "Bodega", href: "/bodega/inventario" }, { label: "Movimientos" }]}
          title="Movimientos por producto"
          sub="Qué entró y qué salió de bodega, hacia dónde y quién lo registró."
        />
        <section className="panel"><EstadoVacio titulo="Sin productos">No hay productos con control de stock.</EstadoVacio></section>
      </div>
    );
  }

  const [movimientos, bodegas, stock] = await Promise.all([
    movimientosFiltrados({ productoId: elegido.id }),
    listarBodegas(),
    saldoTotal(elegido.id),
  ]);
  // Un producto pedido por la URL que no figura entre los de saldo se agrega a la lista para poder mostrarlo.
  const opciones = conSaldo.some((p) => p.id === elegido.id) ? conSaldo : [elegido, ...conSaldo];

  return (
    <div className="page" id="p-mov">
      <MovimientosVista
        producto={{ id: elegido.id, codigo: elegido.codigo, descripcion: elegido.descripcion, stock }}
        productos={opciones.map((p) => ({ value: p.id, label: `${p.codigo} · ${p.descripcion}` }))}
        bodegas={bodegas.map((b) => ({ id: b.id, nombre: b.nombre }))}
        movimientos={movimientos.map((m) => ({
          id: m.id,
          fecha: m.fecha.slice(0, 10),
          bodegaId: m.bodegaId,
          bodega: m.bodega,
          documento: [m.tipoDocumento, m.numeroDocumento].filter(Boolean).join(" "),
          entrada: m.entrada,
          salida: m.salida,
          observacion: m.observacion,
          usuario: m.usuarioId ? m.usuario : "",
        }))}
      />
    </div>
  );
}
