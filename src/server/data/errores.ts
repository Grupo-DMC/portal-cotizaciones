/** Error de una regla de negocio: su mensaje se muestra al usuario. */
export class ErrorNegocio extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = "ErrorNegocio";
  }
}

/**
 * Error de negocio asociado a campos del formulario: `errores` = campo -> mensaje exacto de la demo.
 * Se trata como ErrorNegocio (mensaje general = el primero) pero las actions de Comercial lo devuelven por campo.
 */
export class ErrorCampos extends ErrorNegocio {
  readonly errores: Record<string, string>;
  constructor(errores: Record<string, string>) {
    super(Object.values(errores)[0] ?? "Revisa los campos marcados.");
    this.name = "ErrorCampos";
    this.errores = errores;
  }
}
