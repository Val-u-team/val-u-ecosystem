import { useState } from 'react'
import type { FormEvent } from 'react'
import { useAuth } from '../auth'

// Accesos rápidos del modo demostración (cuentas ficticias de demoApi.ts).
const ACCESOS_DEMO = [
  { texto: 'Admin', correo: 'admin.demo@demo.test' },
  { texto: 'Supervisor', correo: 'marco.ejemplo@demo.test' },
  { texto: 'Empleada', correo: 'elena.prueba@demo.test' },
  { texto: 'Nuevo ingreso', correo: 'nuevo.ingreso@demo.test' },
]

export default function Login() {
  const { api, entrar } = useAuth()
  const [modo, setModo] = useState<'entrar' | 'recuperar'>('entrar')
  const [correo, setCorreo] = useState('')
  const [clave, setClave] = useState('')
  const [error, setError] = useState('')
  const [mensaje, setMensaje] = useState('')
  const [enviando, setEnviando] = useState(false)

  const acceder = async (correoDemo: string, claveDemo: string) => {
    setError(''); setMensaje(''); setEnviando(true)
    try {
      await entrar(correoDemo, claveDemo)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar sesión')
      setEnviando(false)
    }
  }

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    setError(''); setMensaje(''); setEnviando(true)
    try {
      if (modo === 'entrar') {
        await entrar(correo, clave)
      } else {
        await api.recuperarClave(correo)
        setMensaje('Si el correo está registrado, recibirás un enlace para crear una nueva contraseña.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo completar la acción')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="acceso">
      <section className="acceso-marca">
        <img src="/logo-blanco.webp" alt="Val-u" />
        <h1>Directorio de empleados</h1>
        <p>Un solo lugar para conocernos mejor.</p>
      </section>
      <section className="acceso-formulario">
        <form className="tarjeta" onSubmit={enviar}>
          <h2>{modo === 'entrar' ? 'Iniciar sesión' : 'Recuperar contraseña'}</h2>
          <div className="campo">
            <label htmlFor="correo">Correo corporativo</label>
            <input id="correo" type="email" required autoComplete="username" value={correo}
              onChange={(e) => setCorreo(e.target.value)} />
          </div>
          {modo === 'entrar' && (
            <div className="campo">
              <label htmlFor="clave">Contraseña</label>
              <input id="clave" type="password" required autoComplete="current-password" value={clave}
                onChange={(e) => setClave(e.target.value)} />
            </div>
          )}
          {error && <p className="error" role="alert">{error}</p>}
          {mensaje && <p className="exito" role="status">{mensaje}</p>}
          <div className="acciones">
            <button type="submit" disabled={enviando}>
              {modo === 'entrar' ? 'Entrar' : 'Enviar enlace'}
            </button>
            <button type="button" className="enlace"
              onClick={() => { setModo(modo === 'entrar' ? 'recuperar' : 'entrar'); setError(''); setMensaje('') }}>
              {modo === 'entrar' ? '¿Olvidaste tu contraseña?' : 'Volver'}
            </button>
          </div>
          {api.modo === 'demo' && (
            <div className="pista-demo">
              <strong>Modo demostración.</strong> Entra con un clic:
              <div className="acciones" style={{ marginTop: 8 }}>
                {ACCESOS_DEMO.map((a) => (
                  <button key={a.correo} type="button" className="chico acento" disabled={enviando}
                    onClick={() => void acceder(a.correo, 'demo')}>
                    {a.texto}
                  </button>
                ))}
              </div>
            </div>
          )}
          <p className="ayuda" style={{ marginTop: 14 }}><a href="/privacidad">Política de privacidad</a></p>
        </form>
      </section>
    </div>
  )
}
