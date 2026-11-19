import { esVisible, TIPOS_ARCHIVO } from '../lib/reclutamiento'
import type { Pregunta, Respuestas, TipoFormulario } from '../types'
import EtiquetasInput from './EtiquetasInput'

interface Props {
  preguntas: Pregunta[]
  tipo: TipoFormulario
  respuestas: Respuestas
  archivos: Record<string, File>
  errores: Record<string, string>
  onRespuesta(id: string, valor: string): void
  onArchivo(id: string, archivo: File | null): void
}

// Dibuja las preguntas de un formulario de reclutamiento (lo usan la página pública y la vista previa).
export default function CamposPostulacion({
  preguntas, tipo, respuestas, archivos, errores, onRespuesta, onArchivo,
}: Props) {
  return (
    <>
      {preguntas.filter((p) => esVisible(p, tipo, respuestas)).map((p) => {
        const campoId = `q-${p.id}`
        const valor = respuestas[p.id] ?? ''
        const etiqueta = (
          <>{p.etiqueta}{p.obligatoria && <span aria-hidden="true"> *</span>}</>
        )
        let control
        switch (p.tipo) {
          case 'texto':
            control = <input id={campoId} value={valor} maxLength={300} onChange={(e) => onRespuesta(p.id, e.target.value)} />
            break
          case 'texto_largo':
            control = <textarea id={campoId} value={valor} maxLength={2000} onChange={(e) => onRespuesta(p.id, e.target.value)} />
            break
          case 'correo':
            control = <input id={campoId} type="email" autoComplete="email" value={valor} onChange={(e) => onRespuesta(p.id, e.target.value)} />
            break
          case 'telefono':
            control = <input id={campoId} type="tel" autoComplete="tel" value={valor} onChange={(e) => onRespuesta(p.id, e.target.value)} />
            break
          case 'numero':
            control = <input id={campoId} type="number" min="0" step="any" inputMode="decimal" value={valor} onChange={(e) => onRespuesta(p.id, e.target.value)} />
            break
          case 'salario':
            control = (
              <div>
                <input id={campoId} type="number" min="0" step="any" inputMode="decimal" value={valor}
                  onChange={(e) => onRespuesta(p.id, e.target.value)} />
                <div className="acciones" role="radiogroup" aria-label={`${p.etiqueta}: periodicidad`} style={{ marginTop: 8 }}>
                  {([['mensual', 'Mensual'], ['hora', 'Por hora']] as const).map(([op, texto]) => (
                    <label key={op} className="opcion">
                      <input type="radio" name={`${campoId}-periodo`} checked={respuestas[`${p.id}__periodo`] === op}
                        onChange={() => onRespuesta(`${p.id}__periodo`, op)} />
                      {texto}
                    </label>
                  ))}
                </div>
              </div>
            )
            break
          case 'etiquetas':
            control = <EtiquetasInput id={campoId} valor={valor} onCambio={(v) => onRespuesta(p.id, v)} />
            break
          case 'si_no':
            control = (
              <div>
                <div className="acciones" role="radiogroup" aria-label={p.etiqueta}>
                  {(['si', 'no'] as const).map((op) => (
                    <label key={op} className="opcion">
                      <input type="radio" name={campoId} checked={valor === op} onChange={() => onRespuesta(p.id, op)} />
                      {op === 'si' ? 'Sí' : 'No'}
                    </label>
                  ))}
                </div>
                {valor === 'si' && p.textoSiSi && (
                  <input aria-label={p.textoSiSi} placeholder={p.textoSiSi} style={{ marginTop: 8 }}
                    value={respuestas[`${p.id}__texto`] ?? ''} maxLength={300}
                    onChange={(e) => onRespuesta(`${p.id}__texto`, e.target.value)} />
                )}
              </div>
            )
            break
          case 'opciones':
            control = (
              <div className="acciones" role="radiogroup" aria-label={p.etiqueta}>
                {(p.opciones ?? []).map((op) => (
                  <label key={op} className="opcion">
                    <input type="radio" name={campoId} checked={valor === op} onChange={() => onRespuesta(p.id, op)} />
                    {op}
                  </label>
                ))}
              </div>
            )
            break
          default:
            control = (
              <div>
                <input id={campoId} type="file" accept={TIPOS_ARCHIVO[p.tipo === 'imagen' ? 'imagen' : 'archivo']}
                  onChange={(e) => onArchivo(p.id, e.target.files?.[0] ?? null)} />
                {archivos[p.id] && <div className="ayuda exito">Archivo listo: {archivos[p.id].name}</div>}
              </div>
            )
        }
        return (
          <div className="campo" key={p.id}>
            <label htmlFor={campoId}>{etiqueta}</label>
            {control}
            {p.ayuda && <div className="ayuda">{p.ayuda}</div>}
            {errores[p.id] && <div className="error" role="alert">{errores[p.id]}</div>}
          </div>
        )
      })}
    </>
  )
}
