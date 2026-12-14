"use client";

import type { ReactNode } from "react";
import { Boton, BotonEnlace } from "@/components/ui/button";
import { DialogoDlg, DlgCuerpo, DlgPie } from "@/components/ui/dialogo-dlg";
import { Pill } from "@/components/ui/server";
import { listaEtiqueta, nombreRegion, rutMostrar, urlFotoCliente, type FilaCliente } from "@/lib/clientes";
import { EMAIL_RE } from "@/lib/validar-cliente";
import { AvatarCliente } from "./avatar-cliente";

/** Fila de la ficha (`dl.f-grid > div > dt + dd`). Sin valor: `dd.mut` "Sin dato". */
function Dato({ rotulo, ancho, children }: { rotulo: string; ancho?: boolean; children?: ReactNode }) {
  return (
    <div className={ancho ? "wide" : undefined}>
      <dt>{rotulo}</dt>
      {children ? <dd>{children}</dd> : <dd className="mut">Sin dato</dd>}
    </div>
  );
}

/**
 * Ficha del cliente del prototipo (`#cli-vdlg`, `dialog.dlg.w1`, 720 px): avatar grande, nombre, RUT, pills, datos en dos columnas
 * y pie Editar · Lista de precios · Sucursales · Cerrar ficha. Todo sale de las filas del maestro (sin ir al servidor):
 * "Trabaja para" / "Constructoras que le trabajan" se calculan con ellas, como la demo.
 * Debe renderizarse dentro de `div#p-cli` (la hoja del prototipo lo alcanza por ese ámbito; el pie de la ficha usa `#cli-vdlg`).
 */
export function ClienteFicha({
  cliente, filas, alCerrar, alEditar, alListaPrecios,
}: {
  /** null = cerrada. */
  cliente: FilaCliente | null;
  /** El maestro actual (para las relaciones constructora ↔ cliente). */
  filas: readonly FilaCliente[];
  alCerrar: () => void;
  alEditar: (cliente: FilaCliente) => void;
  alListaPrecios: (cliente: FilaCliente) => void;
}) {
  const c = cliente;
  const porId = new Map(filas.map((f) => [f.id, f]));
  const trabajaPara = c && c.tipo === "constructora"
    ? c.clientesAsociados.map((id) => porId.get(id)).filter((x): x is FilaCliente => !!x).map((x) => x.razonSocial).join(", ")
    : "";
  const constructoras = c && c.tipo !== "constructora"
    ? filas.filter((x) => x.tipo === "constructora" && x.clientesAsociados.includes(c.id)).map((x) => x.razonSocial).join(", ")
    : "";

  return (
    <DialogoDlg
      id="cli-vdlg"
      abierto={c !== null}
      ancho="w1"
      idTitulo="cli-vdlg-t"
      titulo="Ficha de cliente"
      etiquetaCerrar="Cerrar ficha"
      cerrarAlTocarFondo
      alCerrar={alCerrar}
    >
      {c && (
        <>
          <DlgCuerpo estilo={{ padding: 0 }}>
            <div className="f-top">
              <div>
                <AvatarCliente
                  tamano="lg"
                  razonSocial={c.razonSocial}
                  rut={c.rut}
                  fotoUrl={c.tieneFoto ? urlFotoCliente(c.id, c.fotoVersion) : null}
                  alt={`Foto de ${c.razonSocial}`}
                />
              </div>
              <div style={{ minWidth: 0 }}>
                <p className="f-name">{c.razonSocial}</p>
                <p className="f-rut num">RUT {rutMostrar(c.rut)}</p>
                <div className="f-tags">
                  <Pill tono={c.activo ? "verde" : "gris"}>{c.activo ? "Activo" : "Inactivo"}</Pill>
                  <Pill tono="morado">Lista {c.listaPrecioId} · {c.listaNombre}</Pill>
                  {c.tipo === "constructora" && <Pill tono="azul">Constructora</Pill>}
                </div>
              </div>
            </div>
            <dl className="f-grid">
              <Dato rotulo="RUT">{rutMostrar(c.rut)}</Dato>
              <Dato rotulo="Razón social">{c.razonSocial}</Dato>
              <Dato rotulo="Contacto">{c.contacto}</Dato>
              <Dato rotulo="Teléfonos">{c.telefono}</Dato>
              <Dato rotulo="Email" ancho>
                {c.email && (EMAIL_RE.test(c.email) ? <a href={`mailto:${c.email}`}>{c.email}</a> : c.email)}
              </Dato>
              <Dato rotulo="Dirección" ancho>{c.direccion}</Dato>
              <Dato rotulo="Comuna">{c.comuna}</Dato>
              <Dato rotulo="Región">{nombreRegion(c.region)}</Dato>
              <Dato rotulo="Ejecutivo DMC">{c.ejecutivoNombre}</Dato>
              <Dato rotulo="Lista de precios">{listaEtiqueta(c.listaPrecioId, c.listaNombre)}</Dato>
              {c.tipo === "constructora" && <Dato rotulo="Trabaja para" ancho>{trabajaPara}</Dato>}
              {constructoras && <Dato rotulo="Constructoras que le trabajan" ancho>{constructoras}</Dato>}
            </dl>
          </DlgCuerpo>
          <DlgPie crudo>
            <div className="grp">
              <Boton variante="secundario" icono="editar" id="cli-v-edit" onClick={() => alEditar(c)}>Editar</Boton>
              <Boton variante="secundario" icono="lista" id="cli-v-pl" onClick={() => alListaPrecios(c)}>Lista de precios</Boton>
              <BotonEnlace variante="secundario" icono="sucursales" id="cli-v-suc" href={`/comercial/clientes/${c.id}/sucursales`} onClick={alCerrar}>
                Sucursales
              </BotonEnlace>
            </div>
            <Boton variante="primario" onClick={alCerrar}>Cerrar ficha</Boton>
          </DlgPie>
        </>
      )}
    </DialogoDlg>
  );
}
