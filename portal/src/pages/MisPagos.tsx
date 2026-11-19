import { useEffect, useState } from 'react'
import { useAuth } from '../auth'
import { etiquetaPeriodo, formatoMonto } from '../lib/pagos'
import { formatoFecha } from '../lib/utiles'
import type { DocumentoPago, Pago } from '../types'

function Documento({ titulo, doc }: { titulo: string; doc: DocumentoPago | null }) {
  if (!doc) return <span className="suave">{titulo}: aún no disponible</span>
  if (!doc.descarga) return <span className="suave">{titulo}: no se pudo generar el enlace</span>
  return <a className="boton chico secundario" href={doc.descarga} download={doc.nombre}>Descargar {titulo.toLowerCase()}</a>
}

export default function MisPagos() {
  const { api } = useAuth()
  const [pagos, setPagos] = useState<Pago[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api.misPagos().then(setPagos).catch((e: Error) => setError(e.message))
  }, [api])

  if (!pagos) return error ? <p className="error">{error}</p> : <p className="suave">Cargando…</p>

  return (
    <>
      <h1>Mis pagos</h1>
      <p className="suave">Aquí ves tus pagos ya registrados y puedes descargar tu factura y tu comprobante de retención.</p>
      {pagos.length === 0 && <div className="tarjeta"><p className="suave">Aún no hay pagos registrados.</p></div>}
      {pagos.map((p) => (
        <div className="tarjeta" key={p.id}>
          <div className="cabecera-pagina">
            <h2 style={{ margin: 0 }}>{etiquetaPeriodo(p.periodo)}</h2>
            <span className="estado activo">Pagado{p.fechaPago ? ` el ${formatoFecha(p.fechaPago)}` : ''}</span>
          </div>
          <div className="rejilla-datos">
            <div className="dato"><div className="etiqueta">Monto base</div><div className="valor">{formatoMonto(p.montoBase, p.moneda)}</div></div>
            <div className="dato">
              <div className="etiqueta">Bono</div>
              <div className="valor">{p.bono > 0 ? `${formatoMonto(p.bono, p.moneda)} · ${p.conceptoBono}` : 'Sin bono'}</div>
            </div>
            <div className="dato"><div className="etiqueta">Total</div><div className="valor"><strong>{formatoMonto(p.total, p.moneda)}</strong></div></div>
          </div>
          <div className="acciones">
            <Documento titulo="Factura" doc={p.factura} />
            <Documento titulo="Comprobante de retención" doc={p.retencion} />
          </div>
        </div>
      ))}
    </>
  )
}
