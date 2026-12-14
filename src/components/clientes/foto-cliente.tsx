"use client";

import { useRef, useState, type DragEvent } from "react";
import { errorArchivoFoto, MSG_FOTO, reducirFoto } from "@/lib/foto-cliente";
import { Icono } from "../ui/icons";
import { AvatarCliente } from "./avatar-cliente";

/**
 * Zona de la foto del formulario de cliente (`div.photo-up#cli-drop`, P L1865-1877 / L3020-3055).
 * Vista previa del avatar (`lg`), arrastrar y soltar (`.over`), "Subir foto" / "Cambiar foto" y "Quitar foto".
 * Valida tipo (`image/*`) y peso (10 MB) con los mensajes de la demo y reduce a 480 px (JPEG .86) antes de entregar.
 *
 * Controlado: `fotoUrl` es lo que se muestra (data URL nueva o `/api/clientes/{id}/foto?v=…`; null = sin foto);
 * `alCambiar(dataUrl)` entrega la foto nueva y `alCambiar(null)` pide quitarla. La vista previa sin foto muestra las
 * iniciales (o el ícono) con el nombre y el RUT que se están escribiendo, y se repinta con ambos.
 * `errorServidor`: mensaje de la acción de guardar para la foto (se muestra en el mismo `p.err`).
 */
export function FotoCliente({
  razonSocial, rut, fotoUrl, alCambiar, errorServidor,
}: {
  razonSocial: string;
  rut: string;
  fotoUrl: string | null;
  alCambiar: (dataUrl: string | null) => void;
  errorServidor?: string;
}) {
  const [encima, setEncima] = useState(false);
  const [errorLocal, setErrorLocal] = useState("");
  const archivo = useRef<HTMLInputElement>(null);
  const subir = useRef<HTMLButtonElement>(null);
  const mensaje = errorLocal || errorServidor || "";

  async function tomar(f: File | undefined) {
    setErrorLocal("");
    if (!f) return;
    const e = errorArchivoFoto(f);
    if (e) {
      setErrorLocal(e);
      return;
    }
    try {
      alCambiar(await reducirFoto(f));
    } catch {
      setErrorLocal(MSG_FOTO.noSePudoLeer);
    }
  }

  // Como la demo: dragenter/dragover marcan la zona; dragleave/drop la desmarcan; drop toma el primer archivo.
  const entrar = (e: DragEvent) => {
    e.preventDefault();
    setEncima(true);
  };
  const salir = (e: DragEvent) => {
    e.preventDefault();
    setEncima(false);
  };

  return (
    <div
      className={encima ? "photo-up over" : "photo-up"}
      id="cli-drop"
      onDragEnter={entrar}
      onDragOver={entrar}
      onDragLeave={salir}
      onDrop={(e) => {
        salir(e);
        void tomar(e.dataTransfer.files[0]);
      }}
    >
      <div id="cli-f-avwrap">
        <AvatarCliente razonSocial={razonSocial} rut={rut} fotoUrl={fotoUrl} tamano="lg" alt="Vista previa de la foto" />
      </div>
      <div className="ph-info">
        <b>Foto del cliente</b>
        <span>Arrastra una imagen aquí o súbela. JPG, PNG o WebP, hasta 10 MB; se ajusta sola.</span>
        <div className="ph-btns">
          <button ref={subir} className="btn sec sm" type="button" id="cli-f-up" onClick={() => archivo.current?.click()}>
            <Icono nombre="usuario" />
            {fotoUrl ? "Cambiar foto" : "Subir foto"}
          </button>
          <button
            className="btn sec sm"
            type="button"
            id="cli-f-rm"
            hidden={!fotoUrl}
            onClick={() => {
              setErrorLocal("");
              alCambiar(null);
              subir.current?.focus();
            }}
          >
            Quitar foto
          </button>
        </div>
        <p className="err" id="cli-e-photo" role="alert" hidden={!mensaje}>{mensaje}</p>
      </div>
      <input
        ref={archivo}
        type="file"
        id="cli-f-file"
        accept="image/*"
        hidden
        onChange={(e) => {
          void tomar(e.currentTarget.files?.[0]);
          e.currentTarget.value = "";
        }}
      />
    </div>
  );
}
