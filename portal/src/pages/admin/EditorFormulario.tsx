import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../../auth'
import CamposPostulacion from '../../components/CamposPostulacion'
import { IconoBasura } from '../../components/Iconos'
import {
  MODALIDADES, PREGUNTAS_FIJAS, TIPOS_FORMULARIO, TIPOS_PREGUNTA, enlaceValido, etiquetaDe,
  preguntasPorDefecto,
} from '../../lib/reclutamiento'
import { nombreCompleto } from '../../lib/utiles'
import type {
  Empleado, FormularioReclutamiento, Modalidad, PlantillaRubricaTecnica, Pregunta, Respuestas, TipoFormulario, TipoPregunta,
} from '../../types'

export default function EditorFormulario() {
  const { id } = useParams()
  const { api } = useAuth()
  const navegar = useNavigate()
  const [cargando, setCargando] = useState(Boolean(id))
  const [existente, setExistente] = useState<FormularioReclutamiento | null>(null)
  const [titulo, setTitulo] = useState('')
  const [cargo, setCargo] = useState('')
  const [tipo, setTipo] = useState<TipoFormulario>('equipo_interno')
  const [modalidad, setModalidad] = useState<Modalidad>('tiempo_completo')
  const [enlaceAgenda, setEnlaceAgenda] = useState('')
  const [supervisorId, setSupervisorId] = useState('')
  const [ceoId, setCeoId] = useState('')
  const [salarioReferencia, setSalarioReferencia] = useState('')
  const [preguntasTecnicas, setPreguntasTecnicas] = useState<string[]>([])
  const [nuevaTecnica, setNuevaTecnica] = useState('')
  const [plantillasTecnicas, setPlantillasTecnicas] = useState<PlantillaRubricaTecnica[]>([])
  const [plantillaSeleccionada, setPlantillaSeleccionada] = useState('')
  const [empleados, setEmpleados] = useState<Empleado[]>([])
  const [preguntas, setPreguntas] = useState<Pregunta[]>(preguntasPorDefecto)
  const [nuevaEtiqueta, setNuevaEtiqueta] = useState('')
  const [nuevoTipo, setNuevoTipo] = useState<TipoPregunta>('texto')
  const [vista, setVista] = useState(false)
  const [respuestasVista, setRespuestasVista] = useState<Respuestas>({})
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    api.listarEmpleados().then((lista) => setEmpleados(lista.filter((e) => e.activo))).catch(() => setEmpleados([]))
    api.listarPlantillasTecnicas().then(setPlantillasTecnicas).catch(() => setPlantillasTecnicas([]))
  }, [api])

  useEffect(() => {
    if (!id) return
    api.obtenerFormulario(id).then((f) => {
      setExistente(f); setTitulo(f.titulo); setCargo(f.cargo); setTipo(f.tipo)
      setModalidad(f.modalidad); setEnlaceAgenda(f.enlaceAgenda); setPreguntas(f.preguntas)
      setSupervisorId(f.supervisorId ?? ''); setCeoId(f.ceoId ?? '')
      setSalarioReferencia(f.salarioReferencia ?? ''); setPreguntasTecnicas(f.preguntasTecnicas ?? [])
    }).catch((e: Error) => setError(e.message)).finally(() => setCargando(false))
  }, [api, id])

  if (cargando) return <p className="suave">Cargando…</p>

  const cambiar = (i: number, cambios: Partial<Pregunta>) =>
    setPreguntas(preguntas.map((p, j) => (j === i ? { ...p, ...cambios } : p)))

  const mover = (i: number, delta: -1 | 1) => {
    const j = i + delta
    if (j < 0 || j >= preguntas.length) return
    const copia = [...preguntas]
    ;[copia[i], copia[j]] = [copia[j], copia[i]]
    setPreguntas(copia)
  }

  const agregar = () => {
    const etiqueta = nuevaEtiqueta.trim()
    if (!etiqueta) return
    const base: Pregunta = {
      id: `p_${Math.random().toString(36).slice(2, 8)}`, etiqueta, tipo: nuevoTipo, obligatoria: false,
    }
    setPreguntas([...preguntas, nuevoTipo === 'opciones' ? { ...base, opciones: ['Opción 1', 'Opción 2'] } : base])
    setNuevaEtiqueta('')
  }

  const guardar = async (publicar: boolean) => {
    setError('')
    if (!titulo.trim() || !cargo.trim()) return setError('Escribe el título del formulario y el título del cargo.')
    if (enlaceAgenda.trim() && !enlaceValido(enlaceAgenda.trim())) {
      return setError('El enlace de agenda debe empezar con https:// (por ejemplo, un enlace de Google Calendar).')
    }
    const mala = preguntas.find((p) => !p.etiqueta.trim() || (p.tipo === 'opciones' && (p.opciones ?? []).filter(Boolean).length < 2))
    if (mala) return setError(`Revisa la pregunta "${mala.etiqueta || '(sin texto)'}": necesita texto y, si es de opciones, al menos dos.`)
    setGuardando(true)
    try {
      const guardado = await api.guardarFormulario({
        id, titulo, cargo, tipo, modalidad, enlaceAgenda,
        supervisorId, ceoId, salarioReferencia, preguntasTecnicas,
        preguntas: preguntas.map((p) => ({ ...p, etiqueta: p.etiqueta.trim(), opciones: p.opciones?.map((o) => o.trim()).filter(Boolean) })),
      })
      if (publicar) await api.cambiarEstadoFormulario(guardado, 'publicado')
      navegar('/reclutamiento')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el formulario')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <>
      <p><Link to="/reclutamiento">← Volver a reclutamiento</Link></p>
      <h1>{id ? 'Editar formulario' : 'Nuevo formulario'}</h1>

      <form onSubmit={(ev: FormEvent) => { ev.preventDefault(); void guardar(false) }}>
        <div className="tarjeta">
          <h2>Datos del formulario</h2>
          <div className="rejilla-2">
            <div className="campo">
              <label htmlFor="tipo">Formulario para</label>
              <select id="tipo" value={tipo} onChange={(e) => setTipo(e.target.value as TipoFormulario)}>
                {TIPOS_FORMULARIO.map((t) => <option key={t.valor} value={t.valor}>{t.etiqueta}</option>)}
              </select>
            </div>
            <div className="campo">
              <label htmlFor="modalidad">Modalidad</label>
              <select id="modalidad" value={modalidad} onChange={(e) => setModalidad(e.target.value as Modalidad)}>
                {MODALIDADES.map((m) => <option key={m.valor} value={m.valor}>{m.etiqueta}</option>)}
              </select>
            </div>
            <div className="campo">
              <label htmlFor="titulo">Título del formulario</label>
              <input id="titulo" value={titulo} maxLength={120} placeholder="Ej.: Buscamos Diseñador/a Gráfico/a" onChange={(e) => setTitulo(e.target.value)} />
            </div>
            <div className="campo">
              <label htmlFor="cargo">Título del cargo</label>
              <input id="cargo" value={cargo} maxLength={120} placeholder="Ej.: Diseñador/a gráfico/a" onChange={(e) => setCargo(e.target.value)} />
            </div>
          </div>
          <div className="campo">
            <label htmlFor="agenda">Enlace de Google Calendar para entrevistas</label>
            <input id="agenda" type="url" value={enlaceAgenda} placeholder="https://calendar.google.com/calendar/appointments/..." onChange={(e) => setEnlaceAgenda(e.target.value)} />
            <div className="ayuda">
              No se muestra al terminar el formulario. Cuando te interese el perfil de una persona, un botón en su
              postulación le envía este enlace para que elija día y hora. Configura las citas disponibles en Google Calendar.
            </div>
          </div>
        </div>

        <div className="tarjeta">
          <h2>Entrevistadores y configuración interna</h2>
          <p className="suave">Estos datos son internos del equipo de selección y nunca se muestran en el formulario público.</p>
          <div className="rejilla-2">
            <div className="campo">
              <label htmlFor="sup-vacante">Jefe directo / Entrevistador técnico (Fase 2)</label>
              <select id="sup-vacante" value={supervisorId} onChange={(e) => setSupervisorId(e.target.value)}>
                <option value="">Sin asignar todavía</option>
                {empleados.map((e) => <option key={e.id} value={e.id}>{nombreCompleto(e)} — {e.cargo}</option>)}
              </select>
            </div>
            <div className="campo">
              <label htmlFor="ceo-vacante">CEO / Entrevistador final (Fase 3)</label>
              <select id="ceo-vacante" value={ceoId} onChange={(e) => setCeoId(e.target.value)}>
                <option value="">Sin asignar todavía</option>
                {empleados.map((e) => <option key={e.id} value={e.id}>{nombreCompleto(e)} — {e.cargo}</option>)}
              </select>
            </div>
          </div>
          <div className="campo">
            <label htmlFor="sal-ref">Salario de referencia del rol (solo visible en Fase 1)</label>
            <input id="sal-ref" maxLength={300} value={salarioReferencia}
              placeholder="Ej.: USD 800 – 1.000 mensuales (40 h/sem, remoto)"
              onChange={(e) => setSalarioReferencia(e.target.value)} />
            <div className="ayuda">Aparece como recordatorio en la entrevista de Talento Humano para filtrar expectativas temprano.</div>
          </div>
          <div className="campo" style={{ marginBottom: 0 }}>
            <div className="cabecera-pagina" style={{ marginBottom: 6 }}>
              <label htmlFor="nueva-tec" style={{ marginBottom: 0 }}>
                Preguntas técnicas para el Jefe Directo en Fase 2 (máximo 10)
              </label>
              <Link className="pequeno" to="/reclutamiento/plantillas">Administrar plantillas técnicas</Link>
            </div>
            {plantillasTecnicas.length > 0 && (
              <div className="panel-previo" style={{ marginBottom: 10 }}>
                <div className="acciones" style={{ flexWrap: 'wrap' }}>
                  <select
                    aria-label="Cargar desde una plantilla técnica"
                    style={{ flex: 1, minWidth: 220 }}
                    value={plantillaSeleccionada}
                    onChange={(e) => {
                      const pid = e.target.value
                      setPlantillaSeleccionada(pid)
                      const elegida = plantillasTecnicas.find((x) => x.id === pid)
                      if (elegida) setPreguntasTecnicas([...elegida.preguntas])
                    }}
                  >
                    <option value="">Cargar desde una plantilla técnica…</option>
                    {plantillasTecnicas.map((pt) => (
                      <option key={pt.id} value={pt.id}>
                        {pt.nombre}{pt.area ? ` (${pt.area})` : ''} — {pt.preguntas.length} preguntas
                      </option>
                    ))}
                  </select>
                </div>
                <div className="ayuda" style={{ marginTop: 4 }}>
                  Al elegir una plantilla se cargan sus preguntas abajo y puedes ajustarlas si lo necesitas.
                </div>
              </div>
            )}
            {preguntasTecnicas.map((pt, idx) => (
              <div className="acciones" key={idx} style={{ marginBottom: 6, flexWrap: 'nowrap' }}>
                <input value={pt} aria-label={`Pregunta técnica ${idx + 1}`}
                  onChange={(e) => setPreguntasTecnicas(preguntasTecnicas.map((x, j) => (j === idx ? e.target.value : x)))} />
                <button type="button" className="boton-icono peligro" aria-label={`Quitar pregunta técnica ${idx + 1}`}
                  onClick={() => setPreguntasTecnicas(preguntasTecnicas.filter((_, j) => j !== idx))}>
                  <IconoBasura />
                </button>
              </div>
            ))}
            {preguntasTecnicas.length < 10 && (
              <div className="acciones" style={{ marginTop: 6, flexWrap: 'nowrap' }}>
                <input id="nueva-tec" value={nuevaTecnica} placeholder="Escribe una pregunta técnica o de prueba práctica…"
                  onChange={(e) => setNuevaTecnica(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      if (nuevaTecnica.trim()) {
                        setPreguntasTecnicas([...preguntasTecnicas, nuevaTecnica.trim()])
                        setNuevaTecnica('')
                      }
                    }
                  }} />
                <button type="button" className="secundario chico" disabled={!nuevaTecnica.trim()}
                  onClick={() => {
                    if (!nuevaTecnica.trim()) return
                    setPreguntasTecnicas([...preguntasTecnicas, nuevaTecnica.trim()])
                    setNuevaTecnica('')
                  }}>
                  Agregar
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="tarjeta">
          <h2>Preguntas ({preguntas.length})</h2>
          {existente && existente.totalPostulaciones > 0 && (
            <p className="nota-amarilla">
              Este formulario ya tiene {existente.totalPostulaciones} {existente.totalPostulaciones === 1 ? 'postulación' : 'postulaciones'}.
              Si eliminas preguntas, las respuestas anteriores a ellas dejarán de mostrarse.
            </p>
          )}
          {preguntas.map((p, i) => {
            const fija = PREGUNTAS_FIJAS.includes(p.id)
            const esPropia = p.id.startsWith('p_')
            const ocultaPorTipo = p.aplicaA && !p.aplicaA.includes(tipo)
            return (
              <div className="pregunta-editor" key={p.id}>
                <div className="campo" style={{ flex: 1 }}>
                  <label htmlFor={`e-${p.id}`}>Pregunta {i + 1}</label>
                  <input id={`e-${p.id}`} value={p.etiqueta} onChange={(e) => cambiar(i, { etiqueta: e.target.value })} />
                  <div className="ayuda">
                    {esPropia
                      ? (
                        <select aria-label="Tipo de respuesta" value={p.tipo} style={{ width: 'auto' }}
                          onChange={(e) => cambiar(i, { tipo: e.target.value as TipoPregunta })}>
                          {TIPOS_PREGUNTA.map((t) => <option key={t.valor} value={t.valor}>{t.etiqueta}</option>)}
                        </select>
                      )
                      : etiquetaDe(TIPOS_PREGUNTA, p.tipo)}
                    {p.aplicaA && ` · Solo para ${p.aplicaA.map((a) => etiquetaDe(TIPOS_FORMULARIO, a).toLowerCase()).join(', ')}`}
                    {ocultaPorTipo && ' (no se mostrará en este tipo de formulario)'}
                    {p.visibleSi && ' · Se muestra solo si responde Sí a la pregunta sobre la computadora'}
                  </div>
                  {p.tipo === 'opciones' && (
                    <input aria-label="Opciones separadas por comas" style={{ marginTop: 6 }}
                      value={(p.opciones ?? []).join(', ')}
                      placeholder="Opciones separadas por comas"
                      onChange={(e) => cambiar(i, { opciones: e.target.value.split(',').map((o) => o.trimStart()) })} />
                  )}
                  {p.tipo === 'si_no' && (
                    <label className="opcion" style={{ marginTop: 6 }}>
                      <input type="checkbox" checked={Boolean(p.textoSiSi)}
                        onChange={(e) => cambiar(i, { textoSiSi: e.target.checked ? '¿Cuál? Indica el detalle' : undefined })} />
                      Pedir un detalle si responde Sí
                    </label>
                  )}
                  {p.tipo === 'si_no' && p.textoSiSi && (
                    <input aria-label="Texto del detalle" style={{ marginTop: 6 }} value={p.textoSiSi}
                      onChange={(e) => cambiar(i, { textoSiSi: e.target.value })} />
                  )}
                </div>
                <div className="pregunta-controles">
                  <label className="opcion">
                    <input type="checkbox" checked={p.obligatoria} disabled={fija}
                      onChange={(e) => cambiar(i, { obligatoria: e.target.checked })} />
                    Obligatoria
                  </label>
                  <div className="acciones">
                    <button type="button" className="secundario chico" aria-label="Subir pregunta" disabled={i === 0} onClick={() => mover(i, -1)}>↑</button>
                    <button type="button" className="secundario chico" aria-label="Bajar pregunta" disabled={i === preguntas.length - 1} onClick={() => mover(i, 1)}>↓</button>
                    <button type="button" className="boton-icono peligro" disabled={fija}
                      aria-label={`Eliminar la pregunta ${i + 1}`}
                      title={fija ? 'Esta pregunta identifica a la persona y no se puede quitar' : 'Eliminar pregunta'}
                      onClick={() => setPreguntas(preguntas.filter((_, j) => j !== i))}><IconoBasura /></button>
                  </div>
                </div>
              </div>
            )
          })}

          <h3>Agregar una pregunta</h3>
          <div className="rejilla-2">
            <div className="campo">
              <label htmlFor="nueva-etiqueta">Texto de la pregunta</label>
              <input id="nueva-etiqueta" value={nuevaEtiqueta} onChange={(e) => setNuevaEtiqueta(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); agregar() } }} />
            </div>
            <div className="campo">
              <label htmlFor="nuevo-tipo">Tipo de respuesta</label>
              <select id="nuevo-tipo" value={nuevoTipo} onChange={(e) => setNuevoTipo(e.target.value as TipoPregunta)}>
                {TIPOS_PREGUNTA.map((t) => <option key={t.valor} value={t.valor}>{t.etiqueta}</option>)}
              </select>
            </div>
          </div>
          <div className="acciones">
            <button type="button" className="secundario" disabled={!nuevaEtiqueta.trim()} onClick={agregar}>Agregar pregunta</button>
            <button type="button" className="secundario" onClick={() => {
              if (window.confirm('¿Volver a las preguntas predeterminadas? Se perderán tus cambios en las preguntas.')) setPreguntas(preguntasPorDefecto())
            }}>Restablecer preguntas</button>
          </div>
        </div>

        <div className="tarjeta">
          <div className="cabecera-pagina">
            <h2 style={{ margin: 0 }}>Vista previa</h2>
            <button type="button" className="secundario chico" onClick={() => setVista(!vista)}>{vista ? 'Ocultar' : 'Mostrar'}</button>
          </div>
          {vista && (
            <div className="vista-previa">
              <p className="suave">Así lo verá la persona. Aquí nada se guarda ni se envía.</p>
              <CamposPostulacion
                preguntas={preguntas} tipo={tipo} respuestas={respuestasVista} archivos={{}} errores={{}}
                onRespuesta={(pid, v) => setRespuestasVista({ ...respuestasVista, [pid]: v })}
                onArchivo={() => undefined}
              />
            </div>
          )}
        </div>

        {error && <p className="error" role="alert">{error}</p>}
        <div className="acciones">
          <button type="submit" className="secundario" disabled={guardando}>
            {existente?.estado === 'publicado' ? 'Guardar cambios' : 'Guardar borrador'}
          </button>
          {existente?.estado !== 'publicado' && (
            <button type="button" disabled={guardando} onClick={() => void guardar(true)}>Guardar y publicar</button>
          )}
        </div>
      </form>
    </>
  )
}
