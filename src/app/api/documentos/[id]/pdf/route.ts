import { NextResponse } from "next/server";
import { getSessionUser, puede } from "@/server/auth/dal";
import { nombreArchivoDocumento } from "@/lib/documento-imprimible";
import { documentoImprimible } from "@/server/data/queries";
import { generarPdfCotizacion } from "@/server/pdf/cotizacion";

export const runtime = "nodejs";

/**
 * El PDF sale en trozos (respuesta en streaming): con varias imágenes de producto puede pesar más de
 * 4,5 MB, el máximo de una respuesta completa en Vercel.
 */
function porPartes(bytes: Uint8Array) {
  const TROZO = 64 * 1024;
  let desde = 0;
  return new ReadableStream<Uint8Array>({
    pull(c) {
      if (desde >= bytes.length) return c.close();
      c.enqueue(bytes.slice(desde, (desde += TROZO)));
    },
  });
}

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!puede(user, 301) && !puede(user, 302)) return NextResponse.json({ error: "Sin permiso" }, { status: 403 });

  const { id } = await ctx.params;
  if (!/^\d{1,9}$/.test(id)) return NextResponse.json({ error: "Identificador inválido" }, { status: 400 });
  const doc = await documentoImprimible(Number(id));
  if (!doc) return NextResponse.json({ error: "Documento no encontrado" }, { status: 404 });

  const bytes = await generarPdfCotizacion(doc);
  return new NextResponse(porPartes(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${nombreArchivoDocumento(doc.tipo, doc.folio)}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
