"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Dialogo } from "./dialogo";

/** Botón que pide confirmación en un diálogo antes de ejecutar la acción (acciones destructivas). */
export function ConfirmForm({
  action,
  mensaje,
  children,
  className = "link-action danger",
  titulo = "Confirmar",
  textoConfirmar,
}: {
  action: () => Promise<void>;
  mensaje: string;
  children: ReactNode;
  className?: string;
  titulo?: string;
  textoConfirmar?: string;
}) {
  const [abierto, setAbierto] = useState(false);
  const cerrar = () => setAbierto(false);

  return (
    <>
      <button type="button" className={className} onClick={() => setAbierto(true)}>
        {children}
      </button>
      {abierto && (
        <Dialogo
          titulo={titulo}
          ancho="sm"
          alCerrar={cerrar}
          pie={
            <>
              <button type="button" className="btn sec" data-autofocus onClick={cerrar}>
                Cancelar
              </button>
              <form action={action}>
                <Confirmar alTerminar={cerrar}>{textoConfirmar ?? children}</Confirmar>
              </form>
            </>
          }
        >
          <p className="modal-text">{mensaje}</p>
        </Dialogo>
      )}
    </>
  );
}

function Confirmar({ children, alTerminar }: { children: ReactNode; alTerminar: () => void }) {
  const { pending } = useFormStatus();
  const enviando = useRef(false);

  // Si la fila sigue en pantalla tras la acción, el diálogo se cierra solo.
  useEffect(() => {
    if (enviando.current && !pending) alTerminar();
    enviando.current = pending;
  }, [pending, alTerminar]);

  return (
    <button type="submit" className="btn danger" disabled={pending} aria-busy={pending}>
      {pending ? "Procesando…" : children}
    </button>
  );
}
