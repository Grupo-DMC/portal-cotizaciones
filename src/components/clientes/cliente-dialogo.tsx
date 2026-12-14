"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  listaEtiqueta, urlFotoCliente, type CatalogosCliente, type FilaCliente, type ResultadoGuardarCliente, type TipoCliente,
} from "@/lib/clientes";
import { rutConPuntos } from "@/lib/cliente-avatar";
import {
  asociablesDisponibles, camposIniciales, claveItem, entradaCliente, idControlDeError, itemsIniciales, listasElegibles, nombreCliente,
  primerErrorCliente, regionHeredada, rutsDelMaestro, textoErroresPendientes, validarFormularioCliente,
  type CamposFormulario, type ItemAsociado,
} from "@/lib/formulario-cliente";
import { REGIONES } from "@/lib/permisos";
import { rutValidoPrototipo } from "@/lib/rut";
import type { ErroresCampos } from "@/lib/validar-cliente";
import { catalogosClienteAction, guardarClienteAction } from "@/server/actions/comercial";
import { Boton } from "../ui/button";
import { Combobox, type OpcionCombo } from "../ui/combobox";
import { DialogoDlg, DlgCuerpo, DlgPie } from "../ui/dialogo-dlg";
import { BloqueConstructora } from "./bloque-constructora";
import { FotoCliente } from "./foto-cliente";

const MENSAJE_FALLO = "No se pudo guardar. Inténtalo de nuevo.";

export interface PropsClienteDialogo {
  abierto: boolean;
  /** null = cliente nuevo; con valor = editar. */
  cliente: FilaCliente | null;
  /** Maestro actual: sirve para detectar RUT repetidos y para elegir los clientes que se pueden asociar. */
  filas: FilaCliente[];
  /** Listas, ejecutivos, regiones y asociables. Si falta, el diálogo los pide (`catalogosClienteAction`) al abrir. */
  catalogos?: CatalogosCliente;
  alCerrar: () => void;
  /** Se llama al guardar con éxito (antes de `alCerrar`). `modo` dice si se creó o se editó; `creados` son los asociados nuevos. */
  onGuardado: (resultado: ResultadoGuardarCliente) => void;
}

/**
 * Formulario Nuevo / Editar cliente (`#cli-fdlg`, `.dlg.w1`; P L1852-1922 y L3020-3159): foto, campos en dos columnas,
 * "¿Es una constructora?" con sus asociados y alta rápida. Reutilizable: se abre solo con estas props (Maestro de clientes y
 * Nueva cotización). Debe renderizarse dentro de un ámbito de la hoja del prototipo (`#p-cli` o `.cli-scope`).
 *
 * Él mismo valida (mismas reglas y textos que el servidor), llama a `guardarClienteAction`, muestra los errores por campo
 * (o el mensaje general), bloquea el doble envío y, al éxito, llama a `onGuardado(resultado)` y a `alCerrar()`.
 * Los asociados nuevos de la alta rápida NO se crean hasta guardar el formulario. Esc, la X y Cancelar descartan sin avisar
 * y el fondo no cierra, como la demo. Cada apertura empieza con el formulario limpio.
 */
export function ClienteDialogo({ abierto, cliente, filas, catalogos, alCerrar, onGuardado }: PropsClienteDialogo) {
  const [cargados, setCargados] = useState<CatalogosCliente | null>(null);
  const [falloCatalogos, setFalloCatalogos] = useState(false);
  const enviar = useRef<((e: FormEvent<HTMLFormElement>) => void) | null>(null);
  const hayCatalogos = catalogos !== undefined;

  useEffect(() => {
    if (!abierto || hayCatalogos) return;
    let vigente = true;
    catalogosClienteAction()
      .then((r) => {
        if (!vigente) return;
        if (r.ok) {
          setCargados(r.datos);
          setFalloCatalogos(false);
        } else setFalloCatalogos(true);
      })
      .catch(() => {
        if (vigente) setFalloCatalogos(true);
      });
    return () => {
      vigente = false;
    };
  }, [abierto, hayCatalogos]);

  return (
    <DialogoDlg
      abierto={abierto}
      alCerrar={alCerrar}
      ancho="w1"
      id="cli-fdlg"
      idTitulo="cli-fdlg-t"
      idFormulario="cli-form"
      titulo={cliente ? "Editar cliente" : "Nuevo cliente"}
      etiquetaCerrar="Cerrar sin guardar"
      autoFocus="#cli-f-rut"
      alEnviar={(e) => {
        if (enviar.current) enviar.current(e);
        else e.preventDefault();
      }}
    >
      <FormularioCliente
        cliente={cliente}
        filas={filas}
        catalogos={catalogos ?? cargados}
        falloCatalogos={falloCatalogos && !catalogos}
        alCerrar={alCerrar}
        onGuardado={onGuardado}
        registrarEnvio={(f) => {
          enviar.current = f;
        }}
      />
    </DialogoDlg>
  );
}

/* --------------------------------------------------------------- Formulario */
interface PropsFormulario {
  cliente: FilaCliente | null;
  filas: FilaCliente[];
  catalogos: CatalogosCliente | null;
  falloCatalogos: boolean;
  alCerrar: () => void;
  onGuardado: (resultado: ResultadoGuardarCliente) => void;
  registrarEnvio: (f: ((e: FormEvent<HTMLFormElement>) => void) | null) => void;
}

/** Contenido del diálogo. Solo existe mientras está abierto: su estado nace limpio en cada apertura. */
function FormularioCliente({ cliente, filas, catalogos, falloCatalogos, alCerrar, onGuardado, registrarEnvio }: PropsFormulario) {
  const [campos, setCampos] = useState<CamposFormulario>(() => camposIniciales(cliente));
  const [tipo, setTipo] = useState<TipoCliente>(cliente?.tipo === "constructora" ? "constructora" : "cliente");
  const [items, setItems] = useState<ItemAsociado[]>(() => itemsIniciales(cliente, filas, catalogos?.asociables ?? []));
  // undefined = conservar la foto actual; null = quitarla; texto = data URL nueva.
  const [foto, setFoto] = useState<string | null | undefined>(undefined);
  const [errores, setErrores] = useState<ErroresCampos>({});
  const [general, setGeneral] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [foco, setFoco] = useState<{ id: string; n: number } | null>(null);
  const enviandoAhora = useRef(false);
  const vivo = useRef(true);
  const contador = useRef(0);

  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);

  // El foco se pide por estado y se aplica tras pintar: el control puede estar recién mostrado (panel de alta rápida).
  useEffect(() => {
    if (foco) document.getElementById(foco.id)?.focus();
  }, [foco]);
  const pedirFoco = (id: string | null) => {
    if (id) setFoco((f) => ({ id, n: (f?.n ?? 0) + 1 }));
  };
  useEffect(() => {
    if (general) document.getElementById("cli-e-form")?.scrollIntoView({ block: "nearest" });
  }, [general]);

  /* ---- catálogos derivados ---- */
  const asociablesCatalogo = catalogos?.asociables;
  const fotoActual = cliente?.tieneFoto ? urlFotoCliente(cliente.id, cliente.fotoVersion) : null;
  const fotoVista = foto === undefined ? fotoActual : foto || null;

  const listas = useMemo(() => listasElegibles(catalogos?.listas ?? [], cliente), [catalogos, cliente]);
  const opcionesLista = useMemo<OpcionCombo<string>[]>(
    () => [{ value: "", label: "Seleccionar lista…" }, ...listas.map((l) => ({ value: String(l.id), label: listaEtiqueta(l.id, l.nombre) }))],
    [listas],
  );
  const opcionesEjecutivo = useMemo<OpcionCombo<string>[]>(() => {
    const o: OpcionCombo<string>[] = [{ value: "", label: "Sin ejecutivo" }, ...(catalogos?.ejecutivos ?? []).map((x) => ({ value: String(x.id), label: x.nombre }))];
    // Ejecutivo actual que ya no figura entre los activos: se conserva como opción (como el `setSel` de la demo).
    if (cliente?.ejecutivoId && !o.some((x) => x.value === String(cliente.ejecutivoId))) o.push({ value: String(cliente.ejecutivoId), label: cliente.ejecutivoNombre });
    return o;
  }, [catalogos, cliente]);
  const opcionesRegion = useMemo<OpcionCombo<string>[]>(() => {
    const o: OpcionCombo<string>[] = [{ value: "", label: "Sin región" }, ...REGIONES.map((r) => ({ value: r.value, label: r.label }))];
    const heredada = cliente ? regionHeredada(cliente.region) : null;
    if (heredada) o.push({ value: heredada, label: heredada });
    return o;
  }, [cliente]);
  const opcionesAsociar = useMemo<OpcionCombo<number>[]>(
    () => asociablesDisponibles(filas, asociablesCatalogo, cliente?.id ?? null, items).map((a) => ({ value: a.id, label: `${a.razonSocial} · ${rutConPuntos(a.rut)}` })),
    [filas, asociablesCatalogo, cliente, items],
  );
  const rutsMaestro = useMemo(() => rutsDelMaestro(filas, asociablesCatalogo, cliente?.id ?? null), [filas, asociablesCatalogo, cliente]);
  const listasNuevos = useMemo(() => (catalogos?.listas ?? []).filter((l) => l.activo), [catalogos]);

  /* ---- edición ---- */
  const limpiar = (...claves: string[]) =>
    setErrores((e) => (claves.some((c) => c in e) ? Object.fromEntries(Object.entries(e).filter(([k]) => !claves.includes(k))) : e));
  const limpiarPendientes = () =>
    setErrores((e) => (Object.keys(e).some((k) => k.startsWith("pendientes.")) ? Object.fromEntries(Object.entries(e).filter(([k]) => !k.startsWith("pendientes."))) : e));
  const poner = (campo: keyof CamposFormulario, clave: string, valor: string) => {
    setCampos((c) => ({ ...c, [campo]: valor }));
    limpiar(clave);
  };
  const invalido = (clave: string) => (errores[clave] ? true : undefined);

  /* ---- guardar ---- */
  async function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (enviandoAhora.current) return;
    setGeneral("");
    const errs = validarFormularioCliente(campos, tipo, items, cliente, rutsMaestro);
    setErrores(errs);
    const primero = primerErrorCliente(errs);
    if (primero) {
      pedirFoco(idControlDeError(primero));
      return;
    }
    enviandoAhora.current = true;
    setEnviando(true);
    try {
      // Quitar la foto de un cliente que no tenía no cambia nada: no se envía.
      const fotoEnviada = foto === null && !cliente?.tieneFoto ? undefined : foto;
      const r = await guardarClienteAction(entradaCliente(campos, tipo, items, cliente, fotoEnviada));
      if (r.ok) {
        onGuardado(r.datos);
        if (vivo.current) alCerrar();
        return;
      }
      setErrores(r.errores);
      setGeneral(Object.keys(r.errores).length ? "" : (r.mensaje ?? MENSAJE_FALLO));
      pedirFoco(idControlDeError(primerErrorCliente(r.errores) ?? ""));
    } catch {
      setGeneral(MENSAJE_FALLO);
    } finally {
      enviandoAhora.current = false;
      if (vivo.current) setEnviando(false);
    }
  }
  useLayoutEffect(() => {
    registrarEnvio(guardar);
    return () => registrarEnvio(null);
  });

  const errorPendientes = textoErroresPendientes(errores, items);

  return (
    <>
      <DlgCuerpo>
        <FotoCliente
          razonSocial={campos.razonSocial}
          rut={campos.rut}
          fotoUrl={fotoVista}
          errorServidor={errores.foto}
          alCambiar={(f) => {
            setFoto(f);
            limpiar("foto");
          }}
        />
        <div className="g2">
          <div className="field">
            <label htmlFor="cli-f-rut">RUT<span className="req" aria-hidden="true">*</span></label>
            <input
              className="input" id="cli-f-rut" inputMode="text" autoComplete="off" maxLength={12} placeholder="Ej: 76.123.456-7"
              aria-describedby="cli-e-rut" aria-invalid={invalido("rut")} required value={campos.rut}
              onChange={(e) => poner("rut", "rut", e.target.value)}
              onBlur={() => {
                if (rutValidoPrototipo(campos.rut)) setCampos((c) => ({ ...c, rut: rutConPuntos(c.rut) }));
              }}
            />
            <p className="err" id="cli-e-rut" hidden={!errores.rut}>{errores.rut}</p>
          </div>
          <div className="field">
            <label htmlFor="cli-f-name">Razón social<span className="req" aria-hidden="true">*</span></label>
            <input
              className="input" id="cli-f-name" autoComplete="off" maxLength={120} aria-describedby="cli-e-name"
              aria-invalid={invalido("razonSocial")} required value={campos.razonSocial}
              onChange={(e) => poner("razonSocial", "razonSocial", e.target.value)}
            />
            <p className="err" id="cli-e-name" hidden={!errores.razonSocial}>{errores.razonSocial}</p>
          </div>
          <div className="field">
            <label htmlFor="cli-f-contact">Contacto cliente</label>
            <input
              className="input" id="cli-f-contact" autoComplete="off" maxLength={80} aria-describedby={errores.contacto ? "cli-e-contact" : undefined}
              aria-invalid={invalido("contacto")} value={campos.contacto} onChange={(e) => poner("contacto", "contacto", e.target.value)}
            />
            <ErrorExtra id="cli-e-contact" mensaje={errores.contacto} />
          </div>
          <div className="field">
            <label htmlFor="cli-f-phone">Teléfonos</label>
            <input
              className="input" id="cli-f-phone" type="tel" autoComplete="off" maxLength={30} aria-describedby="cli-e-phone"
              aria-invalid={invalido("telefono")} value={campos.telefono} onChange={(e) => poner("telefono", "telefono", e.target.value)}
            />
            <p className="err" id="cli-e-phone" hidden={!errores.telefono}>{errores.telefono}</p>
          </div>
          <div className="field full">
            <label htmlFor="cli-f-email">Email</label>
            <input
              className="input" id="cli-f-email" type="text" inputMode="email" autoComplete="off" maxLength={120}
              aria-describedby="cli-e-email" placeholder="nombre@empresa.cl" aria-invalid={invalido("email")} value={campos.email}
              onChange={(e) => poner("email", "email", e.target.value)}
            />
            <p className="err" id="cli-e-email" hidden={!errores.email}>{errores.email}</p>
          </div>
          <div className="field full">
            <label htmlFor="cli-f-addr">Dirección</label>
            <input
              className="input" id="cli-f-addr" autoComplete="off" maxLength={160} aria-describedby={errores.direccion ? "cli-e-addr" : undefined}
              aria-invalid={invalido("direccion")} value={campos.direccion} onChange={(e) => poner("direccion", "direccion", e.target.value)}
            />
            <ErrorExtra id="cli-e-addr" mensaje={errores.direccion} />
          </div>
          <div className="field">
            <label htmlFor="cli-f-comuna">Comuna</label>
            <input
              className="input" id="cli-f-comuna" autoComplete="off" maxLength={60} aria-describedby={errores.comuna ? "cli-e-comuna" : undefined}
              aria-invalid={invalido("comuna")} value={campos.comuna} onChange={(e) => poner("comuna", "comuna", e.target.value)}
            />
            <ErrorExtra id="cli-e-comuna" mensaje={errores.comuna} />
          </div>
          <div className="field">
            <label htmlFor="cli-f-region">Región</label>
            <Combobox<string>
              id="cli-f-region" options={opcionesRegion} value={campos.region} valorVacio="" abrirAlEnfocar maxHeight="hoja"
              aria-invalid={!!errores.region} aria-describedby={errores.region ? "cli-e-region" : undefined} onChange={(v) => poner("region", "region", v ?? "")}
            />
            <ErrorExtra id="cli-e-region" mensaje={errores.region} />
          </div>
          <div className="field">
            <label htmlFor="cli-f-exec">Ejecutivo DMC</label>
            <Combobox<string>
              id="cli-f-exec" options={opcionesEjecutivo} value={campos.ejecutivo} valorVacio="" abrirAlEnfocar maxHeight="hoja"
              aria-invalid={!!errores.ejecutivoId} aria-describedby={errores.ejecutivoId ? "cli-e-exec" : undefined} onChange={(v) => poner("ejecutivo", "ejecutivoId", v ?? "")}
            />
            <ErrorExtra id="cli-e-exec" mensaje={errores.ejecutivoId} />
          </div>
          <div className="field">
            <label htmlFor="cli-f-lista">Lista de precios<span className="req" aria-hidden="true">*</span></label>
            <Combobox<string>
              id="cli-f-lista" options={opcionesLista} value={campos.lista} valorVacio="" abrirAlEnfocar maxHeight="hoja"
              aria-invalid={!!errores.listaPrecioId} aria-describedby="cli-e-lista" onChange={(v) => poner("lista", "listaPrecioId", v ?? "")}
            />
            <p className="err" id="cli-e-lista" hidden={!errores.listaPrecioId}>{errores.listaPrecioId}</p>
          </div>
          <BloqueConstructora
            tipo={tipo}
            alCambiarTipo={(t) => {
              setTipo(t);
              limpiar("clientesAsociados");
            }}
            items={items}
            alQuitar={(clave) => {
              setItems((l) => l.filter((i) => claveItem(i) !== clave));
              limpiarPendientes();
            }}
            opciones={opcionesAsociar}
            alAsociar={(id) => {
              setItems((l) => (l.some((i) => i.tipo === "existente" && i.id === id) ? l : [...l, { tipo: "existente", id, nombre: nombreCliente(id, filas, asociablesCatalogo ?? []) }]));
              limpiar("clientesAsociados");
            }}
            errorAsociados={errores.clientesAsociados}
            erroresPendientes={errorPendientes}
            listas={listasNuevos}
            listaFormulario={campos.lista}
            rutsExistentes={rutsMaestro}
            alAgregarPendiente={(p) => {
              contador.current += 1;
              setItems((l) => [...l, { tipo: "nuevo", clave: `n${contador.current}`, razonSocial: p.razonSocial, rut: p.rut, listaPrecioId: p.listaPrecioId }]);
              limpiar("clientesAsociados");
              limpiarPendientes();
            }}
            alDescartarErroresPendientes={limpiarPendientes}
          />
          <p className="err full" id="cli-e-form" role="alert" hidden={!general && !falloCatalogos}>
            {general || (falloCatalogos ? "No se pudieron cargar las listas, los ejecutivos y los clientes. Cierra el formulario y vuelve a abrirlo." : "")}
          </p>
        </div>
      </DlgCuerpo>
      <DlgPie nota={<span className="req-note"><span className="req" style={{ margin: 0 }}>*</span> Campo obligatorio</span>}>
        <Boton variante="secundario" onClick={alCerrar}>Cancelar</Boton>
        <Boton variante="primario" type="submit" id="cli-f-save" disabled={enviando} aria-busy={enviando || undefined}>
          {cliente ? "Guardar cambios" : "Guardar cliente"}
        </Boton>
      </DlgPie>
    </>
  );
}

/** `p.err` de un campo que en la demo no tiene mensaje propio (sus `maxlength` lo evitan): solo aparece si el servidor lo envía. */
function ErrorExtra({ id, mensaje }: { id: string; mensaje?: string }) {
  return mensaje ? <p className="err" id={id}>{mensaje}</p> : null;
}
