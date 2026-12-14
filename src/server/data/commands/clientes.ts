import "server-only";
import type { AsociadoPendiente } from "@/lib/clientes";
import { formatearRut, rutValidoPrototipo } from "@/lib/rut";
import {
  claveErrorPendiente, idLista, limpiarDatosCliente, MSG, validarDatosCliente, validarSucursal, type ErroresCampos,
} from "@/lib/validar-cliente";
import { ErrorCampos, ErrorNegocio } from "../errores";
import { repos, type Repositorios } from "../repositorios";
import type { Cliente, Sucursal, TipoCliente } from "../types";
import { notificar } from "./notificar";

export interface ClienteInput {
  rut: string; razonSocial: string; contacto: string; telefono: string; email: string;
  direccion: string; comuna: string; region: string; ejecutivoId: number | null; listaPrecioId: number | null;
  /** Sin valor = se conserva el actual (al crear: activo). El formulario del prototipo no tiene campo Estado. */
  activo?: boolean;
  /** Los tres siguientes: sin valor = se conserva el actual (al crear: sin foto, cliente normal, sin asociados). */
  foto?: string | null;
  tipo?: TipoCliente;
  clientesAsociados?: number[];
}

export interface GuardarClienteCompleto {
  /** null = alta. */
  id: number | null;
  datos: ClienteInput;
  /** Clientes nuevos de la "alta rápida": se crean y asocian en el mismo guardado. Solo si el cliente es constructora. */
  pendientes?: AsociadoPendiente[];
}

const HREF = "/comercial/clientes";
type DatosNuevos = Omit<Cliente, "id">;

/**
 * Valida TODO (cliente y asociados nuevos) sin escribir nada y devuelve los datos listos para guardar.
 * Lanza ErrorCampos con los textos exactos de la demo. Va antes de cualquier escritura: la implementación demo
 * de `transaccion` no hace rollback, y en SQL esto tampoco sobra (se evitan escrituras inútiles).
 */
async function preparar(tx: Repositorios, i: ClienteInput, actual: Cliente | null, pendientesIn: AsociadoPendiente[]) {
  const todos = await tx.clientes.listar();
  const limpio = limpiarDatosCliente(i);
  const tipo = i.tipo ?? actual?.tipo ?? "cliente";
  const asociados = tipo === "constructora" ? [...new Set(i.clientesAsociados ?? actual?.clientesAsociados ?? [])] : [];
  const pendientes = tipo === "constructora" ? pendientesIn.map((p) => limpiarDatosCliente(p)) : [];
  // Un cliente que ya es constructora y no se toca ni tipo ni asociados se guarda como está (aunque tenga 0 asociados heredados).
  const seEdita = i.tipo !== undefined || i.clientesAsociados !== undefined || pendientes.length > 0;

  const errores: ErroresCampos = validarDatosCliente(
    { ...limpio, tipo: seEdita ? tipo : "cliente", clientesAsociados: asociados, pendientes },
    { otrosRuts: todos.filter((c) => c.id !== actual?.id).map((c) => c.rut), rutActual: actual?.rut, regionActual: actual?.region },
  );

  const listaOk = async (id: number | null) => {
    const l = id === null ? null : await tx.precios.listaPorId(id);
    return !!l && (l.activo || (actual !== null && actual.listaPrecioId === l.id));
  };
  if (!errores.listaPrecioId && !(await listaOk(idLista(i.listaPrecioId)))) errores.listaPrecioId = MSG.lista;
  for (const [n, p] of pendientes.entries()) {
    // Las listas de los asociados nuevos deben estar activas (no hay "lista actual" que conservar).
    const l = idLista(p.listaPrecioId) === null ? null : await tx.precios.listaPorId(idLista(p.listaPrecioId) as number);
    if (!errores[claveErrorPendiente(n, "listaPrecioId")] && !l?.activo) errores[claveErrorPendiente(n, "listaPrecioId")] = MSG.lista;
  }
  if (i.ejecutivoId && i.ejecutivoId !== actual?.ejecutivoId && !(await tx.usuarios.porId(i.ejecutivoId))?.activo) {
    errores.ejecutivoId = MSG.ejecutivo;
  }
  if (tipo === "constructora" && seEdita && !errores.clientesAsociados) {
    for (const id of asociados) {
      const c = id === actual?.id ? null : todos.find((x) => x.id === id);
      // Existe, no es constructora y está activo (salvo que ya estuviera asociado: no se rompe una relación existente).
      if (!c || c.tipo === "constructora" || (!c.activo && !actual?.clientesAsociados.includes(id))) {
        errores.clientesAsociados = MSG.asociadoInvalido;
        break;
      }
    }
  }
  if (Object.keys(errores).length) throw new ErrorCampos(errores);

  const rut = rutValidoPrototipo(limpio.rut) ? formatearRut(limpio.rut) : limpio.rut;
  const datos: DatosNuevos = {
    rut, razonSocial: limpio.razonSocial, contacto: limpio.contacto, telefono: limpio.telefono, email: limpio.email,
    direccion: limpio.direccion, comuna: limpio.comuna, region: limpio.region, ejecutivoId: i.ejecutivoId || null,
    listaPrecioId: idLista(i.listaPrecioId) as number,
    activo: i.activo ?? actual?.activo ?? true,
    foto: i.foto === undefined ? actual?.foto ?? null : i.foto || null,
    tipo, clientesAsociados: asociados,
  };
  const nuevos: DatosNuevos[] = pendientes.map((p) => ({
    rut: formatearRut(p.rut), razonSocial: p.razonSocial, contacto: "", telefono: "", email: "", direccion: "", comuna: "", region: "",
    ejecutivoId: null, listaPrecioId: idLista(p.listaPrecioId) as number, activo: true, foto: null, tipo: "cliente", clientesAsociados: [],
  }));
  return { datos, nuevos };
}

async function crearConAviso(tx: Repositorios, datos: DatosNuevos, actorId: number) {
  const c = await tx.clientes.crear(datos);
  await notificar(tx, { tipo: "cli", actorId, verbo: ["creó el cliente", "creaste el cliente"], lugar: c.razonSocial, href: HREF });
  return c.id;
}

async function actualizarConAviso(tx: Repositorios, id: number, datos: DatosNuevos, actorId: number) {
  await tx.clientes.actualizar(id, datos);
  // La demo ya no crea ni sincroniza una sucursal "Casa matriz" a partir del cliente: las sucursales se gestionan aparte.
  await notificar(tx, { tipo: "cli", actorId, verbo: ["editó el cliente", "editaste el cliente"], lugar: datos.razonSocial, href: HREF });
}

/** Alta de un cliente dentro de una transacción ya abierta (no se pueden anidar). Devuelve su id. */
export async function crearClienteTx(tx: Repositorios, i: ClienteInput, actorId: number) {
  const { datos } = await preparar(tx, i, null, []);
  return crearConAviso(tx, datos, actorId);
}

/** Edición de un cliente dentro de una transacción ya abierta. */
export async function actualizarClienteTx(tx: Repositorios, id: number, i: ClienteInput, actorId: number) {
  const actual = await tx.clientes.porId(id);
  if (!actual) throw new ErrorNegocio("El cliente no existe.");
  const { datos } = await preparar(tx, i, actual, []);
  await actualizarConAviso(tx, id, datos, actorId);
}

export function crearCliente(i: ClienteInput, actorId: number) {
  return repos().transaccion((tx) => crearClienteTx(tx, i, actorId));
}

export function actualizarCliente(id: number, i: ClienteInput, actorId: number) {
  return repos().transaccion((tx) => actualizarClienteTx(tx, id, i, actorId));
}

/**
 * Comando del formulario de cliente: crea o edita el cliente y, si es constructora, crea a sus asociados
 * "pendientes" (alta rápida) y los asocia, todo en UNA transacción. Primero valida todo; si algo falla
 * (incluido un pendiente) no se escribe nada. Notifica "creó el cliente" por cada pendiente y luego la del cliente.
 */
export function guardarClienteCompleto(entrada: GuardarClienteCompleto, actorId: number) {
  return repos().transaccion(async (tx) => {
    const actual = entrada.id ? await tx.clientes.porId(entrada.id) : null;
    if (entrada.id && !actual) throw new ErrorNegocio("El cliente no existe.");
    const { datos, nuevos } = await preparar(tx, entrada.datos, actual, entrada.pendientes ?? []);
    const idsCreados: number[] = [];
    for (const n of nuevos) idsCreados.push(await crearConAviso(tx, n, actorId));
    if (datos.tipo === "constructora") datos.clientesAsociados = [...new Set([...datos.clientesAsociados, ...idsCreados])];
    let id: number;
    if (actual) {
      id = actual.id;
      await actualizarConAviso(tx, id, datos, actorId);
    } else id = await crearConAviso(tx, datos, actorId);
    return { id, creado: !actual, idsCreados };
  });
}

/**
 * Desactiva o reactiva. `activar` = estado deseado: si el cliente ya está así no se cambia ni se notifica
 * (dos clics o dos usuarios a la vez). Sin `activar` se invierte el estado actual.
 */
export function alternarCliente(id: number, actorId: number, activar?: boolean) {
  return repos().transaccion(async (tx) => {
    const c = await tx.clientes.porId(id);
    if (!c) throw new ErrorNegocio("El cliente no existe.");
    const deseado = activar ?? !c.activo;
    if (c.activo === deseado) return { activo: c.activo, cambio: false };
    await tx.clientes.actualizar(id, { activo: deseado });
    const verbo: [string, string] = deseado ? ["reactivó el cliente", "reactivaste el cliente"] : ["desactivó el cliente", "desactivaste el cliente"];
    await notificar(tx, { tipo: "cli", actorId, verbo, lugar: c.razonSocial, href: HREF });
    return { activo: deseado, cambio: true };
  });
}

export type SucursalInput = Omit<Sucursal, "id" | "clienteId" | "activo"> & {
  /** Sin valor = al crear activa; al editar se conserva. El formulario del prototipo no tiene campo Estado. */
  activo?: boolean;
};

/**
 * Crea o edita una sucursal. Una sola casa matriz por cliente: marcar esta desmarca la anterior.
 * Igual que la demo, la matriz es lo que se envía (la UI parte con la casilla marcada si es la primera sucursal):
 * el servidor no fuerza la primera como matriz. Devuelve el id.
 */
export function guardarSucursal(clienteId: number, id: number | null, i: SucursalInput, actorId: number) {
  return repos().transaccion(async (tx) => {
    const cliente = await tx.clientes.porId(clienteId);
    if (!cliente) throw new ErrorNegocio("El cliente no existe.");
    const suyas = await tx.sucursales.deCliente(clienteId);
    const actual = id == null ? null : suyas.find((s) => s.id === id);
    if (id != null && !actual) throw new ErrorNegocio("La sucursal no existe.");
    const errores = validarSucursal(i, { regionActual: actual?.region });
    if (Object.keys(errores).length) throw new ErrorCampos(errores);

    const t = (v: string) => v.trim();
    const datos = {
      nombre: t(i.nombre), direccion: t(i.direccion), comuna: t(i.comuna), region: t(i.region), encargado: t(i.encargado),
      telefonoEncargado: t(i.telefonoEncargado), emailEncargado: t(i.emailEncargado), casaMatriz: i.casaMatriz,
      activo: i.activo ?? actual?.activo ?? true,
    };
    if (datos.casaMatriz) {
      for (const s of suyas.filter((x) => x.casaMatriz && x.id !== id)) await tx.sucursales.actualizar(s.id, { casaMatriz: false });
    }
    let guardada: number;
    if (id == null) guardada = (await tx.sucursales.crear({ clienteId, ...datos })).id;
    else {
      await tx.sucursales.actualizar(id, datos);
      guardada = id;
    }
    const verbo: [string, string] = id == null ? ["creó la sucursal", "creaste la sucursal"] : ["editó la sucursal", "editaste la sucursal"];
    await notificar(tx, { tipo: "suc", actorId, verbo, lugar: `${cliente.razonSocial} · ${datos.nombre}`, href: `${HREF}/${clienteId}/sucursales` });
    return guardada;
  });
}
