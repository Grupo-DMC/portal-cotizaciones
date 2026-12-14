import { NextResponse } from "next/server";
import { getSessionUser, puedeAlguno } from "@/server/auth/dal";
import { PERMISOS_COTIZACION } from "@/lib/permisos";
import { leerFoto } from "@/server/data/foto";
import { imagenDeProducto } from "@/server/data/queries";

export const runtime = "nodejs";

/**
 * Imagen de un producto, para la hoja del documento en el navegador (vista y vista previa). Las hojas
 * llevan la dirección y no los bytes, para que la respuesta no crezca con cada línea.
 * `?v=` cambia cuando cambia la imagen, así que puede cachearse un día.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!puedeAlguno(user, [...PERMISOS_COTIZACION, 302])) return NextResponse.json({ error: "Sin permiso" }, { status: 403 });

  const { id } = await ctx.params;
  if (!/^\d{1,9}$/.test(id)) return NextResponse.json({ error: "No encontrada" }, { status: 404 });
  const imagen = leerFoto(await imagenDeProducto(Number(id)));
  if (!imagen) return NextResponse.json({ error: "No encontrada" }, { status: 404 });

  return new NextResponse(new Uint8Array(imagen.bytes), {
    headers: {
      "Content-Type": imagen.tipo,
      "Content-Length": String(imagen.bytes.length),
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
