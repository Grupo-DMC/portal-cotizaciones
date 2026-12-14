"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth/dal";
import { puedeUsarDemo } from "@/server/auth/demo";
import { borrarCookieSesion } from "@/server/auth/session";
import * as cmd from "@/server/data/commands";
import type { ActionState } from "./helpers";

type Estado = Promise<ActionState | undefined>;
const RECHAZO: ActionState = { error: "Las herramientas de demostración no están disponibles." };

/** "Pasar 3 días y volver a entrar": adelanta el reloj de la aplicación y cierra la sesión. */
export async function pasarDiasDemoAction(): Estado {
  if (!puedeUsarDemo(await requireUser())) return RECHAZO;
  await cmd.pasarDiasDemo(3);
  await borrarCookieSesion();
  redirect("/login");
}

export async function volverAHoyDemoAction(): Estado {
  if (!puedeUsarDemo(await requireUser())) return RECHAZO;
  await cmd.volverAHoyDemo();
  revalidatePath("/", "layout");
}

export async function restablecerDemoAction(): Estado {
  if (!puedeUsarDemo(await requireUser())) return RECHAZO;
  await cmd.restablecerDemo();
  revalidatePath("/", "layout");
  redirect("/inicio");
}
