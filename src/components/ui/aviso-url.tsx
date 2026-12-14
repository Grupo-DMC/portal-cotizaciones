"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useAviso } from "./avisos";

/** Texto de la confirmación que una Server Action dejó en la URL (`?ok=`), según la pantalla. */
function mensaje(ruta: string, sp: URLSearchParams): string | null {
  const ok = sp.get("ok");
  const folio = /^\d{1,9}$/.test(sp.get("folio") ?? "") ? sp.get("folio") : null;
  if (ruta === "/comercial/clientes") {
    if (ok === "creado") return "Cliente creado";
    if (ok === "guardado") return "Cliente actualizado";
  }
  if (/^\/comercial\/clientes\/\d+\/sucursales$/.test(ruta)) {
    if (ok === "creado") return "Sucursal creada";
    if (ok === "guardado") return "Sucursal actualizada";
  }
  if (ruta === "/documentos") {
    // Estado y eliminar avisan desde el listado (sin cambiar de página); aquí llegan los que vienen del editor.
    if (ok === "cot-actualizada" && folio) return `Folio ${folio} actualizado`;
    if (ok === "cot-creada" && folio) return `Folio ${folio} guardado`;
    if (ok === "no-existe") return "El documento no existe o fue eliminado.";
  }
  return null;
}

/** Muestra la confirmación como aviso global y limpia la URL (recargar no la repite). */
export function AvisoUrl() {
  const ruta = usePathname();
  const sp = useSearchParams();
  const avisar = useAviso();

  useEffect(() => {
    const texto = mensaje(ruta, sp);
    if (!texto) return;
    avisar(texto);
    const url = new URL(window.location.href);
    for (const clave of ["ok", "a", "folio", "pdf", "descargar"]) url.searchParams.delete(clave);
    window.history.replaceState(null, "", url.pathname + url.search);
  }, [ruta, sp, avisar]);

  return null;
}
