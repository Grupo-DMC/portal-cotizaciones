import { Icono } from "@/components/ui/icons";
import { textosDocumento, type DocumentoImprimible, type FilaFicha } from "@/lib/documento-imprimible";
import { EMPRESA, GARANTIA, TEXTOS_DOCUMENTO } from "@/lib/empresa";

/**
 * La hoja del documento (`article.pd`), con el marcado de `docHTML` de la demo. La usan la vista del
 * listado y la vista previa del editor; el PDF la toma como referencia.
 *
 * ÁMBITO: sus estilos (`.pd*` en prototipo.css, ya cargada globalmente) están acotados a
 * `#p-docs` / `#p-new`. Debe ir dentro de una de esas páginas; en una ventana, dentro de
 * `<DlgCuerpo clase="vbody">` (fondo gris alrededor de la hoja).
 *
 * Sin estado ni efectos: sirve desde un componente de servidor o de cliente.
 */
export function DocumentoHoja({ documento }: { documento: DocumentoImprimible }) {
  const t = textosDocumento(documento);
  return (
    <article className="pd">
      <header className="pd-head">
        <div className="pd-co">
          {/* eslint-disable-next-line @next/next/no-img-element -- la plantilla de la demo es un <img> de alto fijo y ancho automático */}
          <img className="pd-logo" src={EMPRESA.logo} alt="Grupo DMC" />
          <div>
            <b>{EMPRESA.nombre}</b>
            <span>R.U.T. {EMPRESA.rut}</span>
            <span>{EMPRESA.direccion}</span>
            <span>{TEXTOS_DOCUMENTO.contacto}</span>
          </div>
        </div>
        <div className="pd-id">
          <span>{t.titulo}</span>
          <b className="num">{t.folio}</b>
          <small>{t.fecha}</small>
        </div>
      </header>
      <section className="pd-info">
        <Ficha titulo="Cliente" filas={t.cliente} />
        <Ficha titulo="Detalle" filas={t.detalle} />
      </section>
      <table className="pd-items">
        <thead>
          <tr>
            <th>#</th>
            <th className="im"><span className="sr">Imagen</span></th>
            <th>Código</th>
            <th>Descripción</th>
            <th className="r">Cant.</th>
            <th className="r">Precio neto</th>
            <th className="r">Desc.</th>
            <th className="r">Total neto</th>
          </tr>
        </thead>
        <tbody>
          {t.lineas.map((l) => (
            <tr key={l.numero}>
              <td className="n">{l.numero}</td>
              <td className="im">
                <span className="th">
                  {l.imagen ? (
                    // eslint-disable-next-line @next/next/no-img-element -- data URL guardada en el producto
                    <img src={l.imagen} alt="" />
                  ) : (
                    <Icono nombre="producto" sinClase />
                  )}
                </span>
              </td>
              <td className="cod">{l.codigo}</td>
              <td className="de">{l.descripcion}</td>
              <td className="r num q" data-l="Cant.">{l.cantidad}</td>
              <td className="r num pr" data-l="Precio neto">{l.precio}</td>
              <td className="r num ds" data-l="Desc.">{l.descuento}</td>
              <td className="r num tt" data-l="Total neto">{l.total}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <section className="pd-bottom">
        <div className="pd-obs">
          <h3>Observaciones</h3>
          <div className="box">{t.observaciones || <span className="mut">{TEXTOS_DOCUMENTO.sinObservaciones}</span>}</div>
        </div>
        <div className="pd-sum">
          {t.totales.map((f) => (
            <div key={f.etiqueta} className={f.rebaja ? "dsc" : undefined}>
              <span>{f.etiqueta}</span>
              <b className="num">{f.valor}</b>
            </div>
          ))}
          <div className="t">
            <span>Total</span>
            <b className="num">{t.total}</b>
          </div>
        </div>
      </section>
      <section className="pd-terms">
        <h3>{TEXTOS_DOCUMENTO.tituloGarantia}</h3>
        {GARANTIA.map((p) => <p key={p}>{p}</p>)}
      </section>
      <footer className="pd-foot">
        <span>{TEXTOS_DOCUMENTO.pieMoneda}</span>
        <span>{TEXTOS_DOCUMENTO.pieEmpresa}</span>
      </footer>
    </article>
  );
}

function Ficha({ titulo, filas }: { titulo: string; filas: FilaFicha[] }) {
  return (
    <div className="pd-card">
      <h3>{titulo}</h3>
      <dl>
        {filas.map((f) => (
          <div key={f.etiqueta}>
            <dt>{f.etiqueta}</dt>
            <dd>
              {f.fuerte ? <b>{f.valor}</b> : f.valor}
              {f.resto}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
