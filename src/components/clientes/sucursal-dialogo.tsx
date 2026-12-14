"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useAviso } from "@/components/ui/avisos";
import { Boton } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { DialogoDlg, DlgCuerpo, DlgPie } from "@/components/ui/dialogo-dlg";
import type { FilaSucursal, SucursalGuardada } from "@/lib/clientes";
import { REGIONES } from "@/lib/permisos";
import { AVISOS, ORDEN_ERRORES_SUCURSAL, validarSucursal, type ErroresCampos } from "@/lib/validar-cliente";
import { guardarSucursalAction } from "@/server/actions/comercial";

/** Sucursal de un cliente tal como la necesita el diálogo para saber si ya hay casa matriz. */
export interface OtraSucursal { id: number; nombre: string; casaMatriz: boolean }

export interface PropsSucursalDialogo {
  abierto: boolean;
  clienteId: number;
  /** Con él, el título de una sucursal nueva es "Nueva sucursal · {cliente}" (como al abrirla desde Nueva cotización). */
  clienteNombre?: string;
  /** null / undefined = sucursal nueva. */
  sucursal?: FilaSucursal | null;
  /** Sucursales del cliente: sirven para el aviso de casa matriz existente y para marcar la primera como matriz. */
  otras: readonly OtraSucursal[];
  alCerrar: () => void;
  onGuardado: (sucursal: SucursalGuardada, modo: "creada" | "editada") => void;
  /** Oculta el campo "Estado" (la sucursal nace activa): así se abre desde Nueva cotización, igual que la demo. En Comercial se muestra. */
  sinEstado?: boolean;
}

interface Valores {
  nombre: string;
  direccion: string;
  comuna: string;
  region: string;
  encargado: string;
  telefono: string;
  email: string;
  matriz: boolean;
  /** Estado de la sucursal (la demo no lo tiene; el sistema sí): una nueva parte activa. */
  activo: boolean;
}

const ESTADOS = [{ value: "1", label: "Activo" }, { value: "0", label: "Desactivado" }];

const MENSAJE_FALLO = "No se pudo guardar la sucursal. Inténtalo de nuevo.";

/** Campos con mensaje propio en el formulario de la demo: clave de la action -> id del control. */
const CONTROL_DE_ERROR: Record<string, string> = {
  nombre: "suc-f-name",
  telefonoEncargado: "suc-f-phone",
  emailEncargado: "suc-f-email",
};
type ClaveError = keyof typeof CONTROL_DE_ERROR;

/** La primera sucursal de un cliente parte como casa matriz (la action no lo fuerza); al editar se refleja su valor. */
function valoresIniciales(s: FilaSucursal | null | undefined, otras: readonly OtraSucursal[]): Valores {
  return {
    nombre: s?.nombre ?? "",
    direccion: s?.direccion ?? "",
    comuna: s?.comuna ?? "",
    region: s?.region ?? "",
    encargado: s?.encargado ?? "",
    telefono: s?.telefonoEncargado ?? "",
    email: s?.emailEncargado ?? "",
    matriz: s ? s.casaMatriz : otras.length === 0,
    activo: s ? s.activo : true,
  };
}

/**
 * Formulario de sucursal de la demo (`#suc-sdlg`): lo usan la pantalla de Sucursales y Nueva cotización.
 * Valida con las reglas de `validar-cliente` (las mismas que repite el servidor), llama él mismo a la action,
 * avisa con el toast de la demo y, al guardar, llama a `onGuardado` y `alCerrar`. Debe renderizarse dentro de
 * `#p-suc` o de un `.suc-scope` (ver `DialogoDlg`). Cada apertura empieza con el formulario limpio.
 */
export function SucursalDialogo({ abierto, clienteId, clienteNombre, sucursal, otras, alCerrar, onGuardado, sinEstado = false }: PropsSucursalDialogo) {
  const avisar = useAviso();
  const edita = !!sucursal;
  const [valores, setValores] = useState<Valores>(() => valoresIniciales(sucursal, otras));
  const [errores, setErrores] = useState<ErroresCampos>({});
  const [general, setGeneral] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [estabaAbierto, setEstabaAbierto] = useState(abierto);
  const enviandoAhora = useRef(false);
  const apertura = useRef(0);

  // Cada apertura reinicia el estado (se compara durante el render: sin un pintado intermedio con datos viejos).
  if (abierto !== estabaAbierto) {
    setEstabaAbierto(abierto);
    if (abierto) {
      setValores(valoresIniciales(sucursal, otras));
      setErrores({});
      setGeneral("");
      setEnviando(false);
    }
  }
  useEffect(() => {
    if (abierto) {
      apertura.current += 1;
      enviandoAhora.current = false;
    }
  }, [abierto]);

  const regiones = useMemo(() => {
    const base = [{ value: "", label: "Sin región" }, ...REGIONES.map((r) => ({ value: r.value as string, label: r.label as string }))];
    // Una región heredada que no está en la lista se conserva tal cual (el servidor la acepta si no cambia).
    const actual = sucursal?.region;
    return actual && !base.some((o) => o.value === actual) ? [...base, { value: actual, label: actual }] : base;
  }, [sucursal?.region]);

  const otraMatriz = otras.find((o) => o.casaMatriz && o.id !== sucursal?.id);
  const notaMatriz = otraMatriz ? `Ya existe una casa matriz (${otraMatriz.nombre}). Si marcas esta, pasará a ser la nueva.` : "";

  const cambiar = <K extends keyof Valores>(k: K, v: Valores[K], error?: ClaveError) => {
    setValores((x) => ({ ...x, [k]: v }));
    // Como la demo: al escribir en un campo con error, el error desaparece.
    if (error && errores[error]) {
      setErrores((e) => {
        const resto = { ...e };
        delete resto[error];
        return resto;
      });
    }
  };

  /** Muestra los errores y lleva el foco al primero (orden de la demo: nombre, teléfono, email). */
  function mostrar(e: ErroresCampos, mensaje?: string) {
    setErrores(e);
    const propios = Object.keys(CONTROL_DE_ERROR);
    const ajenos = Object.entries(e).filter(([k]) => !propios.includes(k)).map(([, m]) => m);
    setGeneral([mensaje, ...ajenos].filter(Boolean).join(" "));
    const primero = ORDEN_ERRORES_SUCURSAL.find((k) => e[k]);
    if (primero) document.getElementById(CONTROL_DE_ERROR[primero])?.focus();
  }

  async function enviar(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (enviandoAhora.current) return;
    const v = Object.fromEntries(Object.entries(valores).map(([k, x]) => [k, typeof x === "string" ? x.trim() : x])) as unknown as Valores;
    const malos = validarSucursal(
      { nombre: v.nombre, direccion: v.direccion, comuna: v.comuna, region: v.region, encargado: v.encargado, telefonoEncargado: v.telefono, emailEncargado: v.email },
      { regionActual: sucursal?.region },
    );
    if (Object.keys(malos).length) return mostrar(malos);

    enviandoAhora.current = true;
    setEnviando(true);
    setErrores({});
    setGeneral("");
    const sesion = apertura.current;
    let r: Awaited<ReturnType<typeof guardarSucursalAction>>;
    try {
      r = await guardarSucursalAction({
        clienteId,
        id: sucursal?.id ?? null,
        nombre: v.nombre,
        direccion: v.direccion,
        comuna: v.comuna,
        region: v.region,
        encargado: v.encargado,
        telefonoEncargado: v.telefono,
        emailEncargado: v.email,
        casaMatriz: v.matriz,
        activo: v.activo,
      });
    } catch {
      r = { ok: false, errores: {}, mensaje: MENSAJE_FALLO };
    }
    // Si el diálogo se cerró y se volvió a abrir mientras tanto, el resultado ya no le pertenece.
    const vigente = apertura.current === sesion;
    if (vigente) {
      enviandoAhora.current = false;
      setEnviando(false);
    }
    if (!r.ok) {
      if (vigente) mostrar(r.errores, r.mensaje);
      return;
    }
    avisar(r.aviso ?? (edita ? AVISOS.sucursalActualizada : AVISOS.sucursalCreada));
    onGuardado(r.datos, edita ? "editada" : "creada");
    if (vigente) alCerrar();
  }

  return (
    <DialogoDlg
      id="suc-sdlg"
      idFormulario="suc-form"
      idTitulo="suc-sdlg-t"
      ancho="w1"
      abierto={abierto}
      alCerrar={alCerrar}
      etiquetaCerrar="Cerrar sin guardar"
      autoFocus="#suc-f-name"
      alEnviar={enviar}
      titulo={edita ? "Editar sucursal" : clienteNombre ? `Nueva sucursal · ${clienteNombre}` : "Nueva sucursal"}
    >
      <DlgCuerpo>
        <div className="g2">
          <div className="field full">
            <label htmlFor="suc-f-name">Nombre de la sucursal<span className="req" aria-hidden="true">*</span></label>
            <input
              className="input"
              id="suc-f-name"
              autoComplete="off"
              maxLength={100}
              aria-describedby="suc-e-name"
              aria-invalid={errores.nombre ? "true" : undefined}
              required
              value={valores.nombre}
              onChange={(e) => cambiar("nombre", e.target.value, "nombre")}
            />
            <p className="err" id="suc-e-name" hidden={!errores.nombre}>{errores.nombre}</p>
          </div>
          <div className="field full">
            <label htmlFor="suc-f-addr">Dirección</label>
            <input className="input" id="suc-f-addr" autoComplete="off" maxLength={160} value={valores.direccion} onChange={(e) => cambiar("direccion", e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="suc-f-comuna">Comuna</label>
            <input className="input" id="suc-f-comuna" autoComplete="off" maxLength={60} value={valores.comuna} onChange={(e) => cambiar("comuna", e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="suc-f-region">Región</label>
            <Combobox<string>
              id="suc-f-region"
              options={regiones}
              value={valores.region}
              onChange={(r) => cambiar("region", r ?? "")}
              abrirAlEnfocar
              valorVacio=""
              maxHeight="hoja"
            />
          </div>
          <div className="field">
            <label htmlFor="suc-f-boss">Encargado local</label>
            <input className="input" id="suc-f-boss" autoComplete="off" maxLength={80} value={valores.encargado} onChange={(e) => cambiar("encargado", e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="suc-f-phone">Teléfono encargado</label>
            <input
              className="input"
              id="suc-f-phone"
              type="tel"
              autoComplete="off"
              maxLength={30}
              aria-describedby="suc-e-phone"
              aria-invalid={errores.telefonoEncargado ? "true" : undefined}
              value={valores.telefono}
              onChange={(e) => cambiar("telefono", e.target.value, "telefonoEncargado")}
            />
            <p className="err" id="suc-e-phone" hidden={!errores.telefonoEncargado}>{errores.telefonoEncargado}</p>
          </div>
          <div className="field full">
            <label htmlFor="suc-f-email">Email encargado</label>
            <input
              className="input"
              id="suc-f-email"
              type="text"
              inputMode="email"
              autoComplete="off"
              maxLength={120}
              aria-describedby="suc-e-email"
              aria-invalid={errores.emailEncargado ? "true" : undefined}
              placeholder="nombre@empresa.cl"
              value={valores.email}
              onChange={(e) => cambiar("email", e.target.value, "emailEncargado")}
            />
            <p className="err" id="suc-e-email" hidden={!errores.emailEncargado}>{errores.emailEncargado}</p>
          </div>
          {/* Campo "Estado": extra del sistema (la demo no lo tiene). Va después del email y antes de la casilla de matriz. */}
          {!sinEstado && (
            <div className="field">
              <label htmlFor="suc-f-estado">Estado</label>
              <Combobox<string>
                id="suc-f-estado"
                options={ESTADOS}
                value={valores.activo ? "1" : "0"}
                onChange={(e) => cambiar("activo", e !== "0")}
                abrirAlEnfocar
                maxHeight="hoja"
              />
            </div>
          )}
          <div className="full">
            <label className="chk">
              <input type="checkbox" id="suc-f-matriz" checked={valores.matriz} onChange={(e) => cambiar("matriz", e.target.checked)} />
              {" "}Es la casa matriz
            </label>
            <span className="req-note" id="suc-f-matriz-note">{notaMatriz}</span>
          </div>
          {/* Error sin campo propio (regla de negocio, permiso, fallo de red): la demo no lo tiene, el sistema sí. */}
          <p className="err full" role="alert" hidden={!general}>{general}</p>
        </div>
      </DlgCuerpo>
      <DlgPie nota={<span className="req-note"><span className="req" style={{ margin: 0 }}>*</span> Campo obligatorio</span>}>
        <Boton variante="secundario" onClick={alCerrar}>Cancelar</Boton>
        <Boton variante="primario" type="submit" disabled={enviando}>{enviando ? "Procesando…" : "Guardar sucursal"}</Boton>
      </DlgPie>
    </DialogoDlg>
  );
}
