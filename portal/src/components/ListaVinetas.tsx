import { useState } from 'react'

interface Props {
  titulo: string
  minimo: number
  valores: string[]
  sugerencias: string[]
  onCambio(v: string[]): void
}

// Respuestas en viñetas: texto libre, con etiquetas sugeridas para que luego
// se puedan agrupar y contar en el dashboard.
export default function ListaVinetas({ titulo, minimo, valores, sugerencias, onCambio }: Props) {
  const [texto, setTexto] = useState('')

  const agregar = (v: string) => {
    const limpio = v.trim()
    if (!limpio || valores.some((x) => x.toLowerCase() === limpio.toLowerCase())) return
    onCambio([...valores, limpio])
    setTexto('')
  }

  const faltan = Math.max(minimo - valores.length, 0)

  return (
    <div className="campo">
      <label>{titulo}</label>
      <div>
        {valores.map((v) => (
          <span className="chip" key={v}>
            {v}
            <button type="button" aria-label={`Quitar ${v}`} onClick={() => onCambio(valores.filter((x) => x !== v))}>×</button>
          </span>
        ))}
      </div>
      <input
        value={texto}
        placeholder="Escribe y pulsa Enter para agregar"
        onChange={(e) => setTexto(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); agregar(texto) }
        }}
        onBlur={() => agregar(texto)}
      />
      <div style={{ marginTop: 8 }}>
        {sugerencias.filter((s) => !valores.includes(s)).map((s) => (
          <button type="button" key={s} className="chip sugerencia" onClick={() => agregar(s)}>+ {s}</button>
        ))}
      </div>
      <div className={faltan ? 'ayuda error' : 'ayuda exito'}>
        {faltan ? `Faltan ${faltan} para el mínimo de ${minimo}` : `Mínimo de ${minimo} cumplido`}
      </div>
    </div>
  )
}
