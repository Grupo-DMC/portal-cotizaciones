/**
 * Contratos de acceso a datos, uno por entidad. Los servicios (queries/ y commands/) solo conocen
 * estas interfaces. Las reglas de negocio NO van en las implementaciones.
 *
 * Contrato común:
 *  - Todo es asíncrono.
 *  - Lo que se devuelve es una copia: modificarlo no cambia nada; hay que llamar a actualizar().
 *  - Los ids los asigna el repositorio.
 */
import type {
  Bodega, Cliente, Documento, EstadoCodigo, Familia, ListaPrecio, Movimiento, Notificacion, PrecioItem,
  PreferenciasNotificacion, Producto, Rol, Saldo, Seguimiento, Subfamilia, Sucursal, TipoDocumento, Usuario,
} from "../types";

type Sin<T, K extends keyof T = never> = Omit<T, K | ("id" & keyof T)>;
type Cambios<T> = Partial<Omit<T, "id">>;

export interface UsuarioRepo {
  listar(): Promise<Usuario[]>;
  porId(id: number): Promise<Usuario | null>;
  porCorreo(correo: string): Promise<Usuario | null>;
  /** Sin distinguir mayúsculas. */
  porUsuario(usuario: string): Promise<Usuario | null>;
  /** Compara el RUT sin importar puntos, guion ni mayúsculas. */
  porRut(rut: string): Promise<Usuario | null>;
}

export interface RolRepo {
  porId(id: number): Promise<Rol | null>;
}

export interface ClienteRepo {
  listar(): Promise<Cliente[]>;
  porId(id: number): Promise<Cliente | null>;
  crear(datos: Sin<Cliente>): Promise<Cliente>;
  actualizar(id: number, cambios: Cambios<Cliente>): Promise<void>;
}

export interface SucursalRepo {
  listar(): Promise<Sucursal[]>;
  deCliente(clienteId: number): Promise<Sucursal[]>;
  porId(id: number): Promise<Sucursal | null>;
  crear(datos: Sin<Sucursal>): Promise<Sucursal>;
  actualizar(id: number, cambios: Cambios<Sucursal>): Promise<void>;
}

export interface PrecioRepo {
  listas(): Promise<ListaPrecio[]>;
  listaPorId(id: number): Promise<ListaPrecio | null>;
  /** Sin `listaId` devuelve las líneas de todas las listas. */
  lineas(listaId?: number): Promise<PrecioItem[]>;
  crearLinea(datos: Sin<PrecioItem>): Promise<PrecioItem>;
  actualizarLinea(id: number, cambios: Cambios<PrecioItem>): Promise<void>;
}

export interface ProductoRepo {
  /** listar, porId y porIds pueden venir sin `imagen`: las imágenes se piden con imagenes(). */
  listar(): Promise<Producto[]>;
  porId(id: number): Promise<Producto | null>;
  porIds(ids: number[]): Promise<Producto[]>;
  /** productoId → data URL, solo los que tienen imagen. */
  imagenes(ids: number[]): Promise<Record<number, string>>;
  /** productoId → versión de la imagen (cambia si cambia), solo los que tienen imagen; no trae los bytes. */
  versionesImagen(ids: number[]): Promise<Record<number, string>>;
  familias(): Promise<Familia[]>;
  subfamilias(): Promise<Subfamilia[]>;
}

export interface FiltroMovimientos {
  productoId?: number;
  bodegaId?: number;
  /** "YYYY-MM-DD", inclusive. */
  desde?: string;
  hasta?: string;
}

export interface BodegaRepo {
  listar(): Promise<Bodega[]>;
  saldos(productoId?: number): Promise<Saldo[]>;
  movimientos(filtro?: FiltroMovimientos): Promise<Movimiento[]>;
}

export interface FiltroDocumentos {
  anio?: number;
  mes?: number;
  /** Coincide con el cliente del documento o con su cliente final. */
  clienteId?: number;
  tipo?: TipoDocumento;
  ejecutivoId?: number;
  /** "YYYY-MM-DD": fecha del documento desde ese día. */
  desde?: string;
  estados?: readonly EstadoCodigo[];
  /** "YYYY-MM-DD": último seguimiento (o fecha, si no tiene) desde ese día. */
  actividadDesde?: string;
  /** Solo los primeros N por folio descendente. */
  limite?: number;
}

/** Lo que necesitan los filtros del listado, sin traer los documentos. */
export interface ResumenFiltros {
  /** Año y mes con documentos activos. */
  periodos: { anio: number; mes: number }[];
  /** Clientes y clientes finales presentes en documentos activos. */
  clientes: { id: number; razonSocial: string }[];
  /** Fecha del documento más reciente; null si no hay documentos. */
  ultimaFecha: string | null;
}

export interface DocumentoRepo {
  /** Solo documentos activos y SIN líneas ni observaciones (`lineas: []`): para eso está porId(). */
  listar(filtro?: FiltroDocumentos): Promise<Documento[]>;
  resumenFiltros(): Promise<ResumenFiltros>;
  /** Devuelve también los inactivos. */
  porId(id: number): Promise<Documento | null>;
  /** Folio que se asignaría ahora (informativo: el definitivo lo fija crear()). */
  siguienteFolio(): Promise<number>;
  /**
   * Inserta asignando id y folio de forma atómica. El folio es correlativo sobre TODOS los
   * documentos (incluidos los inactivos) y nunca se repite. En SQL: SEQUENCE + índice único.
   */
  crear(datos: Sin<Documento, "folio">): Promise<Documento>;
  actualizar(id: number, cambios: Partial<Omit<Documento, "id" | "folio">>): Promise<void>;
}

export interface SeguimientoRepo {
  deDocumento(documentoId: number): Promise<Seguimiento[]>;
  /** Registros con fecha en ese día ("YYYY-MM-DD"). */
  delDia(dia: string): Promise<Seguimiento[]>;
  agregar(datos: Sin<Seguimiento>): Promise<void>;
}

export interface NotificacionRepo {
  listar(): Promise<Notificacion[]>;
  agregar(datos: Sin<Notificacion>): Promise<void>;
  marcarLeidas(usuarioId: number, ids: number[]): Promise<void>;
  preferencias(usuarioId: number): Promise<PreferenciasNotificacion | null>;
  guardarPreferencias(p: PreferenciasNotificacion): Promise<void>;
}

export interface Repositorios {
  usuarios: UsuarioRepo;
  roles: RolRepo;
  clientes: ClienteRepo;
  sucursales: SucursalRepo;
  precios: PrecioRepo;
  productos: ProductoRepo;
  bodegas: BodegaRepo;
  documentos: DocumentoRepo;
  seguimientos: SeguimientoRepo;
  notificaciones: NotificacionRepo;
  /**
   * Ejecuta varias operaciones sin que otras escrituras se intercalen. En SQL debe ser una
   * transacción real y `tx` usar esa conexión. No anidar.
   */
  transaccion<T>(trabajo: (tx: Repositorios) => Promise<T>): Promise<T>;
  /** Solo la implementación de demostración: vuelve a los datos iniciales. */
  restablecerDemo?(): Promise<void>;
}
