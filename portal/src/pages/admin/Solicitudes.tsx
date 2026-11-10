import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../../auth'
import { etiquetaCampo } from '../../lib/campos'
import type { Solicitud } from '../../types'

export default function Solicitudes() {
  const { api } = useAuth()
  const [lista, setLista] = useState<Solicitud[] | null>(null)
  const [rechazando, setRechazando] = useState<string | null>(null)
  const [motivo, setMotivo] = useState('')
  const [error, setError] = useState('')
  const [ocupada, setOcupada] = useState<string | null>(null)

  const cargar = useCallback(async () => {
    try { setLista(await api.solicitudesPendientes()) }
    catch (err) { setError(err instanceof Error ? err.message : 'No se pudieron cargar') }
  }, [api])

  useEffect(() => { void cargar() }, [cargar])

  const resolver = async (id: string, aprobar: boolean) => {
    setError(''); setOcupada(id)
    try {
      await api.resolverSolicitud(id, aprobar, motivo.trim())
      setRechazando(null); setMotivo('')
      await cargar()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo resolver la solicitud')
    } finally {
      setOcupada(null)
    }
  }

  if (!lista) return error ? <p className="error">{error}</p> : <p className="suave">Cargando…</p>

  return (
    <>
      <h1>Solicitudes de cambio</h1>
      {error && <p className="error" role="alert">{error}</p>}
      {lista.length === 0 && <div className="tarjeta"><p className="suave">No hay solicitudes pendientes.</p></div>}
      {lista.map((s) => (
        <div className="tarjeta" key={s.id}>
          <div className="cabecera-pagina">
            <div>
              <strong>{s.empleadoNombre}</strong>
              <div className="ayuda">{new Date(s.creadaEn).toLocaleDateString('es')}</div>
            </div>
            <span className="estado pendiente">Pendiente</span>
          </div>
          <div className="rejilla-2">
            <div className="dato"><div className="etiqueta">Dato</div><div className="valor">{etiquetaCampo(s.campo)}</div></div>
            <div className="dato"><div className="etiqueta">Valor actual</div><div className={s.valorAnterior ? 'valor' : 'valor vacio'}>{s.valorAnterior || 'Sin dato'}</div></div>
            <div className="dato"><div className="etiqueta">Valor solicitado</div><div className="valor"><strong>{s.valorNuevo}</strong></div></div>
          </div>
          {rechazando === s.id ? (
            <div className="campo">
              <label htmlFor={`m-${s.id}`}>Motivo del rechazo</label>
              <input id={`m-${s.id}`} autoFocus value={motivo} onChange={(e) => setMotivo(e.target.value)} />
              <div className="acciones" style={{ marginTop: 10 }}>
                <button className="peligro" disabled={!motivo.trim() || ocupada === s.id} onClick={() => void resolver(s.id, false)}>Confirmar rechazo</button>
                <button className="secundario" onClick={() => { setRechazando(null); setMotivo('') }}>Cancelar</button>
              </div>
            </div>
          ) : (
            <div className="acciones">
              <button disabled={ocupada === s.id} onClick={() => void resolver(s.id, true)}>Aprobar</button>
              <button className="secundario" onClick={() => setRechazando(s.id)}>Rechazar</button>
            </div>
          )}
        </div>
      ))}
    </>
  )
}
