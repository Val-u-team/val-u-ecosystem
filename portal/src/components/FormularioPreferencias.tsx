import { PREGUNTAS_LISTA, PREGUNTAS_TEXTO } from '../lib/campos'
import type { Preferencias } from '../types'
import ListaVinetas from './ListaVinetas'

interface Props {
  valor: Preferencias
  onCambio(p: Preferencias): void
}

export default function FormularioPreferencias({ valor, onCambio }: Props) {
  const poner = <K extends keyof Preferencias>(k: K, v: Preferencias[K]) => onCambio({ ...valor, [k]: v })

  return (
    <>
      <div className="campo">
        <label htmlFor="razon">En una frase: ¿por qué trabajas en Val-u?</label>
        <input id="razon" value={valor.razonTrabajar} onChange={(e) => poner('razonTrabajar', e.target.value)} />
      </div>

      {PREGUNTAS_LISTA.map((q) => (
        <ListaVinetas
          key={q.clave}
          titulo={q.texto}
          minimo={q.minimo}
          sugerencias={q.sugerencias}
          valores={valor[q.clave] as string[]}
          onCambio={(v) => poner(q.clave, v as never)}
        />
      ))}

      <div className="rejilla-2">
        {PREGUNTAS_TEXTO.map((q) => (
          <div className="campo" key={q.clave}>
            <label htmlFor={q.clave}>{q.texto}</label>
            <input id={q.clave} value={valor[q.clave] as string} onChange={(e) => poner(q.clave, e.target.value as never)} />
          </div>
        ))}
      </div>

      <div className="campo">
        <label htmlFor="cumple">¿Te gustaría que te feliciten en tu cumpleaños?</label>
        <select
          id="cumple"
          value={valor.felicitarCumpleanos === null ? '' : valor.felicitarCumpleanos ? 'si' : 'no'}
          onChange={(e) => poner('felicitarCumpleanos', e.target.value === '' ? null : e.target.value === 'si')}
        >
          <option value="">Selecciona…</option>
          <option value="si">Sí</option>
          <option value="no">No</option>
        </select>
      </div>
    </>
  )
}
