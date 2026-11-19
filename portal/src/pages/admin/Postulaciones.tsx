import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../../auth'
import { descargarCsv } from '../../lib/utiles'
import { ESTADOS_POSTULACION, esVisible, etiquetaDe, etiquetasDe, mensajeInvitacion } from '../../lib/reclutamiento'
import type { EstadoPostulacion, FormularioReclutamiento, Postulacion, Pregunta } from '../../types'

const CLASE_ESTADO: Record<EstadoPostulacion, string> = {
  nueva: 'pendiente', en_proceso: 'pendiente', entrevista: 'pendiente', descartada: 'baja', contratada: 'activo',
}

function Respuesta({ p, post }: { p: Pregunta; post: Postulacion }) {
  const valor = post.respuestas[p.id] ?? ''
  if (p.tipo === 'archivo' || p.tipo === 'imagen') {
    const a = post.archivos[p.id]
    if (!a) return <span className="suave">Sin archivo</span>
    const esImagen = /^data:image\//.test(a.ver) || /\.(jpe?g|png|webp)(\?|$)/i.test(a.nombre)
    return (
      <div>
        {esImagen && a.ver && <a href={a.ver} target="_blank" rel="noreferrer"><img src={a.ver} alt={p.etiqueta} style={{ maxWidth: 220, borderRadius: 10, display: 'block', marginBottom: 6 }} /></a>}
        <a className="boton chico secundario" href={a.descarga} download={a.nombre}>Descargar {a.nombre}</a>
      </div>
    )
  }
  if (!valor) return <span className="suave">Sin respuesta</span>
  if (p.tipo === 'etiquetas') return <>{etiquetasDe(valor).map((t) => <span className="chip" key={t}>{t}</span>)}</>
  if (p.tipo === 'si_no') {
    const detalle = post.respuestas[`${p.id}__texto`]
    return <>{valor === 'si' ? 'Sí' : 'No'}{detalle ? ` — ${detalle}` : ''}</>
  }
  return <>{valor}</>
}

export default function Postulaciones() {
  const { id = '' } = useParams()
  const { api } = useAuth()
  const [formulario, setFormulario] = useState<FormularioReclutamiento | null>(null)
  const [lista, setLista] = useState<Postulacion[] | null>(null)
  const [abierta, setAbierta] = useState<string | null>(null)
  const [estado, setEstado] = useState<EstadoPostulacion>('nueva')
  const [notas, setNotas] = useState('')
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')

  const cargar = useCallback(async () => {
    try {
      const [f, p] = await Promise.all([api.obtenerFormulario(id), api.listarPostulaciones(id)])
      setFormulario(f); setLista(p)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar las postulaciones')
    }
  }, [api, id])

  useEffect(() => { void cargar() }, [cargar])

  if (!formulario || !lista) return error ? <p className="error">{error}</p> : <p className="suave">Cargando…</p>

  const seleccionada = lista.find((p) => p.id === abierta) ?? null

  const abrir = (p: Postulacion) => {
    setAbierta(p.id); setEstado(p.estado); setNotas(p.notas); setAviso(''); setError('')
  }

  const guardar = async () => {
    if (!seleccionada) return
    setError(''); setAviso('')
    try {
      await api.actualizarPostulacion(seleccionada.id, estado, notas)
      setAviso('Cambios guardados.')
      await cargar()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron guardar los cambios')
    }
  }

  // Un solo clic: se registra la invitación (y el correo con el enlace de agenda sale a la persona).
  const invitar = async () => {
    if (!seleccionada) return
    setError(''); setAviso('')
    try {
      await api.invitarEntrevista(seleccionada.id)
      setEstado((actual) => (actual === 'nueva' || actual === 'en_proceso' ? 'entrevista' : actual))
      setAviso(`Invitación registrada para ${seleccionada.correo}.${api.modo === 'demo' ? ' En la demostración no se envía correo real.' : ''}`)
      await cargar()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo enviar la invitación')
    }
  }

  const invitacion = seleccionada && formulario.enlaceAgenda
    ? mensajeInvitacion(seleccionada.nombre, formulario.cargo, formulario.enlaceAgenda)
    : null

  const exportar = () => {
    // Los archivos no van en el CSV; las preguntas que no aplican a este tipo de formulario tampoco.
    const preguntas = formulario.preguntas.filter((p) =>
      p.tipo !== 'archivo' && p.tipo !== 'imagen' && (!p.aplicaA || p.aplicaA.includes(formulario.tipo)))
    const filas = [
      ['Fecha', 'Estado', ...preguntas.map((p) => p.etiqueta), 'Notas'],
      ...lista.map((p) => [
        new Date(p.creadaEn).toLocaleDateString('es'), etiquetaDe(ESTADOS_POSTULACION, p.estado),
        ...preguntas.map((q) => {
          const v = p.respuestas[q.id] ?? ''
          const detalle = p.respuestas[`${q.id}__texto`]
          return q.tipo === 'si_no' && v ? `${v === 'si' ? 'Sí' : 'No'}${detalle ? ` — ${detalle}` : ''}` : v
        }),
        p.notas,
      ]),
    ]
    descargarCsv(`postulaciones-${formulario.slug}.csv`, filas)
  }

  return (
    <>
      <p><Link to="/reclutamiento">← Volver a reclutamiento</Link></p>
      <div className="cabecera-pagina">
        <div>
          <h1 style={{ marginBottom: 4 }}>Postulaciones</h1>
          <div className="suave">{formulario.titulo} · {formulario.cargo}</div>
        </div>
        {lista.length > 0 && <button className="secundario" onClick={exportar}>Exportar a Excel (CSV)</button>}
      </div>
      {error && <p className="error" role="alert">{error}</p>}

      <div className="tarjeta tabla-envoltura">
        {lista.length === 0 ? <p className="suave">Aún no hay postulaciones.</p> : (
          <table>
            <thead><tr><th>Nombre</th><th>Correo</th><th>Fecha</th><th>Estado</th></tr></thead>
            <tbody>
              {lista.map((p) => (
                <tr key={p.id} className="clicable" tabIndex={0} onClick={() => abrir(p)}
                  onKeyDown={(e) => { if (e.key === 'Enter') abrir(p) }}>
                  <td><strong>{p.nombre || '(sin nombre)'}</strong></td>
                  <td>{p.correo}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{new Date(p.creadaEn).toLocaleDateString('es')}</td>
                  <td><span className={`estado ${CLASE_ESTADO[p.estado]}`}>{etiquetaDe(ESTADOS_POSTULACION, p.estado)}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {seleccionada && (
        <div className="tarjeta">
          <h2>{seleccionada.nombre}</h2>
          {seleccionada.aceptoPrivacidadEn && (
            <p className="ayuda">
              Aceptó la política de privacidad (versión {seleccionada.versionPrivacidad}) el{' '}
              {new Date(seleccionada.aceptoPrivacidadEn).toLocaleDateString('es')}.
            </p>
          )}
          {formulario.preguntas.filter((p) => esVisible(p, formulario.tipo, seleccionada.respuestas)).map((p) => (
            <div className="dato" key={p.id}>
              <div className="etiqueta">{p.etiqueta}</div>
              <div className="valor"><Respuesta p={p} post={seleccionada} /></div>
            </div>
          ))}
          <div className="entrevista">
            <h3>Entrevista</h3>
            {!invitacion ? (
              <p className="nota-amarilla">
                Este formulario no tiene enlace de agenda. Agrégalo en{' '}
                <Link to={`/reclutamiento/${formulario.id}/editar`}>Editar formulario</Link> para poder invitar a las personas.
              </p>
            ) : (
              <>
                <p className="suave">Si te interesa su perfil, envíale tu enlace de agenda para que elija el día y la hora.</p>
                {seleccionada.invitadaEn && (
                  <p className="exito">Invitación registrada el {new Date(seleccionada.invitadaEn).toLocaleDateString('es')}.</p>
                )}
                <div className="acciones">
                  <button type="button" className="acento" onClick={() => void invitar()}>
                    {seleccionada.invitadaEn ? 'Reenviar invitación' : 'Enviar invitación a entrevista'}
                  </button>
                  <a className="boton secundario"
                    href={`mailto:${seleccionada.correo}?subject=${encodeURIComponent(invitacion.asunto)}&body=${encodeURIComponent(invitacion.cuerpo)}`}>
                    Escribirle desde mi correo
                  </a>
                </div>
              </>
            )}
          </div>

          <div className="rejilla-2" style={{ marginTop: 16 }}>
            <div className="campo">
              <label htmlFor="estado-post">Estado</label>
              <select id="estado-post" value={estado} onChange={(e) => setEstado(e.target.value as EstadoPostulacion)}>
                {ESTADOS_POSTULACION.map((s) => <option key={s.valor} value={s.valor}>{s.etiqueta}</option>)}
              </select>
            </div>
          </div>
          <div className="campo">
            <label htmlFor="notas-post">Notas internas</label>
            <textarea id="notas-post" value={notas} onChange={(e) => setNotas(e.target.value)} />
          </div>
          {aviso && <p className="exito" role="status">{aviso}</p>}
          <button onClick={() => void guardar()}>Guardar</button>
        </div>
      )}
    </>
  )
}
