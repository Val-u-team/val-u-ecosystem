import { useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'

// Destino del enlace de invitación y de recuperación de contraseña.
export default function NuevaClave() {
  const { api, usuario, refrescar } = useAuth()
  const navegar = useNavigate()
  const [clave, setClave] = useState('')
  const [repetida, setRepetida] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (clave.length < 10) return setError('Usa al menos 10 caracteres.')
    if (clave !== repetida) return setError('Las contraseñas no coinciden.')
    setEnviando(true)
    try {
      await api.cambiarClave(clave)
      await refrescar()
      navegar('/', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la contraseña')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="acceso">
      <section className="acceso-marca">
        <img src="/logo-blanco.webp" alt="Val-u" />
        <h1>Directorio de empleados</h1>
      </section>
      <section className="acceso-formulario">
        <form className="tarjeta" onSubmit={enviar}>
          <h2>{usuario?.debeCambiarClave ? 'Cambia tu contraseña inicial' : 'Crea tu contraseña'}</h2>
          {usuario?.debeCambiarClave && (
            <p className="nota-amarilla">
              Es tu primer acceso. Por seguridad, reemplaza tu contraseña temporal por una nueva (mínimo 10 caracteres) antes de continuar.
            </p>
          )}
          <div className="campo">
            <label htmlFor="nueva">Nueva contraseña</label>
            <input id="nueva" type="password" autoComplete="new-password" required value={clave}
              onChange={(e) => setClave(e.target.value)} />
            <div className="ayuda">Mínimo 10 caracteres.</div>
          </div>
          <div className="campo">
            <label htmlFor="repetir">Repite la contraseña</label>
            <input id="repetir" type="password" autoComplete="new-password" required value={repetida}
              onChange={(e) => setRepetida(e.target.value)} />
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          <button type="submit" disabled={enviando}>Guardar contraseña</button>
        </form>
      </section>
    </div>
  )
}
