"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Dialogo } from "./dialogo";

/** Diálogo ligado a la URL: al cerrarlo navega a `closeHref`. */
export function Modal({ title, closeHref, wide, children }: { title: string; closeHref: string; wide?: boolean; children: ReactNode }) {
  const router = useRouter();
  return (
    <Dialogo titulo={title} ancho={wide ? "doc" : "st"} alCerrar={() => router.push(closeHref, { scroll: false })}>
      {children}
    </Dialogo>
  );
}
