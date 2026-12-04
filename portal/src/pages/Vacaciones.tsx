import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { useAuth } from '../auth'
import { formatoFecha } from '../lib/utiles'
import {
  ANTICIPACION_MINIMA, ANTICIPACION_RECOMENDADA, DIAS_MAXIMOS, hoyISO, periodoDe,
  resumenDelPeriodo, sumarDias, validarSolicitud,
} from '../lib/vacaciones'
import type { SolicitudVacaciones } from '../types'

export default function Vacaciones() {
  const { api, usuario } = useAuth()
  const [lista, setLista] = useState<SolicitudVacaciones[] | null>(null)
  const [inicio, setInicio] = useState('')
  const [fin, setFin] = useState('')
  const [nota, setNota] = useState('')
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [respondiendo, setRespondiendo] = useState<string | null>(null)

  const hoy = hoyISO()
  const ingreso = usuario?.fechaIngreso ?? ''

  const cargar = useCallback(async () => {
    try { setLista(await api.misVacaciones()) }
    catch (err) { setError(err instanceof Error ? err.message : 'No se pudieron cargar tus vacaciones') }
  }, [api])

  useEffect(() => { void cargar() }, [cargar])

  const periodo = useMemo(() => periodoDe(ingreso, hoy), [ingreso, hoy])
  const resumen = periodo && lista ? resumenDelPeriodo(periodo, lista, hoy) : null
  const validacion = useMemo(
    () => validarSolicitud(ingreso, inicio, fin, lista ?? [], hoy),
    [ingreso, inicio, fin, lista, hoy],
  )

  if (!lista) return error ? <p className="error">{error}</p> : <p className="suave">Cargando…</p>

  const puedeEnviar = inicio !== '' && fin !== '' && validacion.errores.length === 0 && validacion.dias > 0

  const elegirInicio = (valor: string) => {
    setInicio(valor)
    if (!fin || fin < valor) setFin(valor)
  }

  const enviar = async (ev: FormEvent) => {
    ev.preventDefault()
    if (!puedeEnviar) return
    setEnviando(true); setError(''); setAviso('')
    try {
      await api.solicitarVacaciones(inicio, fin, validacion.dias, validacion.pocaAnticipacion, nota)
      setInicio(''); setFin(''); setNota('')
      setAviso('Tu solicitud quedó registrada y está pendiente de revisión.')
      await cargar()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo enviar la solicitud')
    } finally {
      setEnviando(false)
    }
  }

  const cancelar = async (id: string) => {
    if (!window.confirm('¿Cancelar esta solicitud de vacaciones?')) return
    setError(''); setAviso('')
    try { await api.cancelarVacaciones(id); await cargar() }
    catch (err) { setError(err instanceof Error ? err.message : 'No se pudo cancelar') }
  }

  const responderContraoferta = async (id: string, aceptar: boolean) => {
    setError(''); setAviso(''); setRespondiendo(id)
    try {
      await api.responderContraofertaVacaciones(id, aceptar)
      setAviso(aceptar ? 'Aceptaste la contraoferta y tus vacaciones quedaron aprobadas.' : 'Rechazaste la contraoferta.')
      await cargar()
    } catch (err) { setError(err instanceof Error ? err.message : 'No se pudo responder') }
    finally { setRespondiendo(null) }
  }

  return (
    <>
      <h1>Vacaciones</h1>

      {resumen && (
        <div className="tarjeta">
          <h2>Tu período actual</h2>
          <p className="suave">
            Del {formatoFecha(resumen.inicio)} al {formatoFecha(resumen.fin)}.
            Los días no tomados no se acumulan: se pierden al terminar el período
            ({resumen.venceEnDias} {resumen.venceEnDias === 1 ? 'día' : 'días'} restantes).
          </p>
          <div className="rejilla-cifras">
            <div><div className="cifra">{resumen.derecho}</div><div className="suave">días que te corresponden</div></div>
            <div><div className="cifra">{resumen.tomados}</div><div className="suave">aprobados</div></div>
            <div><div className="cifra">{resumen.pendientes}</div><div className="suave">pendientes de aprobación</div></div>
            <div><div className="cifra">{resumen.disponibles}</div><div className="suave">disponibles</div></div>
          </div>
          {hoy < resumen.elegibleDesde && (
            <p className="nota-amarilla" style={{ marginTop: 14 }}>
              Podrás tomar vacaciones a partir del {formatoFecha(resumen.elegibleDesde)}, cuando cumplas 6 meses en Val-u.
            </p>
          )}
        </div>
      )}

      <form className="tarjeta" onSubmit={enviar}>
        <h2>Solicitar vacaciones</h2>
        <p className="ayuda">
          {usuario?.supervisorId
            ? 'Tu solicitud la revisa tu supervisor.'
            : 'No tienes supervisor asignado: la revisará un administrador.'}
          {' '}Solo cuentan los días hábiles (lunes a viernes, sin feriados).
        </p>
        <div className="rejilla-2">
          <div className="campo">
            <label htmlFor="vini">Primer día de vacaciones</label>
            <input id="vini" type="date" min={sumarDias(hoy, 1)} value={inicio} onChange={(e) => elegirInicio(e.target.value)} />
          </div>
          <div className="campo">
            <label htmlFor="vfin">Último día de vacaciones</label>
            <input id="vfin" type="date" min={inicio || sumarDias(hoy, 1)} value={fin} onChange={(e) => setFin(e.target.value)} />
          </div>
        </div>
        <div className="campo">
          <label htmlFor="vnota">Nota para tu supervisor (opcional)</label>
          <input id="vnota" value={nota} onChange={(e) => setNota(e.target.value)} />
        </div>

        {inicio && fin && validacion.dias > 0 && (
          <p><strong>{validacion.dias} {validacion.dias === 1 ? 'día hábil' : 'días hábiles'}</strong>
            {validacion.feriados.length > 0 && (
              <span className="suave"> · feriados excluidos: {validacion.feriados.map(formatoFecha).join(', ')}</span>
            )}
          </p>
        )}
        {validacion.errores.map((m) => <p className="error" role="alert" key={m}>{m}</p>)}
        {validacion.errores.length === 0 && validacion.avisos.map((m) => <p className="nota-amarilla" key={m}>{m}</p>)}
        {error && <p className="error" role="alert">{error}</p>}
        {aviso && <p className="exito" role="status">{aviso}</p>}
        <button type="submit" disabled={!puedeEnviar || enviando}>Enviar solicitud</button>
      </form>

      <div className="tarjeta">
        <h2>Mis solicitudes</h2>
        {lista.length === 0 ? <p className="suave">Aún no has solicitado vacaciones.</p> : (
          <div className="tabla-envoltura">
            <table>
              <thead><tr><th>Fechas</th><th>Días</th><th>Estado</th><th></th></tr></thead>
              <tbody>
                {lista.map((s) => (
                  <tr key={s.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{formatoFecha(s.fechaInicio)} al {formatoFecha(s.fechaFin)}
                      {s.estado === 'contraoferta_pendiente' && s.contraFechaInicio && s.contraFechaFin && (
                        <div className="nota-amarilla" style={{ marginTop: 8, whiteSpace: 'normal' }}>
                          Contraoferta: {formatoFecha(s.contraFechaInicio)} al {formatoFecha(s.contraFechaFin)} ({s.contraDias} días hábiles).
                          <div className="acciones"><button type="button" disabled={respondiendo === s.id} onClick={() => void responderContraoferta(s.id, true)}>Aceptar</button>
                            <button type="button" className="secundario" disabled={respondiendo === s.id} onClick={() => void responderContraoferta(s.id, false)}>Rechazar</button></div>
                        </div>
                      )}
                    </td>
                    <td>{s.dias}</td>
                    <td>
                      <span className={`estado ${s.estado === 'contraoferta_pendiente' ? 'pendiente' : s.estado}`}>
                        {s.estado === 'contraoferta_pendiente' ? 'Contraoferta pendiente' : s.estado === 'pendiente' ? 'Pendiente' : s.estado === 'aprobada' ? 'Aprobada' : s.estado === 'rechazada' ? 'Rechazada' : 'Cancelada'}
                      </span>
                      {s.pocaAnticipacion && <div className="ayuda">Poca anticipación</div>}
                      {s.motivoRechazo && <div className="ayuda">Motivo: {s.motivoRechazo}</div>}
                    </td>
                    <td>
                      {s.estado === 'pendiente' && (
                        <button type="button" className="secundario chico" onClick={() => void cancelar(s.id)}>Cancelar</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="tarjeta">
        <h2>Política de vacaciones</h2>
        <ul className="suave">
          <li>12 días hábiles pagos por año, que puedes tomar desde que cumples 6 meses en Val-u.</li>
          <li>Desde el segundo año se suman 2 días por cada año de antigüedad, hasta un máximo de {DIAS_MAXIMOS} días al año.</li>
          <li>Los días no se acumulan: se toman dentro de tu año de trabajo (de un aniversario al siguiente) o se pierden.</li>
          <li>Avisa con {ANTICIPACION_RECOMENDADA} días hábiles de anticipación; el mínimo es {ANTICIPACION_MINIMA}. Con menos, tu supervisor puede negociarlo.</li>
          <li>Feriados que no cuentan como días de vacaciones: jueves y viernes de Semana Santa, 24, 25 y 31 de diciembre y 1 de enero.</li>
        </ul>
      </div>
    </>
  )
}
