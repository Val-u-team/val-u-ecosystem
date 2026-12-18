import { useEffect, useState } from 'react'

export const CLAVE_BIENVENIDA = 'valu_bienvenida_pendiente'

export function marcarBienvenidaPendiente(): void {
  try {
    sessionStorage.setItem(CLAVE_BIENVENIDA, '1')
  } catch {
    // Si sessionStorage no está disponible, se omite la animación sin bloquear el acceso.
  }
}

export function hayBienvenidaPendiente(): boolean {
  try {
    return sessionStorage.getItem(CLAVE_BIENVENIDA) === '1'
  } catch {
    return false
  }
}

function limpiarBienvenidaPendiente(): void {
  try {
    sessionStorage.removeItem(CLAVE_BIENVENIDA)
  } catch {
    // Ignorar errores de almacenamiento privado.
  }
}

const PREFIJO_BIENVENIDA = 'Bienvenido al '
const MARCA_BIENVENIDA = 'Ecosystem Val-u'
const FRASE_BIENVENIDA = `${PREFIJO_BIENVENIDA}${MARCA_BIENVENIDA}`

type Fase = 'hola' | 'escribiendo' | 'lema' | 'transicion' | 'encuesta'

interface Props {
  nombre?: string
  onTerminar: () => void
}

function primerNombreDe(nombre?: string): string {
  return (nombre ?? '').trim().split(/\s+/)[0] ?? ''
}

export default function BienvenidaAnimada({ nombre, onTerminar }: Props) {
  const sinMovimiento = typeof window !== 'undefined'
    && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

  const [fase, setFase] = useState<Fase>(() => (sinMovimiento ? 'encuesta' : 'hola'))
  const [letras, setLetras] = useState(() => (sinMovimiento ? FRASE_BIENVENIDA.length : 0))
  const [saliendo, setSaliendo] = useState(false)

  // Consumimos la bandera una vez iniciada la animación para que un F5 no la repita en bucle.
  useEffect(() => {
    const t = window.setTimeout(limpiarBienvenidaPendiente, 1200)
    return () => window.clearTimeout(t)
  }, [])

  // Orquestación de las escenas estilo primer encendido.
  useEffect(() => {
    if (sinMovimiento) return
    const t1 = window.setTimeout(() => setFase('escribiendo'), 1700)
    const t2 = window.setTimeout(() => setFase('lema'), 3850)
    const t3 = window.setTimeout(() => setFase('transicion'), 6800)
    const t4 = window.setTimeout(() => setFase('encuesta'), 7500)
    return () => {
      window.clearTimeout(t1)
      window.clearTimeout(t2)
      window.clearTimeout(t3)
      window.clearTimeout(t4)
    }
  }, [sinMovimiento])

  // Efecto de escritura suave para "Bienvenido al Ecosystem Val-u".
  useEffect(() => {
    if (sinMovimiento || fase !== 'escribiendo') return
    let indice = 0
    const intervalo = window.setInterval(() => {
      indice += 1
      setLetras(indice)
      if (indice >= FRASE_BIENVENIDA.length) {
        window.clearInterval(intervalo)
      }
    }, 58)
    return () => window.clearInterval(intervalo)
  }, [fase, sinMovimiento])

  const cerrar = () => {
    if (saliendo) return
    limpiarBienvenidaPendiente()
    setSaliendo(true)
    window.setTimeout(onTerminar, sinMovimiento ? 0 : 460)
  }

  const primero = primerNombreDe(nombre)
  const saludo = primero ? `¡Hola, ${primero}!` : '¡Hola!'
  const textoVisible = FRASE_BIENVENIDA.slice(0, letras)
  const partePrefijo = textoVisible.slice(0, PREFIJO_BIENVENIDA.length)
  const parteMarca = textoVisible.slice(PREFIJO_BIENVENIDA.length)
  const escribiendoActivo = fase === 'escribiendo' && letras < FRASE_BIENVENIDA.length

  return (
    <div
      className={`bienvenida-pantalla${saliendo ? ' saliendo' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Bienvenida al Ecosystem Val-u"
    >
      <div className="bienvenida-aura bienvenida-aura-celeste" aria-hidden="true" />
      <div className="bienvenida-aura bienvenida-aura-dorada" aria-hidden="true" />

      <div className="bienvenida-barra">
        <img src="/logo-blanco.webp" alt="Val-u" className="bienvenida-logo" />
        <button type="button" className="bienvenida-saltar" onClick={cerrar}>
          Saltar
        </button>
      </div>

      <div className="bienvenida-centro">
        {fase !== 'encuesta' ? (
          <div className={`bienvenida-escena-intro${fase === 'transicion' ? ' desvanecer' : ''}`}>
            <h1 className={`bienvenida-hola${fase !== 'hola' ? ' arriba' : ''}`}>
              {saludo}
            </h1>

            <p
              className={`bienvenida-escribir${fase === 'hola' ? ' oculta' : ''}`}
              aria-live="polite"
            >
              <span>{partePrefijo}</span>
              <span className="bienvenida-marca">{parteMarca}</span>
              {escribiendoActivo && <span className="bienvenida-cursor" aria-hidden="true" />}
            </p>

            <p className={`bienvenida-lema${fase === 'lema' || fase === 'transicion' ? ' visible' : ''}`}>
              La evolución de nuestro ambiente de trabajo.
            </p>
          </div>
        ) : (
          <div className="bienvenida-escena-encuesta">
            <span className="bienvenida-etiqueta">PRIMER ACCESO</span>
            <h2 className="bienvenida-invitacion">
              Rellena la siguiente encuesta para tener todos tus datos al día.
            </h2>
            <p className="bienvenida-detalle">
              Solo te tomará un par de minutos confirmar tus datos bancarios y contarnos tus preferencias.
            </p>
            <button
              type="button"
              className="bienvenida-comenzar"
              autoFocus
              onClick={cerrar}
            >
              Comenzar
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
