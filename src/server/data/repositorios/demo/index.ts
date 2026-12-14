import "server-only";
import { mismoRut } from "@/lib/rut";
import { versionFoto } from "../../foto";
import type { Repositorios } from "../contratos";
import { almacen, reiniciarAlmacen, type Almacen } from "./almacen";

/** Implementación en memoria. Entrega y recibe copias, como lo haría una base de datos. */
const copia = <T>(v: T): T => structuredClone(v);
const lista = async <T>(filas: T[]) => copia(filas);
const uno = async <T>(fila: T | undefined) => (fila === undefined ? null : copia(fila));
const siguiente = (clave: keyof Almacen["seq"]) => (almacen().seq[clave] += 1);

function modificar<T extends { id: number }>(filas: T[], id: number, cambios: Partial<Omit<T, "id">>) {
  const x = filas.find((f) => f.id === id);
  if (!x) throw new Error(`No existe el registro ${id}.`);
  Object.assign(x, copia(cambios), { id });
}

const g = globalThis as unknown as { __dmcDemoCola?: Promise<unknown> };

export const repositoriosDemo: Repositorios = {
  usuarios: {
    listar: () => lista(almacen().usuarios),
    porId: (id) => uno(almacen().usuarios.find((u) => u.id === id)),
    porCorreo: (correo) => uno(almacen().usuarios.find((u) => u.correo.toLowerCase() === correo.trim().toLowerCase())),
    porUsuario: (usuario) => {
      const buscado = usuario.trim().toLowerCase();
      return uno(almacen().usuarios.find((u) => buscado !== "" && u.usuario.toLowerCase() === buscado));
    },
    porRut: (rut) => uno(almacen().usuarios.find((u) => mismoRut(u.rut, rut))),
  },
  roles: {
    porId: (id) => uno(almacen().roles.find((r) => r.id === id)),
  },
  clientes: {
    listar: () => lista(almacen().clientes),
    porId: (id) => uno(almacen().clientes.find((c) => c.id === id)),
    async crear(datos) {
      const c = { ...copia(datos), id: siguiente("cliente") };
      almacen().clientes.push(c);
      return copia(c);
    },
    async actualizar(id, cambios) { modificar(almacen().clientes, id, cambios); },
  },
  sucursales: {
    listar: () => lista(almacen().sucursales),
    deCliente: (clienteId) => lista(almacen().sucursales.filter((s) => s.clienteId === clienteId)),
    porId: (id) => uno(almacen().sucursales.find((s) => s.id === id)),
    async crear(datos) {
      const s = { ...copia(datos), id: siguiente("sucursal") };
      almacen().sucursales.push(s);
      return copia(s);
    },
    async actualizar(id, cambios) { modificar(almacen().sucursales, id, cambios); },
  },
  precios: {
    listas: () => lista(almacen().listas),
    listaPorId: (id) => uno(almacen().listas.find((l) => l.id === id)),
    lineas: (listaId) => lista(almacen().precios.filter((p) => listaId === undefined || p.listaId === listaId)),
    async crearLinea(datos) {
      const p = { ...copia(datos), id: siguiente("precio") };
      almacen().precios.push(p);
      return copia(p);
    },
    async actualizarLinea(id, cambios) { modificar(almacen().precios, id, cambios); },
  },
  productos: {
    listar: () => lista(almacen().productos),
    porId: (id) => uno(almacen().productos.find((p) => p.id === id)),
    porIds: (ids) => lista(almacen().productos.filter((p) => ids.includes(p.id))),
    imagenes: async (ids) =>
      Object.fromEntries(almacen().productos.flatMap((p) => (ids.includes(p.id) && p.imagen ? [[p.id, p.imagen]] : []))),
    versionesImagen: async (ids) =>
      Object.fromEntries(almacen().productos.flatMap((p) => (ids.includes(p.id) && p.imagen ? [[p.id, versionFoto(p.imagen)!]] : []))),
    familias: () => lista(almacen().familias),
    subfamilias: () => lista(almacen().subfamilias),
  },
  bodegas: {
    listar: () => lista(almacen().bodegas),
    saldos: (productoId) =>
      lista(
        almacen()
          .saldos.filter((s) => productoId === undefined || s.productoId === productoId)
          .map((s) => ({ ...s, saldo: s.entradas - s.salidas })),
      ),
    movimientos: ({ productoId, bodegaId, desde, hasta } = {}) =>
      lista(
        almacen().movimientos.filter(
          (m) =>
            (!productoId || m.productoId === productoId) &&
            (!bodegaId || m.bodegaId === bodegaId) &&
            (!desde || m.fecha.slice(0, 10) >= desde) &&
            (!hasta || m.fecha.slice(0, 10) <= hasta),
        ),
      ),
  },
  documentos: {
    async listar({ anio, mes, clienteId, tipo, ejecutivoId, desde, estados, actividadDesde, limite } = {}) {
      const filas = almacen().documentos.filter(
        (d) =>
          d.activo &&
          (!anio || Number(d.fecha.slice(0, 4)) === anio) &&
          (!mes || Number(d.fecha.slice(5, 7)) === mes) &&
          (!clienteId || d.clienteId === clienteId || d.clienteFinalId === clienteId) &&
          (!tipo || d.tipo === tipo) &&
          (!ejecutivoId || d.ejecutivoId === ejecutivoId) &&
          (!desde || d.fecha >= desde) &&
          (!estados || estados.includes(d.estado)) &&
          (!actividadDesde || (d.ultimoSeguimiento ?? d.fecha) >= actividadDesde),
      );
      const elegidas = limite ? [...filas].sort((a, b) => b.folio - a.folio).slice(0, limite) : filas;
      return copia(elegidas.map((d) => ({ ...d, lineas: [], observaciones: "" })));
    },
    async resumenFiltros() {
      const docs = almacen().documentos.filter((d) => d.activo);
      const periodos = new Map(docs.map((d) => [d.fecha.slice(0, 7), { anio: Number(d.fecha.slice(0, 4)), mes: Number(d.fecha.slice(5, 7)) }]));
      const clientes = new Map<number, string>();
      for (const d of docs) {
        clientes.set(d.clienteId, d.razonSocial);
        if (d.clienteFinalId) clientes.set(d.clienteFinalId, d.clienteFinalRazonSocial);
      }
      return {
        periodos: [...periodos.values()],
        clientes: [...clientes].map(([id, razonSocial]) => ({ id, razonSocial })),
        ultimaFecha: docs.reduce((a, d) => (d.fecha > a ? d.fecha : a), "") || null,
      };
    },
    porId: (id) => uno(almacen().documentos.find((d) => d.id === id)),
    siguienteFolio: async () => almacen().seq.folio + 1,
    async crear(datos) {
      // Sin await entre pedir el folio y guardar: es atómico.
      const d = { ...copia(datos), id: siguiente("documento"), folio: siguiente("folio") };
      almacen().documentos.push(d);
      return copia(d);
    },
    async actualizar(id, cambios) { modificar(almacen().documentos, id, cambios); },
  },
  seguimientos: {
    deDocumento: (documentoId) => lista(almacen().seguimientos.filter((s) => s.documentoId === documentoId)),
    delDia: (dia) => lista(almacen().seguimientos.filter((s) => s.fecha.slice(0, 10) === dia)),
    async agregar(datos) { almacen().seguimientos.push({ ...copia(datos), id: siguiente("seguimiento") }); },
  },
  notificaciones: {
    listar: () => lista(almacen().notificaciones),
    async agregar(datos) { almacen().notificaciones.push({ ...copia(datos), id: siguiente("notificacion") }); },
    async marcarLeidas(usuarioId, ids) {
      for (const n of almacen().notificaciones) {
        if (ids.includes(n.id) && !n.leidaPor.includes(usuarioId)) n.leidaPor.push(usuarioId);
      }
    },
    preferencias: (usuarioId) => uno(almacen().preferencias.find((p) => p.usuarioId === usuarioId)),
    async guardarPreferencias(p) {
      const resto = almacen().preferencias.filter((x) => x.usuarioId !== p.usuarioId);
      almacen().preferencias = [...resto, copia(p)];
    },
  },
  transaccion(trabajo) {
    // Cola simple: las operaciones compuestas se ejecutan de a una (sin rollback: validar antes de escribir).
    const resultado = (g.__dmcDemoCola ?? Promise.resolve()).then(() => trabajo(repositoriosDemo));
    g.__dmcDemoCola = resultado.catch(() => undefined);
    return resultado;
  },
  async restablecerDemo() {
    // "Qué quiero ver" no es dato de ejemplo: se conserva (como en el prototipo).
    const { preferencias } = almacen();
    reiniciarAlmacen();
    almacen().preferencias = preferencias;
  },
};
