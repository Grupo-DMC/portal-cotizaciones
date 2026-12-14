import { NextResponse } from "next/server";
import { getSessionUser } from "@/server/auth/dal";
import { bandejaDe } from "@/server/data/queries";

/**
 * Consulta periódica de la campana. Es de solo lectura y va por Route Handler (no por Server Action)
 * porque las actions se despachan de a una por navegador y retrasarían las del usuario.
 */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  return NextResponse.json(await bandejaDe(user), { headers: { "Cache-Control": "no-store" } });
}
