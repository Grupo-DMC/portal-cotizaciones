import { useId, type ReactNode } from "react";

export interface PropsControl {
  id: string;
  "aria-invalid"?: true;
  "aria-describedby"?: string;
}

/**
 * Etiqueta, control, ayuda y error de un campo.
 * El hijo es una función que recibe los atributos accesibles:
 * `<Campo etiqueta="Proyecto" error={e}>{(c) => <input {...c} className="input" />}</Campo>`
 */
export function Campo({
  etiqueta, requerido, ayuda, error, accion, className, children,
}: {
  etiqueta: ReactNode;
  requerido?: boolean;
  ayuda?: ReactNode;
  error?: string;
  /** Enlace alineado a la derecha del rótulo, p. ej. "+ Nuevo cliente". */
  accion?: ReactNode;
  className?: string;
  children: (control: PropsControl) => ReactNode;
}) {
  const id = useId();
  const errId = `${id}-err`;
  const ayudaId = `${id}-ayuda`;
  const describe = [error ? errId : null, ayuda ? ayudaId : null].filter(Boolean).join(" ");
  const rotulo = (
    <label htmlFor={id}>
      {etiqueta}
      {requerido && <span className="req" aria-hidden="true">*</span>}
    </label>
  );

  return (
    <div className={className ? `field ${className}` : "field"}>
      {accion ? <div className="field-top">{rotulo}{accion}</div> : rotulo}
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": describe || undefined })}
      {ayuda && <span id={ayudaId} className="hint">{ayuda}</span>}
      {error && <span id={errId} className="err">{error}</span>}
    </div>
  );
}
