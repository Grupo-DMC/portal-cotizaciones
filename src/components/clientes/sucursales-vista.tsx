"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Boton, BotonEnlace, BotonIcono } from "@/components/ui/button";
import { PageHead, Pill } from "@/components/ui/server";
import { Tabla, type Columna } from "@/components/ui/tabla";
import { nombreRegion, rutMostrar, textoSucursales, urlFotoCliente, type FilaSucursal, type ResumenCliente } from "@/lib/clientes";
import { AvatarCliente } from "./avatar-cliente";
import { SucursalDialogo } from "./sucursal-dialogo";
import { fusionarSucursal } from "./sucursales-fusion";

const MIGAS = [
  { label: "Inicio", href: "/inicio" },
  { label: "Comercial", href: "/comercial/clientes" },
  { label: "Clientes", href: "/comercial/clientes" },
  { label: "Sucursales" },
];

/** Celda sin dato de la demo. */
const Sin = () => <span className="dash" aria-label="Sin dato">—</span>;
const o = (texto: string) => texto || <Sin />;

/** Qué muestra el diálogo: nada, una sucursal nueva o la edición de una (con la fila tal como estaba al abrir). */
type Dialogo = { tipo: "cerrado" } | { tipo: "nueva" } | { tipo: "editar"; sucursal: FilaSucursal };

/**
 * Pantalla de Sucursales del cliente de la demo (`#p-suc`): migas, franja del cliente, tabla (tarjetas bajo 1080 px) y
 * formulario de sucursal. Va dentro de `div.page#p-suc` (lo pone la página). `resumen = null` = "Cliente no encontrado".
 * `inicial` (enlaces antiguos `?nueva=1` / `?editar=ID`) solo abre el diálogo al cargar.
 */
export function SucursalesVista({
  resumen, sucursales, inicial,
}: {
  resumen: ResumenCliente | null;
  sucursales: readonly FilaSucursal[];
  inicial?: { nueva?: boolean; editar?: number };
}) {
  // Lista local: se actualiza al guardar con lo que devuelve la action y se vuelve a tomar de las props cuando
  // el servidor re-renderiza (revalidatePath). Se compara en el render para no pisar el estado con props viejas.
  const [local, setLocal] = useState({ origen: sucursales, lista: sucursales });
  let lista = local.lista;
  if (local.origen !== sucursales) {
    setLocal({ origen: sucursales, lista: sucursales });
    lista = sucursales;
  }

  const [dialogo, setDialogo] = useState<Dialogo>(() => {
    if (!resumen) return { tipo: "cerrado" };
    const editar = inicial?.editar ? sucursales.find((s) => s.id === inicial.editar) : undefined;
    if (editar) return { tipo: "editar", sucursal: editar };
    return inicial?.nueva ? { tipo: "nueva" } : { tipo: "cerrado" };
  });
  const abrirNueva = () => setDialogo({ tipo: "nueva" });
  const cerrar = () => setDialogo({ tipo: "cerrado" });

  const columnas = useMemo<readonly Columna<FilaSucursal>[]>(() => [
    { clave: "nombre", titulo: "Nombre", celda: (s) => <b>{s.nombre}</b>, completa: true },
    { clave: "direccion", titulo: "Dirección", celda: (s) => o(s.direccion), estiloCelda: { minWidth: 170 } },
    { clave: "comuna", titulo: "Comuna", celda: (s) => o(s.comuna) },
    { clave: "region", titulo: "Región", celda: (s) => o(nombreRegion(s.region)) },
    { clave: "encargado", titulo: "Encargado local", celda: (s) => o(s.encargado) },
    { clave: "telefono", titulo: "Teléfono encargado", celda: (s) => o(s.telefonoEncargado) },
    { clave: "email", titulo: "Email encargado", celda: (s) => o(s.emailEncargado) },
    { clave: "matriz", titulo: "Casa matriz", celda: (s) => (s.casaMatriz ? <Pill tono="verde">Casa matriz</Pill> : <Sin />) },
    // Función del sistema que la demo no tiene (decisión del usuario: se conserva): activar / desactivar la sucursal.
    { clave: "estado", titulo: "Estado", celda: (s) => <Pill tono={s.activo ? "verde" : "gris"}>{s.activo ? "Activo" : "Inactivo"}</Pill> },
    {
      clave: "editar",
      titulo: "Editar",
      rotuloSr: true,
      alinear: "derecha",
      celda: (s) => <BotonIcono icono="editar" etiqueta={`Editar sucursal ${s.nombre}`} titulo="Editar" onClick={() => setDialogo({ tipo: "editar", sucursal: s })} />,
    },
  ], []);

  const total = lista.length;
  const otras = useMemo(() => lista.map((s) => ({ id: s.id, nombre: s.nombre, casaMatriz: s.casaMatriz })), [lista]);

  return (
    <>
      <PageHead
        migaFinalTexto
        migas={MIGAS}
        title="Sucursales del cliente"
        sub="Locales, encargados y casa matriz del cliente."
        actions={
          <>
            <BotonEnlace variante="secundario" icono="chevronIzquierda" href="/comercial/clientes">Volver a clientes</BotonEnlace>
            {resumen && <Boton variante="primario" icono="mas" id="suc-new" onClick={abrirNueva}>Nueva sucursal</Boton>}
          </>
        }
      />

      <section className="panel flush" id="suc-box" aria-label="Sucursales">
        <div className="strip" id="suc-strip">
          {resumen ? (
            <>
              <AvatarCliente
                razonSocial={resumen.razonSocial}
                rut={resumen.rut}
                fotoUrl={resumen.tieneFoto ? urlFotoCliente(resumen.id, resumen.fotoVersion) : null}
                tamano="md"
              />
              <div className="grow">
                <b>{resumen.razonSocial}</b>
                <span className="m">{`RUT ${rutMostrar(resumen.rut)} · ${total} ${total === 1 ? "sucursal" : "sucursales"}`}</span>
              </div>
              <Pill tono={resumen.activo ? "verde" : "gris"}>{resumen.activo ? "Activo" : "Inactivo"}</Pill>
            </>
          ) : (
            <div className="empty" style={{ width: "100%" }}>
              <b>Cliente no encontrado</b>
              Vuelve al maestro y elige un cliente para ver sus sucursales.
              <br />
              <Link className="btn sec" style={{ marginTop: 14 }} href="/comercial/clientes">Volver a clientes</Link>
            </div>
          )}
        </div>

        {resumen && (
          // La demo lleva la línea sobre la tabla en el `.table-wrap` mismo (`style="border-top:1px solid var(--line)"`).
          <div id="suc-twrap" style={{ borderTop: "1px solid var(--line)" }}>
            <Tabla
              etiqueta="Sucursales"
              columnas={columnas}
              filas={lista}
              idFila={(s) => s.id}
              porPagina={0}
              anchoMinimo={1080}
              datosFila={(s) => ({ "data-sid": s.id })}
              claseFila={(s) => (s.activo ? undefined : "off")}
              vacio={
                <div className="empty">
                  <b>Este cliente aún no tiene sucursales</b>
                  Agrega la primera para registrar su encargado y datos de contacto.
                  <br />
                  <Boton variante="primario" icono="mas" style={{ marginTop: 14 }} onClick={abrirNueva}>Nueva sucursal</Boton>
                </div>
              }
              textoConteo={({ total: n }) => textoSucursales(n)}
              pieDerecha={<span />}
            />
          </div>
        )}
      </section>

      {resumen && (
        <SucursalDialogo
          abierto={dialogo.tipo !== "cerrado"}
          clienteId={resumen.id}
          sucursal={dialogo.tipo === "editar" ? dialogo.sucursal : null}
          otras={otras}
          alCerrar={cerrar}
          onGuardado={(s) => setLocal((x) => ({ origen: x.origen, lista: fusionarSucursal(x.lista, s) }))}
        />
      )}
    </>
  );
}
