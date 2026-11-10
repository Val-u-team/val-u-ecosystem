import { useEffect, useState } from 'react'
import { useAuth } from '../auth'
import FormularioPreferencias from '../components/FormularioPreferencias'
import { preferenciasCompletas } from '../lib/campos'
import type { Preferencias } from '../types'

export default function MisPreferencias() {
  const { api } = useAuth()
  const [prefs, setPrefs] = useState<Preferencias | null>(null)
  const [mensaje, setMensaje] = useState('')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    api.miFicha().then((f) => setPrefs(f.preferencias)).catch((e: Error) => setError(e.message))
  }, [api])

  if (!prefs) return error ? <p className="error">{error}</p> : <p className="suave">Cargando…</p>

  const completas = preferenciasCompletas(prefs)

  const guardar = async () => {
    setGuardando(true); setError(''); setMensaje('')
    try {
      await api.guardarPreferencias({ ...prefs, completada: true })
      setPrefs({ ...prefs, completada: true })
      setMensaje('Preferencias guardadas.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron guardar')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <>
      <h1>Mis preferencias</h1>
      <p className="suave">
        Estas respuestas ayudan al equipo a conocerse. Puedes cambiarlas cuando quieras
        {prefs.completada && '; el administrador recibirá un aviso cuando lo hagas'}.
      </p>
      {!prefs.completada && (
        <p className="error">Tu cuestionario aún no está completo. Respóndelo para terminar tu registro.</p>
      )}
      <div className="tarjeta">
        <FormularioPreferencias valor={prefs} onCambio={setPrefs} />
        {error && <p className="error" role="alert">{error}</p>}
        {mensaje && <p className="exito" role="status">{mensaje}</p>}
        <button disabled={!completas || guardando} onClick={() => void guardar()}>Guardar cambios</button>
      </div>
    </>
  )
}
