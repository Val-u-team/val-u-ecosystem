import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../auth'
import { IconoLapiz } from '../../components/Iconos'
import {
  ESTADOS_FORMULARIO, MODALIDADES, TIPOS_FORMULARIO, etiquetaDe, urlPublica,
} from '../../lib/reclutamiento'
import type { EstadoFormulario, FormularioReclutamiento } from '../../types'

const CLASE_ESTADO: Record<EstadoFormulario, string> = {
  borrador: 'pendiente', publicado: 'activo', cerrado: 'baja',
}

export default function Reclutamiento() {
  const { api } = useAuth()
  const [lista, setLista] = useState<FormularioReclutamiento[] | null>(null)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')

  const cargar = useCallback(async () => {
    try { setLista(await api.listarFormularios()) }
    catch (err) { setError(err instanceof Error ? err.message : 'No se pudieron cargar los formularios') }
  }, [api])

  useEffect(() => { void cargar() }, [cargar])

  const cambiar = async (f: FormularioReclutamiento, estado: EstadoFormulario) => {
    setError(''); setAviso('')
    try { await api.cambiarEstadoFormulario(f.id, estado); await cargar() }
    catch (err) { setError(err instanceof Error ? err.message : 'No se pudo cambiar el estado') }
  }

  const copiar = async (f: FormularioReclutamiento) => {
    setError(''); setAviso('')
    try {
      await navigator.clipboard.writeText(urlPublica(f.slug))
      setAviso('Enlace copiado. Pégalo donde quieras compartir la vacante.')
    } catch {
      setError(`No se pudo copiar automáticamente. El enlace es: ${urlPublica(f.slug)}`)
    }
  }

  if (!lista) return error ? <p className="error">{error}</p> : <p className="suave">Cargando…</p>

  return (
    <>
      <div className="cabecera-pagina">
        <h1>Reclutamiento</h1>
        <div className="acciones">
          <Link className="boton secundario" to="/reclutamiento/plantillas">Plantillas técnicas</Link>
          <Link className="boton" to="/reclutamiento/nuevo">Nuevo formulario</Link>
        </div>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {aviso && <p className="exito" role="status">{aviso}</p>}

      {lista.length === 0 && (
        <div className="tarjeta"><p className="suave">Aún no hay formularios. Crea el primero para empezar a recibir postulaciones.</p></div>
      )}

      {lista.map((f) => (
        <div className="tarjeta" key={f.id}>
          <div className="cabecera-pagina">
            <div>
              <h2 style={{ marginBottom: 4 }}>{f.titulo}</h2>
              <div className="suave">
                {f.cargo} · {etiquetaDe(TIPOS_FORMULARIO, f.tipo)} · {etiquetaDe(MODALIDADES, f.modalidad)}
              </div>
            </div>
            <span className={`estado ${CLASE_ESTADO[f.estado]}`}>{ESTADOS_FORMULARIO[f.estado]}</span>
          </div>
          <p>
            <strong>{f.totalPostulaciones}</strong> {f.totalPostulaciones === 1 ? 'postulación' : 'postulaciones'}
            {!f.enlaceAgenda && <span className="suave"> · sin enlace de agenda</span>}
          </p>
          <div className="acciones">
            <Link className="boton chico" to={`/reclutamiento/${f.id}/postulaciones`}>Ver postulaciones</Link>
            <Link className="boton-icono" to={`/reclutamiento/${f.id}/editar`}
              aria-label={`Editar el formulario ${f.titulo}`} title="Editar formulario"><IconoLapiz /></Link>
            {f.estado === 'publicado' && (
              <>
                <button className="chico secundario" onClick={() => void copiar(f)}>Copiar enlace</button>
                <a className="boton chico secundario" href={urlPublica(f.slug)} target="_blank" rel="noreferrer">Abrir formulario</a>
                <button className="chico secundario" onClick={() => void cambiar(f, 'cerrado')}>Cerrar</button>
              </>
            )}
            {f.estado !== 'publicado' && (
              <button className="chico acento" onClick={() => void cambiar(f, 'publicado')}>
                {f.estado === 'cerrado' ? 'Reabrir' : 'Publicar'}
              </button>
            )}
          </div>
        </div>
      ))}
    </>
  )
}
