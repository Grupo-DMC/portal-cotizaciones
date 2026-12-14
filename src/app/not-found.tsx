import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";

export const metadata: Metadata = { title: "Página no encontrada" };

export default async function NoEncontrada() {
  // La CSP usa un nonce por solicitud: prerenderizada, esta página tendría sus scripts bloqueados.
  await connection();
  return (
    <main className="wrap">
      <div className="panel empty">
        <b>Página no encontrada</b>
        La dirección no existe o ya no está disponible.
        <div className="empty-actions">
          <Link href="/inicio" className="btn pri">Ir al inicio</Link>
        </div>
      </div>
    </main>
  );
}
