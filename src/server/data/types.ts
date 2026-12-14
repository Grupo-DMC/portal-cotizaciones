/**
 * Modelos del dominio. Son datos planos (sin lógica de almacenamiento) pensados para mapear
 * directo a la BD (esquema `cotizaciones`, ver sql/01_esquema). Se pueden importar desde componentes de cliente.
 *
 * Fechas: "YYYY-MM-DD" para fechas y "YYYY-MM-DDTHH:mm:ss" (hora de Chile, sin zona) para
 * instantes, como `datetime` en SQL Server. El "hoy" sale siempre de src/server/reloj.ts.
 */

/* ----------------------------------------------------------------- Documentos */

/**
 * Estados de documento: el catálogo vive en src/lib/estados.ts (una sola definición para estados y acciones de seguimiento).
 * No hay restricción por rol y un documento en cualquier estado (también Facturada) se puede editar.
 */
export { ESTADOS, CODIGOS_ESTADO, nombreEstado, type EstadoCodigo } from "@/lib/estados";
import type { EstadoCodigo } from "@/lib/estados";
/** `sercue` es el código de DOC_ADMINISTRATIVO.SERCUE. El de la nota de venta está por confirmar en COD_SII. */
export const TIPOS_DOCUMENTO = [
  { codigo: "COT", nombre: "Cotización", sercue: "0046", habilitado: true },
  { codigo: "NV", nombre: "Nota de venta", sercue: null, habilitado: false },
] as const;
export type TipoDocumento = (typeof TIPOS_DOCUMENTO)[number]["codigo"];
export const nombreTipoDocumento = (c: string) => TIPOS_DOCUMENTO.find((t) => t.codigo === c)?.nombre ?? c;

/** De dónde salió el precio base de una línea. Un precio "editado" nunca se recalcula. */
export type OrigenPrecio = "lista" | "editado" | "sin-precio";

export interface DocLinea {
  /** Número de línea (LINEA). */
  linea: number;
  /** ID_MAESTRO; null en líneas libres (servicios, ítems sin producto). */
  productoId: number | null;
  codigo: string;
  descripcion: string;
  cantidad: number;
  /** Precio base neto antes de descuento (columna ValorNeto). */
  valorNeto: number;
  /** Porcentaje 0-100. */
  descuento: number;
  /** Precio unitario neto con descuento (VALOR_UNITARIO). */
  valorUnitario: number;
  totalLinea: number;
  origenPrecio: OrigenPrecio;
}

export interface Documento {
  id: number;
  /** Correlativo único; no se reutiliza aunque el documento esté inactivo. */
  folio: number;
  tipo: TipoDocumento;
  /** Fecha del documento (FECHA_DOCUMENTO). */
  fecha: string;
  /** Instante de registro (FECHA_INSERT). */
  creadoEn: string;
  estado: EstadoCodigo;
  /** false = eliminado (borrado lógico; nunca se borra la fila). */
  activo: boolean;
  /** Cliente a cuyo nombre va el documento, más la copia de sus datos al momento de cotizar. */
  clienteId: number;
  razonSocial: string;
  rut: string;
  direccion: string;
  telefono: string;
  /** Cliente final (solo cuando el cliente es una constructora). */
  clienteFinalId: number | null;
  clienteFinalRazonSocial: string;
  clienteFinalRut: string;
  /** Sucursal del cliente final si lo hay; si no, del cliente. */
  sucursalId: number | null;
  proyecto: string;
  /** Usuario que emitió el documento (ID_USUARIO). */
  ejecutivoId: number;
  observaciones: string;
  /** Totales guardados: se calculan al guardar y no se recalculan al leer. */
  neto: number;
  iva: number;
  total: number;
  lineas: DocLinea[];
  /** Fecha del último seguimiento; null si nunca se ha hecho. */
  ultimoSeguimiento: string | null;
}

/** Texto que se muestra de cada entrada del historial. CAMBIO_ESTADO queda solo para los registros antiguos. */
export const ACCIONES_SEGUIMIENTO = {
  CREAR: "Creación",
  DUPLICAR: "Creación (duplicado)",
  EDITAR: "Editó la cotización",
  ENVIAR: "Enviada al cliente",
  APROBAR: "El cliente aprobó",
  RECHAZAR: "El cliente rechazó",
  DESPACHO: "Mandada a despacho",
  FACTURAR: "Mandada a facturar",
  SIN_NOVEDAD: "Sin novedades",
  CAMBIO_ESTADO: "Cambio de estado",
  ELIMINAR: "Eliminación",
} as const;
export type AccionSeguimiento = keyof typeof ACCIONES_SEGUIMIENTO;

/** Historial de seguimiento de un documento (equivale a AUDITORIA_DOCUMENTO más una nota). */
export interface Seguimiento {
  id: number;
  documentoId: number;
  fecha: string;
  usuarioId: number;
  accion: AccionSeguimiento;
  estadoAnterior: EstadoCodigo | null;
  estadoNuevo: EstadoCodigo | null;
  nota: string;
}

/* --------------------------------------------------------------------- Inicio */

/** Filtros de "Documentos recientes". */
export type FiltroRecientes = "todos" | "P" | "E" | "A" | "PD" | "PF";

/** Fila de "Documentos recientes": solo lo que la pantalla muestra. */
export interface FilaReciente {
  id: number;
  folio: number;
  fecha: string;
  razonSocial: string;
  /** "" si no es una cotización de constructora. */
  clienteFinal: string;
  proyecto: string;
  vendedor: string;
  neto: number;
  estado: EstadoCodigo;
  /** Días sin seguimiento si requiere recordatorio; null si no. */
  diasPendiente: number | null;
}

/* ------------------------------------------------------------------- Usuarios */

export interface Rol {
  id: number;
  nombre: string;
  /** Códigos de página permitidos (ver src/lib/permisos.ts). */
  paginas: number[];
  /** Estados permitidos al rol. Se conserva el dato; hoy NO se aplica ninguna restricción. */
  estados: EstadoCodigo[];
  activo: boolean;
}

export interface Usuario {
  id: number;
  nombre: string;
  apPaterno: string;
  apMaterno: string;
  correo: string;
  /** Nombre de acceso, único. "" si no tiene. */
  usuario: string;
  /** RUT de la persona, único; sirve para ingresar. "" si no tiene. */
  rut: string;
  /** scrypt$N$r$p$salt$hash — nunca se envía al cliente. */
  claveHash: string;
  rolId: number;
  activo: boolean;
}

/* ------------------------------------------------------------------ Comercial */

export type TipoCliente = "cliente" | "constructora";

export interface Cliente {
  id: number;
  rut: string;
  razonSocial: string;
  contacto: string;
  telefono: string;
  email: string;
  direccion: string;
  comuna: string;
  region: string;
  ejecutivoId: number | null;
  listaPrecioId: number;
  activo: boolean;
  /** data:image/...;base64 validada al subirla. En listados puede venir null: ver `fotoVersion`. */
  foto: string | null;
  /** Solo SQL Server: hay foto (y su versión) aunque `foto` no venga cargada. */
  fotoVersion?: string | null;
  tipo: TipoCliente;
  /** Solo constructoras: clientes para los que trabaja. */
  clientesAsociados: number[];
}

export interface Sucursal {
  id: number;
  clienteId: number;
  nombre: string;
  direccion: string;
  comuna: string;
  region: string;
  encargado: string;
  telefonoEncargado: string;
  emailEncargado: string;
  casaMatriz: boolean;
  activo: boolean;
}

export interface ListaPrecio {
  id: number;
  nombre: string;
  activo: boolean;
}

export interface PrecioItem {
  id: number;
  listaId: number;
  /** Producto del maestro, cuando existe. */
  productoId: number | null;
  codigo: string;
  descripcion: string;
  /** 0 = sin precio. */
  precioLista: number;
  precioVenta: number;
}

/* --------------------------------------------------------------------- Bodega */

export interface Familia { id: number; codigo: string; descripcion: string; activo: boolean }
export interface Subfamilia { id: number; codigo: string; descripcion: string; familiaId: number; activo: boolean }

export type EstadoItem = "OK" | "Reparación" | "Dañado";

export interface Producto {
  id: number;
  /** NO es único: la identidad es el id. */
  codigo: string;
  descripcion: string;
  /** Unidades por presentación (maestro.unidades). */
  cantidad: number;
  formato: string;
  familiaId: number;
  subfamiliaId: number | null;
  estado: EstadoItem;
  activo: boolean;
  saldoCritico: number;
  /** data:image/...;base64 */
  imagen: string | null;
}

export interface Bodega { id: number; codigo: string; nombre: string; activo: boolean }
/**
 * Saldo por bodega. El stock de un producto es la suma de `saldo`: en los datos reales no siempre
 * coincide con entradas - salidas (que se muestran como referencia).
 */
export interface Saldo { productoId: number; bodegaId: number; entradas: number; salidas: number; saldo: number }

export interface Movimiento {
  id: number;
  fecha: string;
  bodegaId: number;
  productoId: number;
  tipoDocumento: string;
  numeroDocumento: string;
  entrada: number;
  salida: number;
  observacion: string;
  usuarioId: number | null;
}

/** Umbral de stock crítico por defecto cuando el producto no define el suyo. */
export const SALDO_CRITICO_DEFAULT = 10;
/** Semáforo de saldo del sistema antiguo: < ROJO rojo, ≤ AMARILLO amarillo, > AMARILLO verde. */
export const SEMAFORO_SALDO = { ROJO: 200, AMARILLO: 1000 } as const;
export function colorSaldo(saldo: number): "rojo" | "amarillo" | "verde" {
  if (saldo < SEMAFORO_SALDO.ROJO) return "rojo";
  if (saldo <= SEMAFORO_SALDO.AMARILLO) return "amarillo";
  return "verde";
}
/** Niveles del prototipo (aquí 200 todavía es "bajo"): para las pantallas rediseñadas. */
export function nivelStock(saldo: number): "cero" | "bajo" | "medio" | "alto" {
  if (saldo <= 0) return "cero";
  if (saldo <= SEMAFORO_SALDO.ROJO) return "bajo";
  if (saldo <= SEMAFORO_SALDO.AMARILLO) return "medio";
  return "alto";
}

/* ------------------------------------------------------------- Notificaciones */

export type { TipoNotificacion, NivelNotificacion } from "@/lib/notificaciones";
import type { NivelNotificacion, TipoNotificacion } from "@/lib/notificaciones";

export interface Notificacion {
  id: number;
  tipo: TipoNotificacion;
  /** null = la genera el sistema. "Mía" = actorId es el usuario que mira. */
  actorId: number | null;
  /** Frase en tercera persona ("aprobó la cotización") y en segunda para quien la hizo. */
  verbo: string;
  verboPropio: string;
  /** Folio o código destacado. */
  referencia: string;
  /** Texto tras la referencia ("quedó sin stock"). */
  detalle: string;
  lugar: string;
  fecha: string;
  href: string;
  leidaPor: number[];
}

export interface PreferenciasNotificacion {
  usuarioId: number;
  verMisCambios: boolean;
  niveles: Record<TipoNotificacion, NivelNotificacion>;
}

export { IVA_PCT } from "@/lib/calculo";
