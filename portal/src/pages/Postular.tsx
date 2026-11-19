import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useParams } from 'react-router-dom'
import { useAuth } from '../auth'
import CamposPostulacion from '../components/CamposPostulacion'
import { VERSION_PRIVACIDAD } from '../lib/privacidad'
import { MODALIDADES, etiquetaDe, validarPostulacion } from '../lib/reclutamiento'
import type { FormularioReclutamiento, Respuestas } from '../types'

// Página pública: la ven los candidatos, sin iniciar sesión.
export default function Postular() {
  const { slug = '' } = useParams()
  const { api } = useAuth()
  const [formulario, setFormulario] = useState<FormularioReclutamiento | null | undefined>(undefined)
  const [respuestas, setRespuestas] = useState<Respuestas>({})
  const [archivos, setArchivos] = useState<Record<string, File>>({})
  const [errores, setErrores] = useState<Record<string, string>>({})
  const [consentimiento, setConsentimiento] = useState(false)
  const [trampa, setTrampa] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [enviada, setEnviada] = useState(false)

  useEffect(() => {
    api.formularioPublico(slug).then(setFormulario).catch(() => setFormulario(null))
  }, [api, slug])

  const poner = (id: string, valor: string) => {
    setRespuestas((r) => ({ ...r, [id]: valor }))
    // Las respuestas auxiliares ("pregunta__texto", "pregunta__periodo") limpian el error de su pregunta.
    const base = id.split('__')[0]
    setErrores((e) => { const { [base]: _quitado, ...resto } = e; return resto })
  }

  const ponerArchivo = (id: string, archivo: File | null) => {
    setArchivos((a) => {
      const { [id]: _previo, ...resto } = a
      return archivo ? { ...resto, [id]: archivo } : resto
    })
    setErrores((e) => { const { [id]: _quitado, ...resto } = e; return resto })
  }

  const enviar = async (ev: FormEvent) => {
    ev.preventDefault()
    if (!formulario) return
    setError('')
    // Campo señuelo: solo lo llenan los programas automáticos. Se finge éxito sin guardar nada.
    if (trampa) { setEnviada(true); return }
    const problemas = validarPostulacion(formulario.preguntas, formulario.tipo, respuestas, archivos)
    setErrores(problemas)
    if (Object.keys(problemas).length > 0) {
      setError('Revisa las preguntas marcadas en rojo.')
      return
    }
    if (!consentimiento) { setError('Debes aceptar el uso de tus datos para continuar.'); return }
    setEnviando(true)
    try {
      await api.enviarPostulacion(slug, respuestas, archivos, VERSION_PRIVACIDAD)
      setEnviada(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo enviar tu postulación')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <>
      <header className="barra">
        <div className="barra-interior">
          <img src="/logo-blanco.webp" alt="Val-u" />
        </div>
      </header>
      <main className="pagina" style={{ maxWidth: 760 }}>
        {formulario === undefined && <p className="suave">Cargando…</p>}

        {formulario === null && (
          <div className="tarjeta">
            <h1>Formulario no disponible</h1>
            <p className="suave">Este formulario no existe o ya no está recibiendo postulaciones.</p>
          </div>
        )}

        {formulario && enviada && (
          <div className="tarjeta">
            <h1>¡Gracias por postularte!</h1>
            <p>Recibimos tu información para <strong>{formulario.cargo}</strong>. Nuestro equipo la revisará.</p>
            <p>Si tu perfil nos interesa, te escribiremos al correo que indicaste para coordinar una entrevista.</p>
          </div>
        )}

        {formulario && !enviada && (
          <form className="tarjeta" onSubmit={enviar} noValidate>
            <h1>{formulario.titulo}</h1>
            <p className="suave">
              {formulario.cargo} · {etiquetaDe(MODALIDADES, formulario.modalidad)}
            </p>
            <p className="ayuda">Las preguntas marcadas con * son obligatorias.</p>

            <CamposPostulacion
              preguntas={formulario.preguntas} tipo={formulario.tipo} respuestas={respuestas}
              archivos={archivos} errores={errores} onRespuesta={poner} onArchivo={ponerArchivo}
            />

            <div className="trampa" aria-hidden="true">
              <label htmlFor="sitio_web">No llenar este campo</label>
              <input id="sitio_web" tabIndex={-1} autoComplete="off" value={trampa} onChange={(e) => setTrampa(e.target.value)} />
            </div>

            <label className="opcion" style={{ fontWeight: 400, marginBottom: 14 }}>
              <input type="checkbox" checked={consentimiento} onChange={(e) => setConsentimiento(e.target.checked)} />
              <span>
                Acepto que Val-u use mis datos únicamente para el proceso de selección, según la{' '}
                <a href="/privacidad" target="_blank" rel="noreferrer">política de privacidad</a>.
              </span>
            </label>

            {error && <p className="error" role="alert">{error}</p>}
            <button type="submit" disabled={enviando}>Enviar postulación</button>
          </form>
        )}
      </main>
    </>
  )
}
