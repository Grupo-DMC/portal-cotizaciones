import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSessionUser, rutaSegura } from "@/server/auth/dal";
import { esModoDemo } from "@/server/auth/demo";
import { uno, type SearchParams } from "@/lib/urls";
import { Acceso } from "./login-form";

export const metadata: Metadata = { title: { absolute: "Cotizaciones" } };
export const viewport: Viewport = { colorScheme: "only light" };

export default async function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  // Con sesión abierta no se muestra el login. Se exceptúa la respuesta de la propia Server Action
  // (al crear la cookie Next vuelve a pintar esta página): ahí se debe ver "Acceso correcto".
  if (!(await headers()).has("next-action") && (await getSessionUser())) redirect("/inicio");
  const next = rutaSegura(uno(sp, "next")) ?? undefined;

  return <Acceso next={next} demo={esModoDemo()} anio={new Date().getFullYear()} />;
}
