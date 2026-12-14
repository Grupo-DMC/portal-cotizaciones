"use client";

import Image from "next/image";
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { errorIdentificador, normalizarIdentificador, pareceRut } from "@/lib/identificador";
import { formatearRut, validarRut } from "@/lib/rut";
import { iniciarSesion, recuperarClave } from "./actions";
import { useOndas } from "./ondas";
import "./login.css";

const ICONOS = {
  user: <><path d="M20 21a8 8 0 0 0-16 0" /><circle cx="12" cy="8" r="4" /></>,
  lock: <><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>,
  eye: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>,
  eyeOff: <><path d="M3 3l18 18" /><path d="M10.6 5.1A10.7 10.7 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a10.5 10.5 0 0 0 4.4-1" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></>,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  arrowLeft: <path d="M19 12H5M11 6l-6 6 6 6" />,
  alert: <><circle cx="12" cy="12" r="9" /><path d="M12 8v5M12 16.5v.01" /></>,
  check: <><circle cx="12" cy="12" r="9" /><path d="m8 12.5 2.8 2.8L16.5 9.5" /></>,
};

function Icono({ n, className }: { n: keyof typeof ICONOS; className?: string }) {
  return (
    <svg className={className ? `acc-i ${className}` : "acc-i"} viewBox="0 0 24 24" aria-hidden="true">
      {ICONOS[n]}
    </svg>
  );
}

function ErrorCampo({ id, texto }: { id: string; texto: string }) {
  return (
    <p className="acc-msg" id={id} hidden={!texto}>
      <Icono n="alert" />
      <span>{texto}</span>
    </p>
  );
}

const SIN_CONEXION = "No pudimos conectar con el servidor. Revisa tu conexión e inténtalo nuevamente.";
const sinSuscripcion = () => () => {};

type Vista = "login" | "recover" | "done";

export function Acceso({ next, demo, anio }: { next?: string; demo: boolean; anio: number }) {
  const [vista, setVista] = useState<Vista>("login");
  const [errUser, setErrUser] = useState("");
  const [errPass, setErrPass] = useState("");
  const [errR, setErrR] = useState("");
  const [alerta, setAlerta] = useState("");
  const [enviado, setEnviado] = useState(false);
  const [alertaR, setAlertaR] = useState(false);
  const [verClave, setVerClave] = useState(false);
  const [mayus, setMayus] = useState(false);
  const [cargando, setCargando] = useState<"login" | "recover" | null>(null);
  // Hasta que la página está activa no se puede enviar (ni con Enter): evita un envío nativo del formulario.
  const listo = useSyncExternalStore(sinSuscripcion, () => true, () => false);

  const ocupado = useRef(false);
  const caja = useRef<HTMLElement>(null);
  const user = useRef<HTMLInputElement>(null);
  const pass = useRef<HTMLInputElement>(null);
  const remember = useRef<HTMLInputElement>(null);
  const rUser = useRef<HTMLInputElement>(null);
  const tituloHecho = useRef<HTMLHeadingElement>(null);
  const { lienzo, banner, pulso } = useOndas();

  // Si el navegador restaura la página con "Atrás" tras ingresar, se vuelve a pedir al servidor.
  useEffect(() => {
    const alVolver = (e: PageTransitionEvent) => { if (e.persisted) window.location.reload(); };
    window.addEventListener("pageshow", alVolver);
    return () => window.removeEventListener("pageshow", alVolver);
  }, []);

  function sacudir() {
    const el = caja.current;
    if (!el) return;
    el.classList.remove("acc-shake");
    void el.offsetWidth;
    el.classList.add("acc-shake");
  }

  function mostrar(v: Vista) {
    flushSync(() => setVista(v));
    caja.current?.classList.remove("acc-shake");
  }

  function ocupar(cual: "login" | "recover" | null) {
    ocupado.current = cual !== null;
    setCargando(cual);
  }

  async function ingresar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (ocupado.current || !user.current || !pass.current) return;
    setAlerta("");
    const quien = user.current.value.trim();
    const clave = pass.current.value;
    const uErr = errorIdentificador(quien);
    const pErr = clave ? "" : "Ingresa tu contraseña.";
    setErrUser(uErr);
    setErrPass(pErr);
    if (uErr || pErr) {
      (uErr ? user : pass).current?.focus();
      sacudir();
      return;
    }

    const datos = new FormData();
    datos.set("user", normalizarIdentificador(quien));
    datos.set("password", clave);
    if (remember.current?.checked) datos.set("remember", "on");
    if (next) datos.set("next", next);

    const fallar = (mensaje: string) => {
      flushSync(() => setAlerta(mensaje));
      sacudir();
      if (pass.current) {
        pass.current.value = "";
        pass.current.focus();
      }
    };

    ocupar("login");
    try {
      const r = await iniciarSesion(datos);
      if (r.ok) {
        pulso();
        mostrar("done");
        tituloHecho.current?.focus();
        setTimeout(() => window.location.assign(r.destino), 700);
        return; // sigue ocupado hasta que cargue la página siguiente
      }
      fallar(r.error);
      ocupar(null);
    } catch {
      fallar(SIN_CONEXION);
      ocupar(null);
    }
  }

  async function recuperar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (ocupado.current || !rUser.current) return;
    setEnviado(false);
    setAlertaR(false);
    const v = rUser.current.value.trim();
    const err = errorIdentificador(v);
    if (err) {
      setErrR(err);
      rUser.current.focus();
      sacudir();
      return;
    }
    const datos = new FormData();
    datos.set("user", normalizarIdentificador(v));
    ocupar("recover");
    let ok = false;
    try {
      ok = await recuperarClave(datos);
    } catch {
      ok = false;
    }
    if (ok) setEnviado(true);
    else {
      flushSync(() => setAlertaR(true));
      sacudir();
    }
    ocupar(null);
  }

  function olvide() {
    flushSync(() => {
      setEnviado(false);
      setAlertaR(false);
      setErrR("");
      setErrUser("");
      setErrPass("");
      setAlerta("");
    });
    if (rUser.current && user.current) rUser.current.value = user.current.value.trim();
    mostrar("recover");
    rUser.current?.focus();
  }

  function volver() {
    mostrar("login");
    user.current?.focus();
  }

  const formatearAlSalir = () => {
    const el = user.current;
    if (!el) return;
    const v = el.value.trim();
    if (pareceRut(v) && validarRut(v)) el.value = formatearRut(v);
  };

  const revisarMayus = (e: KeyboardEvent<HTMLInputElement>) => {
    // El autocompletado dispara eventos de teclado sin getModifierState.
    setMayus(Boolean(e.getModifierState?.("CapsLock")));
  };

  return (
    <div className="acc-shell">
      <aside className="acc-brand" ref={banner} aria-hidden="true">
        <Image className="acc-photo" src="/img/login-banner.jpg" alt="" width={1280} height={800} unoptimized loading="eager" fetchPriority="high" />
        <canvas className="acc-waves" ref={lienzo} />
        <div className="acc-brand-copy">
          <p className="acc-brand-kicker">Ideas tecnológicas de seguridad</p>
          <h2>Protegemos el retail con tecnología que no se detiene.</h2>
          <p>Accede a la plataforma de Grupo DMC con tu cuenta.</p>
        </div>
      </aside>

      <main className="acc-panel">
        <div className="acc-stage">
          <section className="acc-form-wrap" ref={caja}>
            <Image className="acc-logo" src="/img/dmc-barra.png" alt="Grupo DMC, Ideas Tecnológicas de Seguridad" width={561} height={199} unoptimized loading="eager" />

            {/* Vista: iniciar sesión */}
            <div hidden={vista !== "login"}>
              <h1 className="acc-title" tabIndex={-1}>Iniciar sesión</h1>
              <p className="acc-sub">Ingresa tus credenciales para continuar.</p>

              <div className="acc-alert" role="alert" hidden={!alerta}>
                <Icono n="alert" />
                <span>{alerta}</span>
              </div>

              <form method="post" noValidate onSubmit={ingresar}>
                <div className="acc-field">
                  <label htmlFor="user">Usuario, RUT o correo</label>
                  <div className="acc-control">
                    <Icono n="user" className="acc-ico" />
                    <input
                      ref={user} id="user" name="user" type="text" autoComplete="username" autoCapitalize="none" spellCheck={false}
                      placeholder="12.345.678-5 o nombre@empresa.cl" maxLength={120} required
                      aria-describedby="userMsg" aria-invalid={errUser ? true : undefined}
                      onBlur={formatearAlSalir}
                      onChange={() => { setErrUser(""); setAlerta(""); }}
                    />
                  </div>
                  <ErrorCampo id="userMsg" texto={errUser} />
                </div>

                <div className="acc-field">
                  <label htmlFor="pass">Contraseña</label>
                  <div className="acc-control acc-has-action">
                    <Icono n="lock" className="acc-ico" />
                    <input
                      ref={pass} id="pass" name="password" type={verClave ? "text" : "password"} autoComplete="current-password"
                      placeholder="Tu contraseña" maxLength={200} required
                      aria-describedby="passMsg caps" aria-invalid={errPass ? true : undefined}
                      onChange={() => { setErrPass(""); setAlerta(""); }}
                      onKeyDown={revisarMayus}
                      onKeyUp={revisarMayus}
                      onBlur={() => setMayus(false)}
                    />
                    <button
                      className="acc-reveal" type="button" aria-pressed={verClave}
                      aria-label={verClave ? "Ocultar contraseña" : "Mostrar contraseña"}
                      onClick={() => { flushSync(() => setVerClave((v) => !v)); pass.current?.focus(); }}
                    >
                      <Icono n={verClave ? "eyeOff" : "eye"} />
                    </button>
                  </div>
                  <ErrorCampo id="passMsg" texto={errPass} />
                  <p className="acc-note" id="caps" hidden={!mayus}>
                    <Icono n="alert" />
                    <span>Bloq Mayús está activado.</span>
                  </p>
                </div>

                <div className="acc-row">
                  <label className="acc-check">
                    <input ref={remember} type="checkbox" name="remember" />
                    <span>Mantener sesión</span>
                  </label>
                  <button className="acc-link" type="button" onClick={olvide}>¿Olvidaste tu contraseña?</button>
                </div>

                <button className="acc-btn" type="submit" disabled={!listo} data-state={cargando === "login" ? "loading" : ""} aria-busy={cargando === "login"}>
                  <span>Ingresar</span>
                  <Icono n="arrow" className="acc-arrow" />
                  <span className="acc-spinner" aria-hidden="true" />
                </button>
              </form>

              <p className="acc-help">¿Problemas para ingresar? Contacta al área de TI de Grupo DMC o a tu ejecutivo de cuenta.</p>
            </div>

            {/* Vista: recuperar contraseña */}
            <div hidden={vista !== "recover"}>
              <h1 className="acc-title" tabIndex={-1}>Recuperar contraseña</h1>
              <p className="acc-sub">Te enviaremos las instrucciones a tu correo.</p>

              <div className="acc-notice" role="status" hidden={!enviado}>
                <Icono n="check" />
                <span>Si existe una cuenta con esos datos, recibirás las instrucciones en tu correo en unos minutos.</span>
              </div>
              <div className="acc-alert" role="alert" hidden={!alertaR}>
                <Icono n="alert" />
                <span>No pudimos enviar la solicitud. Inténtalo nuevamente en unos minutos.</span>
              </div>

              <form method="post" noValidate onSubmit={recuperar}>
                <div className="acc-field">
                  <label htmlFor="rUser">Usuario, RUT o correo</label>
                  <div className="acc-control">
                    <Icono n="user" className="acc-ico" />
                    <input
                      ref={rUser} id="rUser" name="rUser" type="text" autoComplete="username" autoCapitalize="none" spellCheck={false}
                      maxLength={120} required aria-describedby="rUserMsg" aria-invalid={errR ? true : undefined}
                      onChange={() => { setErrR(""); setAlerta(""); }}
                    />
                  </div>
                  <ErrorCampo id="rUserMsg" texto={errR} />
                </div>
                <div className="acc-gap-8" />
                <button className="acc-btn" type="submit" disabled={!listo} data-state={cargando === "recover" ? "loading" : ""} aria-busy={cargando === "recover"}>
                  <span>Enviar instrucciones</span>
                  <span className="acc-spinner" aria-hidden="true" />
                </button>
              </form>

              <button className="acc-btn-ghost" type="button" onClick={volver}>
                <Icono n="arrowLeft" />
                Volver a iniciar sesión
              </button>
            </div>

            {/* Vista: acceso correcto */}
            <div hidden={vista !== "done"}>
              <div className="acc-done-ico">
                <svg className="acc-i" viewBox="0 0 24 24" aria-hidden="true">
                  <path className="acc-tick" d="m5 12.5 4.5 4.5L19 7.5" />
                </svg>
              </div>
              <h1 className="acc-title" tabIndex={-1} ref={tituloHecho}>Acceso correcto</h1>
              <p className="acc-sub">Te estamos redirigiendo…</p>
              <div className="acc-bar" aria-hidden="true"><i /></div>
            </div>
          </section>
        </div>

        <footer className="acc-panel-foot">
          <span>© {anio} Grupo DMC · Ideas Tecnológicas de Seguridad</span>
          {demo && <span className="acc-badge-demo">Modo demostración</span>}
        </footer>
      </main>
    </div>
  );
}
