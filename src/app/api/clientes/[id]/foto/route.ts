import { NextResponse } from "next/server";
import { getSessionUser, puedeAlguno } from "@/server/auth/dal";
import { leerFoto, versionFoto } from "@/server/data/foto";
import { fotoDeCliente } from "@/server/data/queries";

export const runtime = "nodejs";

/**
 * Foto de un cliente. Las filas del maestro no llevan la foto (pesa hasta 700 000 caracteres por cliente): el navegador
 * la pide por <img src="/api/clientes/{id}/foto?v={fotoVersion}">. Es de solo lectura, así que va por Route Handler
 * y no por Server Action (las actions se despachan de a una).
 *
 * - 401 sin sesión, 403 si el rol no ve clientes (201, 301 o 302), 404 si no hay cliente o no tiene foto.
 * - Cache privado (nunca compartido). Con `?v=` (cambia cuando cambia la foto) puede cachearse un día; sin `?v=`
 *   se revalida siempre con el ETag (responde 304 si no cambió).
 */
const PERMISOS_VER_CLIENTES = [201, 301, 302] as const;

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!puedeAlguno(user, PERMISOS_VER_CLIENTES)) return NextResponse.json({ error: "Sin permiso" }, { status: 403 });

  const { id } = await ctx.params;
  if (!/^\d{1,9}$/.test(id)) return NextResponse.json({ error: "No encontrada" }, { status: 404 });
  const dataUrl = await fotoDeCliente(Number(id));
  const foto = leerFoto(dataUrl);
  if (!foto) return NextResponse.json({ error: "No encontrada" }, { status: 404 });

  const etag = `"${versionFoto(dataUrl)}"`;
  const conVersion = new URL(req.url).searchParams.has("v");
  const cabeceras = {
    ETag: etag,
    "Cache-Control": conVersion ? "private, max-age=86400" : "private, no-cache",
    "X-Content-Type-Options": "nosniff",
  };
  if (req.headers.get("if-none-match") === etag) return new NextResponse(null, { status: 304, headers: cabeceras });
  return new NextResponse(new Uint8Array(foto.bytes), {
    headers: { ...cabeceras, "Content-Type": foto.tipo, "Content-Length": String(foto.bytes.length) },
  });
}
