import { NextResponse } from "next/server";
import { getSessionUser, puede } from "@/server/auth/dal";
import { clientesParaExportar, inventario } from "@/server/data/queries";
import { hoy } from "@/server/reloj";

export const runtime = "nodejs";

/**
 * Exporta CSV (UTF-8 con BOM, se abre directo en Excel).
 * Protección contra inyección de fórmulas: las celdas de texto que empiezan con = + - @ se prefijan con '.
 */
function celda(v: string | number | boolean | null | undefined): string {
  let s = v == null ? "" : String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",;\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
const fila = (xs: (string | number | boolean | null | undefined)[]) => xs.map(celda).join(";");

export async function GET(req: Request, ctx: { params: Promise<{ tipo: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const { tipo } = await ctx.params;
  const url = new URL(req.url);
  const q = url.searchParams.get("q")?.slice(0, 80) || undefined;
  const fam = /^\d{1,9}$/.test(url.searchParams.get("familia") ?? "") ? Number(url.searchParams.get("familia")) : undefined;

  let lineas: string[];
  if (tipo === "inventario" && puede(user, 101)) {
    const xs = await inventario(q, fam);
    // Mismas columnas que el Excel del antiguo (Inventarios.aspx.cs).
    lineas = [fila(["Familia", "Código", "Descripción", "Saldo"]), ...xs.map((x) => fila([x.codigoFamilia, x.codigo, x.descripcion, x.total]))];
  } else if (tipo === "clientes" && puede(user, 201)) {
    // Mismas columnas y orden que la vista Datos_Excel_Cliente del sistema antiguo; al final se agregan lista y estado.
    const xs = await clientesParaExportar(q);
    lineas = [
      fila(["RUT Cliente", "Razón Social", "Encargado Local", "Teléfono Comercial", "Email", "Dirección", "Región", "Comuna", "Nombre Vendedor", "Lista de precios", "Activo"]),
      ...xs.map((x) => fila([x.rut, x.razonSocial, x.encargado, x.telefono, x.email, x.direccion, x.region, x.comuna, x.ejecutivo, x.lista, x.activo ? "Sí" : "No"])),
    ];
  } else {
    return NextResponse.json({ error: "Exportación no disponible o sin permiso" }, { status: 403 });
  }

  return new NextResponse("﻿" + lineas.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${tipo}-${hoy()}.csv"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
