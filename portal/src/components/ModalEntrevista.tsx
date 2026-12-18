import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { InsigniaEstrellas, SelectorEstrellas } from './Estrellas'
import {
  ETIQUETA_FASE, bloquesRubrica, calcularPromedioBloques, calcularPromedioGlobal,
  esVisible, formatoEstrellas, textoDeRespuesta,
} from '../lib/reclutamiento'
import type {
  BorradorEvaluacion, EvaluacionEntrevista, FaseEntrevista, FormularioReclutamiento, Postulacion,
} from '../types'

type FormularioResumen = Pick<
  FormularioReclutamiento,
  'id' | 'titulo' | 'cargo' | 'tipo' | 'modalidad' | 'preguntas' | 'preguntasTecnicas' | 'salarioReferencia'
>

interface Props {
  postulacion: Postulacion
  formulario: FormularioResumen
  fase: FaseEntrevista
  onCerrar: () => void
  onGuardar: (borrador: BorradorEvaluacion) => Promise<void>
}

function ResumenEvaluacionPrevia({
  ev, formulario,
}: { ev: EvaluacionEntrevista; formulario: FormularioResumen }) {
  const bloques = bloquesRubrica(ev.fase, formulario.tipo, formulario.preguntasTecnicas)
  const preguntas = bloques.flatMap((b) => b.preguntas)
  const respondidas = preguntas.filter((q) => (ev.respuestas[q.id] ?? '').trim() !== '')

  return (
    <div className="panel-previo">
      <div className="cabecera-pagina" style={{ marginBottom: 8 }}>
        <div>
          <strong>{ETIQUETA_FASE[ev.fase]}</strong>
          <div className="ayuda">
            Evaluada por {ev.evaluadorNombre || 'Equipo Val-u'} · {new Date(ev.actualizadaEn).toLocaleDateString('es')}
          </div>
        </div>
        <div className="acciones" style={{ gap: 6 }}>
          <InsigniaEstrellas promedio={ev.promedio} compacta />
          {ev.avanza === true && <span className="estado activo">Avanza</span>}
          {ev.avanza === false && <span className="estado baja">No avanza</span>}
        </div>
      </div>

      <div className="bloques-puntajes">
        {bloques.map((b) => (
          <span className="chip" key={b.id}>
            {b.titulo.replace(/^\d+\.\s*/, '')}: <strong>{ev.puntajes[b.id] ?? '—'} ★</strong>
          </span>
        ))}
      </div>

      {ev.comentarios && <p style={{ margin: '8px 0' }}><strong>Resumen:</strong> {ev.comentarios}</p>}

      {respondidas.length > 0 && (
        <details style={{ marginTop: 6 }}>
          <summary className="enlace-detalles">Ver respuestas anotadas ({respondidas.length})</summary>
          <div style={{ marginTop: 8 }}>
            {respondidas.map((q) => (
              <div className="dato" key={q.id} style={{ marginBottom: 8 }}>
                <div className="etiqueta">{q.texto}</div>
                <div className="valor" style={{ fontSize: '0.92rem' }}>{ev.respuestas[q.id]}</div>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  )
}

export default function ModalEntrevista({ postulacion, formulario, fase, onCerrar, onGuardar }: Props) {
  const previa = postulacion.evaluaciones[fase]
  const bloques = useMemo(
    () => bloquesRubrica(fase, formulario.tipo, formulario.preguntasTecnicas),
    [fase, formulario.tipo, formulario.preguntasTecnicas],
  )

  const [respuestas, setRespuestas] = useState<Record<string, string>>(() => ({ ...(previa?.respuestas ?? {}) }))
  const [puntajes, setPuntajes] = useState<Record<string, number>>(() => ({ ...(previa?.puntajes ?? {}) }))
  const [avanza, setAvanza] = useState<boolean | null>(() => (previa ? previa.avanza : null))
  const [comentarios, setComentarios] = useState(() => previa?.comentarios ?? '')
  const [verPostulacion, setVerPostulacion] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  const promedioActual = calcularPromedioBloques(puntajes)
  const promedioProyectado = useMemo(() => {
    const simuladas: Partial<Record<FaseEntrevista, EvaluacionEntrevista>> = { ...postulacion.evaluaciones }
    if (promedioActual) {
      simuladas[fase] = {
        fase, evaluadorId: '', evaluadorNombre: '', respuestas, puntajes,
        promedio: promedioActual, avanza, comentarios, actualizadaEn: '',
      }
    }
    return calcularPromedioGlobal(simuladas)
  }, [postulacion.evaluaciones, fase, promedioActual, respuestas, puntajes, avanza, comentarios])

  const fasesPrevias: EvaluacionEntrevista[] = (['th', 'tecnica', 'ceo'] as FaseEntrevista[])
    .filter((f) => f !== fase && ((fase === 'tecnica' && f === 'th') || (fase === 'ceo' && (f === 'th' || f === 'tecnica'))))
    .map((f) => postulacion.evaluaciones[f])
    .filter((e): e is EvaluacionEntrevista => Boolean(e))

  const cv = postulacion.archivos.cv ?? Object.values(postulacion.archivos)[0]
  const textoSiguienteFase = fase === 'th'
    ? 'Avanza a Fase 2 (Jefe Directo)'
    : fase === 'tecnica'
      ? 'Avanza a Fase 3 (CEO)'
      : 'Avanza a Fase 4 (Oferta laboral)'

  const enviar = async (ev: FormEvent) => {
    ev.preventDefault()
    setError('')
    const faltantes = bloques.filter((b) => !(puntajes[b.id] >= 1 && puntajes[b.id] <= 5))
    if (faltantes.length > 0) {
      setError(`Asigna estrellas (1 a 5) en todos los bloques. Falta: ${faltantes.map((b) => b.titulo).join(', ')}.`)
      return
    }
    setGuardando(true)
    try {
      await onGuardar({ fase, respuestas, puntajes, avanza, comentarios, avanzarEstado: true })
      onCerrar()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la evaluación')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="fondo-modal" role="dialog" aria-modal="true" aria-labelledby="titulo-entrevista">
      <form className="modal modal-ancho" onSubmit={enviar}>
        <div className="cabecera-pagina" style={{ marginBottom: 10 }}>
          <div>
            <h2 id="titulo-entrevista" style={{ marginBottom: 2 }}>{ETIQUETA_FASE[fase]}</h2>
            <div className="suave">{postulacion.nombre} · {formulario.cargo}</div>
          </div>
          <div className="acciones" style={{ gap: 8 }}>
            {cv?.descarga && (
              <a className="boton chico secundario" href={cv.descarga} download={cv.nombre}>
                Descargar CV
              </a>
            )}
            <button type="button" className="chico secundario" onClick={onCerrar}>Cerrar</button>
          </div>
        </div>

        {/* Contexto de la postulación y entrevistas anteriores */}
        <div className="contexto-candidato">
          <div className="cabecera-pagina" style={{ marginBottom: 6 }}>
            <strong style={{ fontSize: '0.9rem' }}>Contexto del candidato</strong>
            <button type="button" className="enlace pequeno" onClick={() => setVerPostulacion((v) => !v)}>
              {verPostulacion ? 'Ocultar formulario inicial' : 'Ver respuestas del formulario inicial'}
            </button>
          </div>
          <div className="ayuda" style={{ marginTop: 0 }}>
            Correo: <strong>{postulacion.correo}</strong>
            {postulacion.respuestas.ciudad && <> · Ciudad: <strong>{postulacion.respuestas.ciudad}</strong></>}
            {postulacion.respuestas.expectativa && (
              <> · Expectativa: <strong>USD {postulacion.respuestas.expectativa} {postulacion.respuestas.expectativa__periodo === 'hora' ? 'por hora' : 'mensual'}</strong></>
            )}
          </div>
          {fase === 'th' && formulario.salarioReferencia && (
            <p className="nota-amarilla" style={{ margin: '10px 0 0' }}>
              <strong>Salario de referencia del rol (filtro Fase 1):</strong> {formulario.salarioReferencia}
            </p>
          )}
          {verPostulacion && (
            <div style={{ marginTop: 10, borderTop: '1px solid var(--borde)', paddingTop: 10 }}>
              {formulario.preguntas
                .filter((p) => p.tipo !== 'archivo' && p.tipo !== 'imagen' && esVisible(p, formulario.tipo, postulacion.respuestas))
                .map((p) => (
                  <div className="dato" key={p.id} style={{ marginBottom: 6 }}>
                    <div className="etiqueta">{p.etiqueta}</div>
                    <div className="valor" style={{ fontSize: '0.9rem' }}>{textoDeRespuesta(p, postulacion.respuestas) || '—'}</div>
                  </div>
                ))}
            </div>
          )}
        </div>

        {fasesPrevias.length > 0 && (
          <div style={{ marginBottom: 14 }}>
            <h3 style={{ marginBottom: 8 }}>Evaluaciones anteriores</h3>
            {fasesPrevias.map((ev) => (
              <ResumenEvaluacionPrevia key={ev.fase} ev={ev} formulario={formulario} />
            ))}
          </div>
        )}

        {/* Bloques de la rúbrica según el Manual */}
        {bloques.map((bloque) => (
          <div className="bloque-rubrica" key={bloque.id}>
            <div className="bloque-rubrica-cabecera">
              <div>
                <h3 style={{ marginBottom: 2 }}>{bloque.titulo}</h3>
                <div className="ayuda" style={{ marginTop: 0 }}>{bloque.descripcion}</div>
              </div>
              <SelectorEstrellas
                etiqueta={bloque.titulo}
                valor={puntajes[bloque.id] ?? 0}
                onChange={(n) => setPuntajes((prev) => ({ ...prev, [bloque.id]: n }))}
              />
            </div>
            {bloque.aviso && <p className="nota-amarilla" style={{ margin: '8px 0 10px' }}>{bloque.aviso}</p>}
            {bloque.preguntas.map((q) => (
              <div className="campo" key={q.id} style={{ marginBottom: 10 }}>
                <label htmlFor={`rub-${q.id}`}>{q.texto}</label>
                {q.ayuda && <div className="ayuda" style={{ marginBottom: 4 }}>{q.ayuda}</div>}
                <textarea
                  id={`rub-${q.id}`}
                  rows={2}
                  style={{ minHeight: 54 }}
                  placeholder="Anota aquí la respuesta del candidato…"
                  value={respuestas[q.id] ?? ''}
                  onChange={(e) => setRespuestas((prev) => ({ ...prev, [q.id]: e.target.value }))}
                />
              </div>
            ))}
          </div>
        ))}

        {/* Cierre y decisión */}
        <div className="bloque-rubrica">
          <h3>Cierre y recomendación</h3>
          <div className="campo">
            <label htmlFor="ev-comentarios">Comentarios generales para el siguiente entrevistador</label>
            <textarea
              id="ev-comentarios"
              rows={3}
              placeholder="Impresión general, fortalezas, alertas o puntos a profundizar en la siguiente fase…"
              value={comentarios}
              onChange={(e) => setComentarios(e.target.value)}
            />
          </div>
          <div className="campo" style={{ marginBottom: 0 }}>
            <label>Decisión de esta fase</label>
            <div className="acciones" style={{ marginTop: 6 }}>
              <label className="opcion">
                <input type="radio" name="decision" checked={avanza === true} onChange={() => setAvanza(true)} />
                {textoSiguienteFase}
              </label>
              <label className="opcion">
                <input type="radio" name="decision" checked={avanza === null} onChange={() => setAvanza(null)} />
                Guardar sin cambiar de fase todavía
              </label>
              <label className="opcion">
                <input type="radio" name="decision" checked={avanza === false} onChange={() => setAvanza(false)} />
                No avanza (descartar)
              </label>
            </div>
          </div>
        </div>

        {/* Barra de resumen en vivo */}
        <div className="resumen-calificacion">
          <div>
            <span className="ayuda" style={{ marginTop: 0 }}>Esta entrevista: </span>
            <strong>{promedioActual ? `${formatoEstrellas(promedioActual)} ★` : 'Sin completar'}</strong>
            <span className="ayuda" style={{ marginTop: 0 }}> · Promedio combinado del candidato: </span>
            <strong>{promedioProyectado ? `${formatoEstrellas(promedioProyectado)} ★` : '—'}</strong>
          </div>
          <div className="acciones">
            <button type="submit" disabled={guardando}>
              {guardando ? 'Guardando…' : 'Guardar evaluación'}
            </button>
            <button type="button" className="secundario" onClick={onCerrar}>Cancelar</button>
          </div>
        </div>

        {error && <p className="error" role="alert" style={{ marginTop: 10 }}>{error}</p>}
      </form>
    </div>
  )
}
