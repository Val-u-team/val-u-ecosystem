import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import FormularioPreferencias from '../components/FormularioPreferencias'
import { preferenciasCompletas } from '../lib/campos'
import type { Preferencias } from '../types'

export default function MisPreferencias({ inicial = false }: { inicial?: boolean }) {
  const { api, usuario, refrescar, salir } = useAuth()
  const navegar = useNavigate()
  const [prefs, setPrefs] = useState<Preferencias | null>(null)
  const [mensaje, setMensaje] = useState('')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    api.miFicha().then((f) => setPrefs(f.preferencias)).catch((e: Error) => setError(e.message))
  }, [api])

  if (!prefs) return error ? <p className={inicial ? 'pagina error' : 'error'}>{error}</p> : <p className={inicial ? 'pagina suave' : 'suave'}>Cargando…</p>

  const completas = preferenciasCompletas(prefs)

  const guardar = async () => {
    setGuardando(true); setError(''); setMensaje('')
    try {
      await api.guardarPreferencias({ ...prefs, completada: true })
      setPrefs({ ...prefs, completada: true })
      await refrescar()
      if (inicial) {
        navegar('/', { replace: true })
        return
      }
      setMensaje('Preferencias guardadas.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron guardar')
    } finally {
      setGuardando(false)
    }
  }

  const contenido = (
    <>
      <div className="cabecera-pagina">
        <h1>{inicial ? `¡Bienvenido/a, ${usuario?.nombres ?? ''}!` : 'Mis preferencias'}</h1>
        {inicial && (
          <button type="button" className="secundario chico" onClick={() => void salir()}>Cerrar sesión</button>
        )}
      </div>
      <p className="suave">
        {inicial
          ? 'Antes de entrar al portal, responde brevemente esta encuesta de preferencias laborales y personales para conocernos mejor como equipo.'
          : <>Estas respuestas ayudan al equipo a conocerse. Puedes cambiarlas cuando quieras{prefs.completada && '; el administrador recibirá un aviso cuando lo hagas'}.</>}
      </p>
      {!prefs.completada && !inicial && (
        <p className="error">Tu cuestionario aún no está completo. Respóndelo para terminar tu registro.</p>
      )}
      <div className="tarjeta">
        <FormularioPreferencias valor={prefs} onCambio={setPrefs} />
        {error && <p className="error" role="alert">{error}</p>}
        {mensaje && <p className="exito" role="status">{mensaje}</p>}
        <button disabled={!completas || guardando} onClick={() => void guardar()}>
          {guardando ? 'Guardando…' : inicial ? 'Guardar y entrar al portal' : 'Guardar cambios'}
        </button>
      </div>
    </>
  )

  return inicial ? <main className="pagina">{contenido}</main> : contenido
}
