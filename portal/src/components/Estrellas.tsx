import type { EvaluacionEntrevista, FaseEntrevista } from '../types'
import { ETIQUETA_FASE_CORTA, formatoEstrellas } from '../lib/reclutamiento'

interface SelectorProps {
  valor: number
  onChange: (n: number) => void
  etiqueta: string
}

export function SelectorEstrellas({ valor, onChange, etiqueta }: SelectorProps) {
  return (
    <div className="estrellas-selector" role="group" aria-label={`Calificación para ${etiqueta}`}>
      {[1, 2, 3, 4, 5].map((n) => {
        const activa = n <= valor
        return (
          <button
            key={n}
            type="button"
            className={`estrella-boton${activa ? ' activa' : ''}`}
            aria-label={`${n} ${n === 1 ? 'estrella' : 'estrellas'}`}
            aria-pressed={valor === n}
            onClick={() => onChange(n)}
          >
            ★
          </button>
        )
      })}
      <span className="estrellas-valor">{valor > 0 ? `${valor}/5` : 'Sin calificar'}</span>
    </div>
  )
}

interface InsigniaProps {
  promedio: number | null | undefined
  evaluaciones?: Partial<Record<FaseEntrevista, EvaluacionEntrevista>>
  compacta?: boolean
}

export function InsigniaEstrellas({ promedio, evaluaciones, compacta = false }: InsigniaProps) {
  if (typeof promedio !== 'number') {
    return <span className="suave pequeno">Sin evaluar</span>
  }
  const fases: FaseEntrevista[] = ['th', 'tecnica', 'ceo']
  const detalle = evaluaciones
    ? fases.filter((f) => evaluaciones[f]).map((f) => `${ETIQUETA_FASE_CORTA[f]} ${formatoEstrellas(evaluaciones[f]!.promedio)}`)
    : []

  return (
    <div className={compacta ? 'estrellas-resumen compacta' : 'estrellas-resumen'}>
      <span className="estrellas-insignia" aria-label={`Promedio ${formatoEstrellas(promedio)} de 5 estrellas`}>
        <span className="estrella-icono" aria-hidden="true">★</span>
        <strong>{formatoEstrellas(promedio)}</strong>
      </span>
      {detalle.length > 0 && <span className="ayuda" style={{ marginTop: 0 }}>{detalle.join(' · ')}</span>}
    </div>
  )
}
