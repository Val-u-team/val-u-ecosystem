import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../auth'
import { formatoFecha } from '../lib/utiles'
import { contarHabiles, hoyISO, sumarDias } from '../lib/vacaciones'
import type { MiembroEquipo, SolicitudVacaciones } from '../types'

export default function Equipo() {
  const { api, usuario } = useAuth()
  const [solicitudes, setSolicitudes] = useState<SolicitudVacaciones[] | null>(null)
  const [equipo, setEquipo] = useState<MiembroEquipo[]>([])
  const [rechazando, setRechazando] = useState<string | null>(null)
  const [motivo, setMotivo] = useState('')
  const [contraofertando, setContraofertando] = useState<string | null>(null)
  const [contraInicio, setContraInicio] = useState('')
  const [contraFin, setContraFin] = useState('')
  const [ocupada, setOcupada] = useState<string | null>(null)
  const [error, setError] = useState('')

  const esAdmin = usuario?.rol === 'admin'
  const hoy = hoyISO()

  const cargar = useCallback(async () => {
    try {
      const [s, e] = await Promise.all([api.vacacionesDelEquipo(), api.miEquipo()])
      setSolicitudes(s); setEquipo(e)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar el equipo')
    }
  }, [api])

  useEffect(() => { void cargar() }, [cargar])

  if (!solicitudes) return error ? <p className="error">{error}</p> : <p className="suave">Cargando…</p>

  // Nadie resuelve su propia solicitud: la revisa otro administrador o su supervisor.
  const pendientes = solicitudes.filter((s) => s.estado === 'pendiente' && s.empleadoId !== usuario?.id)
  const proximas = solicitudes.filter((s) => s.estado === 'aprobada' && s.fechaFin >= hoy)
  const historial = solicitudes
    .filter((s) => !pendientes.includes(s) && !proximas.includes(s))
    .sort((a, b) => b.fechaInicio.localeCompare(a.fechaInicio))
    .slice(0, 15)

  const resolver = async (id: string, aprobar: boolean) => {
    setError(''); setOcupada(id)
    try {
      await api.resolverVacaciones(id, aprobar, motivo.trim())
      setRechazando(null); setMotivo('')
      await cargar()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo resolver la solicitud')
    } finally {
      setOcupada(null)
    }
  }

  const proponerFechas = async (s: SolicitudVacaciones) => {
    if (!contraInicio || !contraFin || contraFin < contraInicio) return setError('Indica un rango de fechas válido.')
    const dias = contarHabiles(contraInicio, contraFin)
    if (dias < 1 || dias > 20) return setError('La contraoferta debe incluir entre 1 y 20 días hábiles.')
    setError(''); setOcupada(s.id)
    try {
      await api.resolverVacaciones(s.id, false, '', { inicio: contraInicio, fin: contraFin, dias })
      setContraofertando(null); setContraInicio(''); setContraFin('')
      await cargar()
    } catch (err) { setError(err instanceof Error ? err.message : 'No se pudo enviar la contraoferta') }
    finally { setOcupada(null) }
  }

  return (
    <>
      <h1>{esAdmin ? 'Equipo y vacaciones' : 'Mi equipo'}</h1>
      {error && <p className="error" role="alert">{error}</p>}

      {equipo.length > 0 && (
        <div className="tarjeta">
          <h2>{esAdmin ? 'Personas que supervisas' : 'Personas a tu cargo'} ({equipo.length})</h2>
          <div className="tabla-envoltura">
            <table>
              <thead><tr><th>Persona</th><th>Cargo</th><th>Teléfono</th><th>Correo</th></tr></thead>
              <tbody>
                {equipo.map((m) => (
                  <tr key={m.id}>
                    <td><strong>{m.nombre}</strong></td>
                    <td>{m.cargo}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {m.telefono ? <a href={`tel:${m.telefono.replace(/\s+/g, '')}`}>{m.telefono}</a> : <span className="suave">Sin dato</span>}
                    </td>
                    <td>{m.correo ? <a href={`mailto:${m.correo}`}>{m.correo}</a> : <span className="suave">Sin dato</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <h2>Pendientes de aprobación ({pendientes.length})</h2>
      {pendientes.length === 0 && <div className="tarjeta"><p className="suave">No hay solicitudes pendientes.</p></div>}
      {pendientes.map((s) => (
        <div className="tarjeta" key={s.id}>
          <div className="cabecera-pagina">
            <div>
              <strong>{s.empleadoNombre}</strong>
              <div className="ayuda">Solicitada el {new Date(s.creadaEn).toLocaleDateString('es')}</div>
            </div>
          <span className="estado pendiente">Pendiente</span>
          </div>
          <div className="rejilla-datos">
            <div className="dato"><div className="etiqueta">Fechas</div><div className="valor">{formatoFecha(s.fechaInicio)} al {formatoFecha(s.fechaFin)}</div></div>
            <div className="dato"><div className="etiqueta">Días hábiles</div><div className="valor">{s.dias}</div></div>
          </div>
          {s.pocaAnticipacion && <p className="nota-amarilla">Avisó con menos de 10 días hábiles de anticipación.</p>}
          {s.nota && <p className="suave">Nota: {s.nota}</p>}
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
              <button className="secundario" onClick={() => { setContraofertando(s.id); setContraInicio(s.fechaInicio); setContraFin(s.fechaFin) }}>Enviar contraoferta</button>
              <button className="secundario" onClick={() => setRechazando(s.id)}>Rechazar</button>
            </div>
          )}
          {contraofertando === s.id && (
            <div className="rejilla-2" style={{ marginTop: 12 }}>
              <div className="campo"><label htmlFor={`ci-${s.id}`}>Nueva fecha de inicio</label><input id={`ci-${s.id}`} type="date" min={sumarDias(hoy, 1)} value={contraInicio} onChange={(e) => setContraInicio(e.target.value)} /></div>
              <div className="campo"><label htmlFor={`cf-${s.id}`}>Nueva fecha de fin</label><input id={`cf-${s.id}`} type="date" min={contraInicio || sumarDias(hoy, 1)} value={contraFin} onChange={(e) => setContraFin(e.target.value)} /></div>
              <p className="ayuda">La propuesta incluye {contraInicio && contraFin && contraFin >= contraInicio ? contarHabiles(contraInicio, contraFin) : 0} días hábiles.</p>
              <div className="acciones"><button disabled={ocupada === s.id} onClick={() => void proponerFechas(s)}>Enviar propuesta</button><button className="secundario" onClick={() => setContraofertando(null)}>Cancelar</button></div>
            </div>
          )}
        </div>
      ))}

      <h2>Próximas ausencias aprobadas</h2>
      <div className="tarjeta">
        {proximas.length === 0 ? <p className="suave">No hay ausencias aprobadas próximas.</p> : (
          <div className="tabla-envoltura">
            <table>
              <thead><tr><th>Persona</th><th>Fechas</th><th>Días</th></tr></thead>
              <tbody>
                {proximas.map((s) => (
                  <tr key={s.id}>
                    <td>{s.empleadoNombre}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{formatoFecha(s.fechaInicio)} al {formatoFecha(s.fechaFin)}</td>
                    <td>{s.dias}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <h2>Historial reciente</h2>
      <div className="tarjeta">
        {historial.length === 0 ? <p className="suave">Sin movimientos todavía.</p> : (
          <div className="tabla-envoltura">
            <table>
              <thead><tr><th>Persona</th><th>Fechas</th><th>Días</th><th>Estado</th></tr></thead>
              <tbody>
                {historial.map((s) => (
                  <tr key={s.id}>
                    <td>{s.empleadoNombre}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{formatoFecha(s.fechaInicio)} al {formatoFecha(s.fechaFin)}</td>
                    <td>{s.dias}</td>
                    <td>
                      <span className={`estado ${s.estado === 'contraoferta_pendiente' ? 'pendiente' : s.estado}`}>
                        {s.estado === 'contraoferta_pendiente' ? 'Contraoferta pendiente' : s.estado === 'aprobada' ? 'Aprobada' : s.estado === 'rechazada' ? 'Rechazada' : s.estado === 'cancelada' ? 'Cancelada' : 'Pendiente'}
                      </span>
                      {s.motivoRechazo && <div className="ayuda">Motivo: {s.motivoRechazo}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  )
}
