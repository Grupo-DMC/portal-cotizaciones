import type { Metadata } from "next";
import Link from "next/link";
import { AnilloEstados } from "@/components/inicio/anillo-estados";
import { DocumentosRecientes } from "@/components/inicio/documentos-recientes";
import { enMillones, pesosCortos } from "@/components/inicio/formato";
import { GraficoNeto } from "@/components/inicio/grafico-neto";
import { SeguimientoInicio } from "@/components/inicio/seguimiento-inicio";
import { Icono } from "@/components/ui/icons";
import { esAdministrador, puede, puedeAlguno, requireUser } from "@/server/auth/dal";
import { PERMISOS_COTIZACION } from "@/lib/permisos";
import { resumenInicio } from "@/server/data/queries";
import { formatCLP, MESES } from "@/lib/format";
import { hoy } from "@/server/reloj";
import { uno, type SearchParams } from "@/lib/urls";

export const metadata: Metadata = { title: "Inicio" };

const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const nombreMes = (m: number) => MESES[m - 1];

export default async function Inicio({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireUser();
  const sp = await searchParams;
  // Como MenuDespuesLogin.aspx.cs: lo de documentos se carga con permiso 301 o 302.
  const verDocumentos = puedeAlguno(user, PERMISOS_COTIZACION);
  const verListado = puede(user, 302);
  const r = verDocumentos ? await resumenInicio({ usuarioId: user.id, verEquipo: esAdministrador(user) }) : null;

  const dia = hoy();
  const mes = nombreMes(Number(dia.slice(5, 7)));
  const fechaLarga = `${DIAS[new Date(`${dia}T00:00:00Z`).getUTCDay()]} ${Number(dia.slice(8, 10))} de ${mes.toLowerCase()} · ${mes} ${dia.slice(0, 4)}`;

  return (
    <div className="page" id="p-inicio">
      {uno(sp, "denegado") && (
        <div className="notice err" role="alert">
          Su rol no tiene permiso para abrir esa página.
        </div>
      )}

      <div id="ini-fu">
        {r && <SeguimientoInicio aviso={r.seguimiento} datos={r.seguimientoDatos} sesionId={user.sesionId} verListado={verListado} />}
      </div>

      <section className="hero" aria-labelledby="ini-hero-t">
        <div className="hero-copy">
          <span className="hero-date">{fechaLarga}</span>
          <h1 id="ini-hero-t">Hola, <b>{user.nombre.split(" ")[0]}</b></h1>
          {r && <MontoDelMes r={r} />}
          <div className="hero-actions">
            {verDocumentos && <Link className="h-btn pri" href="/documentos/cotizacion"><Icono nombre="mas" />Nueva cotización</Link>}
            {verListado && <Link className="h-btn sec" href="/documentos">Ver documentos</Link>}
            {!verDocumentos && puede(user, 101) && <Link className="h-btn pri" href="/bodega/inventario">Ver inventario</Link>}
          </div>
        </div>

        {r && (
          <div className="hero-stats">
            <div className="hs">
              <span>Documentos vigentes</span>
              <b className="num">{r.vigentes}</b>
              <em>emitidos en {mes.toLowerCase()}</em>
            </div>
            <div className="hs">
              <span>Aprobadas</span>
              <b className="num">{r.aprobadas} <small>de {r.totalMes}</small></b>
              <em>{`${r.totalMes ? Math.round((r.aprobadas / r.totalMes) * 100) : 0}% de aprobación`}</em>
            </div>
            <div className="hs wide">
              <span>Ticket promedio</span>
              <b className="num">{formatCLP(r.vigentes ? Math.round(r.total / r.vigentes) : 0)}</b>
              <em>por documento este mes (IVA incl.)</em>
            </div>
          </div>
        )}
      </section>

      {r && (
        <>
          <div className="row">
            <MontoNeto meses={r.meses} verListado={verListado} />

            <section className="panel" aria-labelledby="ini-flow-t">
              <div className="panel-head">
                <div>
                  <h2 id="ini-flow-t">Recorrido de las cotizaciones</h2>
                  <p className="panel-sub">Dónde está la plata cotizada en {mes.toLowerCase()}.</p>
                </div>
              </div>
              <AnilloEstados etapas={r.etapas} />
              <div className="sums">
                <span>Por cerrar <b className="num">{pesosCortos(r.porCerrar)}</b></span>
                <span>Ganado <b className="num">{pesosCortos(r.ganado)}</b></span>
                <span>Perdido <b className="num">{pesosCortos(r.perdido)}</b></span>
              </div>
            </section>
          </div>

          <DocumentosRecientes filas={r.recientes} verListado={verListado} />
        </>
      )}
    </div>
  );
}

type Resumen = Awaited<ReturnType<typeof resumenInicio>>;

/** Monto cotizado del mes y su avance frente al neto del mes anterior. */
function MontoDelMes({ r }: { r: Resumen }) {
  const anterior = r.meses[r.meses.length - 2].neto;
  const avance = anterior ? Math.round((r.neto / anterior) * 100) : null;
  return (
    <>
      <p className="hero-amount num">{formatCLP(r.total)}</p>
      <p className="hero-amount-note">
        cotizados este mes (IVA incl.) en {r.vigentes} {r.vigentes === 1 ? "documento vigente" : "documentos vigentes"}
      </p>
      <div className="goal">
        <div className="goal-row">
          <span>Neto del mes frente al mes anterior</span>
          <span>
            <b className="num">{pesosCortos(r.neto).slice(1)}</b> de {pesosCortos(anterior).slice(1)}{avance !== null && ` · ${avance}%`}
          </span>
        </div>
        <div className="goal-track">
          <div className="goal-fill" style={{ width: `${Math.min(100, avance ?? (r.neto ? 100 : 0))}%` }} />
        </div>
      </div>
    </>
  );
}

function MontoNeto({ meses, verListado }: { meses: Resumen["meses"]; verListado: boolean }) {
  const puntos = meses.map((m) => ({
    corto: nombreMes(m.mes).slice(0, 3).toLowerCase(),
    nombre: nombreMes(m.mes),
    anio: m.anio,
    millones: m.neto / 1e6,
  }));
  const total = puntos.reduce((t, p) => t + p.millones, 0);
  const mejor = puntos.reduce((a, p) => (p.millones > a.millones ? p : a));
  // Último mes cerrado frente al anterior a él.
  const [previo, cerrado, enCurso] = puntos.slice(-3);
  const variacion = previo.millones ? (cerrado.millones / previo.millones - 1) * 100 : null;

  return (
    <section className="panel" aria-labelledby="ini-chart-t">
      <div className="panel-head">
        <div>
          <h2 id="ini-chart-t">Monto neto cotizado</h2>
          <p className="panel-sub">Últimos 6 meses, sin rechazadas.</p>
        </div>
        {verListado && <Link className="link-sm" href="/documentos">Ver documentos →</Link>}
      </div>

      <div className="kline">
        <div><span>Total 6 meses</span><b className="num">{enMillones(total)}</b></div>
        <div><span>Promedio mensual</span><b className="num">{enMillones(total / puntos.length)}</b></div>
        <div><span>Mejor mes</span><b className="num">{enMillones(mejor.millones)}</b><em>{mejor.nombre.toLowerCase()}</em></div>
        <div>
          <span>{cerrado.nombre}</span>
          <b className="num">{enMillones(cerrado.millones)}</b>
          {variacion !== null && (
            <em className={variacion < 0 ? "down" : undefined}>
              {`${variacion < 0 ? "▼" : "▲"} ${Math.abs(variacion).toFixed(1).replace(".", ",")}% vs. ${previo.nombre.toLowerCase()}`}
            </em>
          )}
        </div>
      </div>
      <GraficoNeto meses={puntos} />
      <div className="ch-note">
        <span><i />Meses cerrados</span>
        <span><i className="dash" />{enCurso.nombre}, a la fecha</span>
        <span><i className="avg" />Promedio</span>
      </div>
    </section>
  );
}
