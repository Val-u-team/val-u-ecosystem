import { useState } from 'react'
import { etiquetasDe } from '../lib/reclutamiento'

interface Props {
  id: string
  valor: string
  deshabilitado?: boolean
  onCambio(v: string): void
}

// Etiquetas separadas por comas: al escribir una coma (o Enter) la palabra pasa a ser una etiqueta.
export default function EtiquetasInput({ id, valor, deshabilitado, onCambio }: Props) {
  const [texto, setTexto] = useState('')
  const etiquetas = etiquetasDe(valor)

  const agregar = (entrada: string) => {
    const nuevas = etiquetasDe(entrada)
    if (nuevas.length === 0) { setTexto(''); return }
    const todas = [...etiquetas]
    for (const n of nuevas) {
      if (!todas.some((t) => t.toLowerCase() === n.toLowerCase())) todas.push(n)
    }
    onCambio(todas.join(', '))
    setTexto('')
  }

  return (
    <div>
      <div>
        {etiquetas.map((t) => (
          <span className="chip" key={t}>
            {t}
            <button type="button" aria-label={`Quitar ${t}`} disabled={deshabilitado}
              onClick={() => onCambio(etiquetas.filter((x) => x !== t).join(', '))}>×</button>
          </span>
        ))}
      </div>
      <input
        id={id}
        value={texto}
        disabled={deshabilitado}
        placeholder="Escribe y pulsa coma o Enter"
        onChange={(e) => (e.target.value.includes(',') ? agregar(e.target.value) : setTexto(e.target.value))}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); agregar(texto) } }}
        onBlur={() => agregar(texto)}
      />
    </div>
  )
}
