/**
 * Datos de la empresa y textos fijos del documento (los de la demo, literales). Los usan la hoja en
 * pantalla (vista y vista previa) y el PDF. Módulo puro: sirve en el navegador y en el servidor.
 */
export const EMPRESA = {
  nombre: "COMERCIALIZADORA DMC S.P.A.",
  rut: "76.269.438-7",
  direccion: "Madrid 1269, Santiago",
  telefono: "+562 2 5555739",
  email: "info@grupodmc.cl",
  /** Ciudad de emisión: "Santiago, 7 de diciembre de 2026". */
  ciudad: "Santiago",
  /** Es la misma imagen que usa la demo en su barra (561×199). Archivo: public/img/dmc-barra.png. */
  logo: "/img/dmc-barra.png",
  logoAncho: 561,
  logoAlto: 199,
} as const;

export const GARANTIA = [
  "El tiempo de garantía de cada producto es por 1 año desde la fecha de instalación y firma de guía de recepción.",
  "Si la instalación de los productos es realizada por nuestra empresa, no se aceptará la devolución de aquellos productos que presenten daños o desperfectos ocurridos después de la instalación. Una vez instalados con aprobación del cliente, no tendrán derecho a devolución. Si son instalados por el cliente o terceros, no se aceptará devolución por daños posteriores.",
  "Quedan exceptuados de garantía productos con evidencia de intervención de terceros, daños físicos, humedad, cortes eléctricos, entre otros. La evaluación se realizará por personal de Grupo DMC.",
] as const;

export const TEXTOS_DOCUMENTO = {
  tituloGarantia: "Garantía de productos",
  sinObservaciones: "Sin observaciones.",
  pieMoneda: "Valores en pesos chilenos (CLP). Precios netos, más IVA.",
  pieEmpresa: `${EMPRESA.nombre} · R.U.T. ${EMPRESA.rut}`,
  contacto: `Tel. ${EMPRESA.telefono} · ${EMPRESA.email}`,
} as const;
