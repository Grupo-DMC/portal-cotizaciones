"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

const Avisar = createContext<(texto: string) => void>(() => {});

/** `const avisar = useAviso(); avisar("Cliente creado");` */
export const useAviso = () => useContext(Avisar);

const DURACION = 2200;
/** Lo que tarda la transición de salida (ver `.toast` en globals.css). */
const SALIDA = 200;

/** Aviso breve inferior. Usa `popover` para quedar visible también sobre los diálogos. */
export function AvisosProvider({ children }: { children: ReactNode }) {
  const [aviso, setAviso] = useState({ texto: "", n: 0 });
  const ref = useRef<HTMLDivElement>(null);
  const avisar = useCallback((texto: string) => setAviso((a) => ({ texto, n: a.n + 1 })), []);

  useEffect(() => {
    const el = ref.current;
    if (!aviso.texto || !el?.showPopover) return;
    // Reabrirlo lo deja por encima de un diálogo que se haya abierto después del aviso anterior.
    if (el.matches(":popover-open")) el.hidePopover();
    el.showPopover();
    void el.offsetWidth; // fija el estado inicial para que la entrada se anime
    el.classList.add("show");
    const salir = setTimeout(() => el.classList.remove("show"), DURACION);
    const cerrar = setTimeout(() => el.hidePopover(), DURACION + SALIDA);
    return () => {
      clearTimeout(salir);
      clearTimeout(cerrar);
    };
  }, [aviso]);

  return (
    <Avisar.Provider value={avisar}>
      {children}
      <div ref={ref} popover="manual" className="toast" aria-hidden="true">
        {aviso.texto}
      </div>
      <div className="sr-only" role="status">
        <span key={aviso.n}>{aviso.texto}</span>
      </div>
    </Avisar.Provider>
  );
}
