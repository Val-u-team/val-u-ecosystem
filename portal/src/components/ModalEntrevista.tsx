import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { useAuth } from '../auth'
import { InsigniaEstrellas, SelectorEstrellas } from './Estrellas'
import { IconoLapiz } from './Iconos'
import {
  ETIQUETA_FASE, bloquesRubrica, calcularPromedioBloques, calcularPromedioGlobal,
  esVisible, formatoEstrellas, textoDeRespuesta,
} from '../lib/reclutamiento'
import type {
  BorradorEvaluacion, EvaluacionEntrevista, FaseEntrevista, FormularioReclutamiento,
  PlantillaRubricaTecnica, Postulacion,
} from '../types'

const PREFIJO_PREGUNTA = '__pregunta__'
const CLAVE_PLANTILLA_TECNICA = '__plantilla_tecnica__'
const clavePreguntaEditada = (id: string) => `${PREFIJO_PREGUNTA}${id}`

function extraerPreguntasEditadas(respuestas?: Record<string, string>): Record<string, string> {
  const resultado: Record<string, string> = {}
  if (!respuestas) return resultado
  for (const [k, v] of Object.entries(respuestas)) {
    if (k.startsWith(PREFIJO_PREGUNTA) && v.trim()) {
      resultado[k.slice(PREFIJO_PREGUNTA.length)] = v.trim()
    }
  }
  return resultado
}

function extraerSoloRespuestas(respuestas?: Record<string, string>): Record<string, string> {
  const resultado: Record<string, string> = {}
  if (!respuestas) return resultado
  for (const [k, v] of Object.entries(respuestas)) {
    if (!k.startsWith(PREFIJO_PREGUNTA) && k !== CLAVE_PLANTILLA_TECNICA) resultado[k] = v
  }
  return resultado
}

function reconstruirPreguntasTecnicasGuardadas(
  baseFormulario: string[],
  respuestasPrevias?: Record<string, string>,
): string[] {
  const baseLimitada = baseFormulario.slice(0, 10)
  if (!respuestasPrevias) return baseLimitada
  const indices = new Set<number>()
  for (const k of Object.keys(respuestasPrevias)) {
    const m = k.match(/^(?:__pregunta__)?tec_(\d+)$/)
    if (m) {
      const n = Number(m[1])
      if (Number.isSafeInteger(n) && n >= 1 && n <= 10) indices.add(n)
    }
  }
  const maximoGuardado = indices.size > 0 ? Math.max(...indices) : 0
  if (maximoGuardado === 0) return baseLimitada
  const total = Math.min(10, Math.max(baseLimitada.length, maximoGuardado))
  const resultado: string[] = []
  for (let i = 1; i <= total; i += 1) {
    const guardada = (respuestasPrevias[clavePreguntaEditada(`tec_${i}`)] ?? '').trim()
    const deForm = (baseLimitada[i - 1] ?? '').trim()
    const texto = guardada || deForm
    if (texto) resultado.push(texto)
  }
  return resultado.length > 0 ? resultado : baseLimitada
}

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
  const tecnicasEfectivas = ev.fase === 'tecnica'
    ? reconstruirPreguntasTecnicasGuardadas(formulario.preguntasTecnicas, ev.respuestas)
    : formulario.preguntasTecnicas
  const bloques = bloquesRubrica(ev.fase, formulario.tipo, tecnicasEfectivas)
  const preguntas = bloques.flatMap((b) => b.preguntas)
  const respondidas = preguntas.filter((q) => (ev.respuestas[q.id] ?? '').trim() !== '')
  const plantillaUsada = (ev.respuestas[CLAVE_PLANTILLA_TECNICA] ?? '').trim()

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
          {plantillaUsada && <span className="chip">Plantilla: {plantillaUsada}</span>}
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
            {respondidas.map((q) => {
              const textoPregunta = (ev.respuestas[clavePreguntaEditada(q.id)] ?? '').trim() || q.texto
              return (
                <div className="dato" key={q.id} style={{ marginBottom: 8 }}>
                  <div className="etiqueta">{textoPregunta}</div>
                  <div className="valor" style={{ fontSize: '0.92rem' }}>{ev.respuestas[q.id]}</div>
                </div>
              )
            })}
          </div>
        </details>
      )}
    </div>
  )
}

export default function ModalEntrevista({ postulacion, formulario, fase, onCerrar, onGuardar }: Props) {
  const { api } = useAuth()
  const previa = postulacion.evaluaciones[fase]
  const [plantillasTecnicas, setPlantillasTecnicas] = useState<PlantillaRubricaTecnica[]>([])
  const [plantillaId, setPlantillaId] = useState('')
  const [nombrePlantillaUsada, setNombrePlantillaUsada] = useState(
    () => (previa?.respuestas?.[CLAVE_PLANTILLA_TECNICA] ?? '').trim(),
  )
  const [preguntasTecnicasActivas, setPreguntasTecnicasActivas] = useState<string[]>(() =>
    fase === 'tecnica'
      ? reconstruirPreguntasTecnicasGuardadas(formulario.preguntasTecnicas, previa?.respuestas)
      : formulario.preguntasTecnicas,
  )

  useEffect(() => {
    if (fase !== 'tecnica') return
    api.listarPlantillasTecnicas().then(setPlantillasTecnicas).catch(() => setPlantillasTecnicas([]))
  }, [api, fase])

  const bloques = useMemo(
    () => bloquesRubrica(fase, formulario.tipo, preguntasTecnicasActivas),
    [fase, formulario.tipo, preguntasTecnicasActivas],
  )

  const [respuestas, setRespuestas] = useState<Record<string, string>>(() => extraerSoloRespuestas(previa?.respuestas))
  const [preguntasEditadas, setPreguntasEditadas] = useState<Record<string, string>>(
    () => extraerPreguntasEditadas(previa?.respuestas),
  )
  const [editandoPreguntaId, setEditandoPreguntaId] = useState<string | null>(null)
  const [borradorPregunta, setBorradorPregunta] = useState('')
  const [puntajes, setPuntajes] = useState<Record<string, number>>(() => {
    const iniciales: Record<string, number> = {}
    for (const b of bloques) {
      const n = previa?.puntajes?.[b.id]
      if (typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 5) iniciales[b.id] = n
    }
    return iniciales
  })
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

  const plantillaActiva = plantillasTecnicas.find((p) => p.id === plantillaId) ?? null

  const aplicarPlantillaTecnica = (idSeleccionado: string) => {
    setPlantillaId(idSeleccionado)
    setEditandoPreguntaId(null)
    setBorradorPregunta('')
    // Limpia ediciones previas sobre tec_* para mostrar limpiamente la nueva plantilla.
    setPreguntasEditadas((prev) => {
      const siguiente = { ...prev }
      for (const k of Object.keys(siguiente)) {
        if (/^tec_\d+$/.test(k)) delete siguiente[k]
      }
      return siguiente
    })
    if (!idSeleccionado) {
      setPreguntasTecnicasActivas(formulario.preguntasTecnicas)
      setNombrePlantillaUsada('')
      return
    }
    const elegida = plantillasTecnicas.find((p) => p.id === idSeleccionado)
    if (!elegida) return
    setPreguntasTecnicasActivas([...elegida.preguntas])
    setNombrePlantillaUsada(elegida.nombre)
  }

  const iniciarEdicionPregunta = (id: string, textoActual: string) => {
    setEditandoPreguntaId(id)
    setBorradorPregunta(textoActual)
  }

  const confirmarEdicionPregunta = (id: string, textoOriginal: string) => {
    const limpio = borradorPregunta.trim()
    setPreguntasEditadas((prev) => {
      const siguiente = { ...prev }
      if (!limpio || limpio === textoOriginal.trim()) {
        delete siguiente[id]
      } else {
        siguiente[id] = limpio
      }
      return siguiente
    })
    setEditandoPreguntaId(null)
    setBorradorPregunta('')
  }

  const restaurarPregunta = (id: string) => {
    setPreguntasEditadas((prev) => {
      const siguiente = { ...prev }
      delete siguiente[id]
      return siguiente
    })
    setEditandoPreguntaId(null)
    setBorradorPregunta('')
  }

  const enviar = async (ev: FormEvent) => {
    ev.preventDefault()
    setError('')
    const faltantes = bloques.filter((b) => !(puntajes[b.id] >= 1 && puntajes[b.id] <= 5))
    if (faltantes.length > 0) {
      setError(`Asigna estrellas (1 a 5) en todos los bloques. Falta: ${faltantes.map((b) => b.titulo).join(', ')}.`)
      return
    }

    const editadasFinales: Record<string, string> = { ...preguntasEditadas }
    if (editandoPreguntaId) {
      const original = bloques.flatMap((b) => b.preguntas).find((q) => q.id === editandoPreguntaId)?.texto ?? ''
      const limpio = borradorPregunta.trim()
      if (!limpio || limpio === original.trim()) delete editadasFinales[editandoPreguntaId]
      else editadasFinales[editandoPreguntaId] = limpio
    }

    const respuestasCombinadas: Record<string, string> = { ...respuestas }
    // En Fase 2 guardamos siempre el texto exacto de cada pregunta técnica (sea de plantilla o personalizada)
    // para que la evaluación sea inmutable y la CEO en Fase 3 lea exactamente lo que se preguntó.
    if (fase === 'tecnica') {
      if (nombrePlantillaUsada) respuestasCombinadas[CLAVE_PLANTILLA_TECNICA] = nombrePlantillaUsada
      const bloqueTecnico = bloques.find((b) => b.id === 'dominio_tecnico')
      for (const q of bloqueTecnico?.preguntas ?? []) {
        const textoFinal = (editadasFinales[q.id] ?? q.texto).trim()
        if (textoFinal) respuestasCombinadas[clavePreguntaEditada(q.id)] = textoFinal
      }
    }
    for (const [id, texto] of Object.entries(editadasFinales)) {
      respuestasCombinadas[clavePreguntaEditada(id)] = texto
    }

    const puntajesLimpios: Record<string, number> = {}
    for (const b of bloques) {
      puntajesLimpios[b.id] = puntajes[b.id]
    }

    setGuardando(true)
    try {
      await onGuardar({ fase, respuestas: respuestasCombinadas, puntajes: puntajesLimpios, avanza, comentarios, avanzarEstado: true })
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

        {fase === 'tecnica' && plantillasTecnicas.length > 0 && (
          <div className="panel-previo" style={{ marginBottom: 12 }}>
            <div className="campo" style={{ marginBottom: plantillaActiva?.descripcion ? 6 : 0 }}>
              <label htmlFor="sel-plantilla-tec">
                Plantilla de rúbrica técnica
                {nombrePlantillaUsada && !plantillaId && (
                  <span className="pregunta-editada-marca">(usada antes: {nombrePlantillaUsada})</span>
                )}
              </label>
              <select
                id="sel-plantilla-tec"
                value={plantillaId}
                onChange={(e) => aplicarPlantillaTecnica(e.target.value)}
              >
                <option value="">Preguntas configuradas en la vacante</option>
                {plantillasTecnicas.map((pt) => (
                  <option key={pt.id} value={pt.id}>
                    {pt.nombre}{pt.area ? ` (${pt.area})` : ''} — {pt.preguntas.length} preguntas
                  </option>
                ))}
              </select>
            </div>
            {plantillaActiva?.descripcion && (
              <div className="ayuda" style={{ marginTop: 0 }}>{plantillaActiva.descripcion}</div>
            )}
          </div>
        )}

        <p className="ayuda" style={{ marginBottom: 10 }}>
          Puedes adaptar cualquier pregunta haciendo <strong>doble clic</strong> sobre su texto o pulsando el ícono del lápiz.
        </p>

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
            {bloque.preguntas.map((q) => {
              const textoEditado = preguntasEditadas[q.id]
              const textoActual = textoEditado ?? q.texto
              const estaEditando = editandoPreguntaId === q.id

              return (
                <div className="campo" key={q.id} style={{ marginBottom: 10 }}>
                  {estaEditando ? (
                    <div className="editor-pregunta-linea">
                      <input
                        type="text"
                        autoFocus
                        aria-label="Editar texto de la pregunta"
                        value={borradorPregunta}
                        onChange={(e) => setBorradorPregunta(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            confirmarEdicionPregunta(q.id, q.texto)
                          } else if (e.key === 'Escape') {
                            e.preventDefault()
                            setEditandoPreguntaId(null)
                            setBorradorPregunta('')
                          }
                        }}
                      />
                      <div className="acciones" style={{ gap: 6 }}>
                        <button
                          type="button"
                          className="chico"
                          onClick={() => confirmarEdicionPregunta(q.id, q.texto)}
                        >
                          Aplicar
                        </button>
                        <button
                          type="button"
                          className="secundario chico"
                          onClick={() => { setEditandoPreguntaId(null); setBorradorPregunta('') }}
                        >
                          Cancelar
                        </button>
                        {textoEditado && (
                          <button
                            type="button"
                            className="enlace pequeno"
                            onClick={() => restaurarPregunta(q.id)}
                          >
                            Restaurar original
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="pregunta-rubrica-cabecera">
                      <label
                        htmlFor={`rub-${q.id}`}
                        className="pregunta-rubrica-texto"
                        title="Doble clic para editar esta pregunta"
                        onDoubleClick={() => iniciarEdicionPregunta(q.id, textoActual)}
                      >
                        {textoActual}
                        {textoEditado && <span className="pregunta-editada-marca">(editada)</span>}
                      </label>
                      <button
                        type="button"
                        className="boton-icono boton-editar-pregunta"
                        title="Editar pregunta"
                        aria-label={`Editar pregunta: ${textoActual}`}
                        onClick={() => iniciarEdicionPregunta(q.id, textoActual)}
                      >
                        <IconoLapiz />
                      </button>
                    </div>
                  )}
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
              )
            })}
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
