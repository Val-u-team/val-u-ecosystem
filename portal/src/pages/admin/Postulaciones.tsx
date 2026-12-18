import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../../auth'
import { InsigniaEstrellas } from '../../components/Estrellas'
import ModalCorreosReclutamiento from '../../components/ModalCorreosReclutamiento'
import ModalEntrevista from '../../components/ModalEntrevista'
import { descargarCsv, nombreCompleto } from '../../lib/utiles'
import {
  CHECKLIST_ONBOARDING, ESTADOS_POSTULACION, ETIQUETA_FASE, esVisible, etiquetaDe, etiquetasDe,
  formatoEstrellas, ordenarPostulacionesPorCalidad, sugerirCorreoCorporativo, textoDeRespuesta,
} from '../../lib/reclutamiento'
import type {
  BorradorEvaluacion, Empleado, EstadoPostulacion, FaseEntrevista, FormularioReclutamiento,
  Postulacion, Pregunta, TipoCorreoReclutamiento,
} from '../../types'

const CLASE_ESTADO: Record<EstadoPostulacion, string> = {
  nueva: 'pendiente',
  entrevista_th: 'pendiente',
  entrevista_tecnica: 'pendiente',
  entrevista_ceo: 'pendiente',
  oferta: 'activo',
  contratada: 'activo',
  descartada: 'baja',
}

const FASES_BARRA: { estado: EstadoPostulacion; titulo: string }[] = [
  { estado: 'nueva', titulo: 'Postulación' },
  { estado: 'entrevista_th', titulo: '1. TH' },
  { estado: 'entrevista_tecnica', titulo: '2. Técnica' },
  { estado: 'entrevista_ceo', titulo: '3. CEO' },
  { estado: 'oferta', titulo: '4. Oferta' },
  { estado: 'contratada', titulo: '5. Alta' },
]

function indiceFase(estado: EstadoPostulacion): number {
  return FASES_BARRA.findIndex((f) => f.estado === estado)
}

function Respuesta({ p, post }: { p: Pregunta; post: Postulacion }) {
  const valor = post.respuestas[p.id] ?? ''
  if (p.tipo === 'archivo' || p.tipo === 'imagen') {
    const a = post.archivos[p.id]
    if (!a) return <span className="suave">Sin archivo</span>
    const esImagen = /^data:image\//.test(a.ver) || /\.(jpe?g|png|webp)(\?|$)/i.test(a.nombre)
    return (
      <div>
        {esImagen && a.ver && (
          <a href={a.ver} target="_blank" rel="noreferrer">
            <img src={a.ver} alt={p.etiqueta} style={{ maxWidth: 220, borderRadius: 10, display: 'block', marginBottom: 6 }} />
          </a>
        )}
        <a className="boton chico secundario" href={a.descarga} download={a.nombre}>Descargar {a.nombre}</a>
      </div>
    )
  }
  if (!valor) return <span className="suave">Sin respuesta</span>
  if (p.tipo === 'etiquetas') return <>{etiquetasDe(valor).map((t) => <span className="chip" key={t}>{t}</span>)}</>
  if (p.tipo === 'si_no') {
    const detalle = post.respuestas[`${p.id}__texto`]
    return <>{valor === 'si' ? 'Sí' : 'No'}{detalle ? ` — ${detalle}` : ''}</>
  }
  if (p.tipo === 'salario') {
    return <>USD {valor} · {post.respuestas[`${p.id}__periodo`] === 'hora' ? 'por hora' : 'mensual'}</>
  }
  return <>{valor}</>
}

export default function Postulaciones() {
  const { id = '' } = useParams()
  const navegar = useNavigate()
  const { api } = useAuth()
  const [formulario, setFormulario] = useState<FormularioReclutamiento | null>(null)
  const [lista, setLista] = useState<Postulacion[] | null>(null)
  const [empleados, setEmpleados] = useState<Empleado[]>([])
  const [filtro, setFiltro] = useState<'activas' | 'todas' | EstadoPostulacion>('activas')
  const [abierta, setAbierta] = useState<string | null>(null)
  const [estado, setEstado] = useState<EstadoPostulacion>('nueva')
  const [notas, setNotas] = useState('')
  const [tecId, setTecId] = useState('')
  const [ceoId, setCeoId] = useState('')
  const [menuAbierto, setMenuAbierto] = useState(false)
  const [modalFase, setModalFase] = useState<FaseEntrevista | null>(null)
  const [modalCorreo, setModalCorreo] = useState<TipoCorreoReclutamiento | null>(null)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')

  const cargar = useCallback(async () => {
    try {
      const [f, p, emps] = await Promise.all([
        api.obtenerFormulario(id),
        api.listarPostulaciones(id),
        api.listarEmpleados(),
      ])
      setFormulario(f)
      setLista(ordenarPostulacionesPorCalidad(p))
      setEmpleados(emps.filter((e) => e.activo))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar las postulaciones')
    }
  }, [api, id])

  useEffect(() => { void cargar() }, [cargar])

  const filtradas = useMemo(() => {
    const base = lista ?? []
    if (filtro === 'todas') return base
    if (filtro === 'activas') return base.filter((p) => p.estado !== 'descartada')
    return base.filter((p) => p.estado === filtro)
  }, [lista, filtro])

  if (!formulario || !lista) return error ? <p className="error">{error}</p> : <p className="suave">Cargando…</p>

  const seleccionada = lista.find((p) => p.id === abierta) ?? null
  const nombrePorId = (empId: string) => {
    const e = empleados.find((x) => x.id === empId)
    return e ? nombreCompleto(e) : ''
  }

  const abrir = (p: Postulacion) => {
    setAbierta(p.id)
    setEstado(p.estado)
    setNotas(p.notas)
    setTecId(p.entrevistadorTecnicoId || formulario.supervisorId || '')
    setCeoId(p.entrevistadorCeoId || formulario.ceoId || '')
    setMenuAbierto(false)
    setAviso('')
    setError('')
  }

  const guardarDetalles = async () => {
    if (!seleccionada) return
    setError(''); setAviso('')
    try {
      await Promise.all([
        api.actualizarPostulacion(seleccionada.id, estado, notas),
        api.asignarEntrevistadores(seleccionada.id, tecId, ceoId),
      ])
      setAviso('Cambios y entrevistadores guardados.')
      await cargar()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron guardar los cambios')
    }
  }

  const guardarEvaluacion = async (borrador: BorradorEvaluacion) => {
    if (!seleccionada) return
    setError(''); setAviso('')
    await api.guardarEvaluacion(seleccionada.id, borrador)
    setAviso(`Evaluación de ${ETIQUETA_FASE[borrador.fase]} guardada y ranking actualizado.`)
    await cargar()
  }

  const enviarCorreo = async (
    tipo: TipoCorreoReclutamiento,
    asunto: string,
    cuerpo: string,
    motivoDescarte?: string,
  ) => {
    if (!seleccionada) return
    await api.enviarCorreoReclutamiento(seleccionada.id, tipo, asunto, cuerpo, motivoDescarte)
    await cargar()
  }

  const registrarCorreo = async (tipo: TipoCorreoReclutamiento, motivoDescarte?: string) => {
    if (!seleccionada) return
    await api.registrarCorreoReclutamiento(seleccionada.id, tipo, motivoDescarte)
    await cargar()
  }

  const marcarContratada = async () => {
    if (!seleccionada) return
    setError(''); setAviso('')
    try {
      await api.actualizarPostulacion(seleccionada.id, 'contratada', notas)
      setEstado('contratada')
      setAviso('Candidato marcado como Contratada (Fase 5). Ya puedes darlo de alta en el Directorio.')
      await cargar()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar el estado')
    }
  }

  const toggleChecklist = async (clave: string) => {
    if (!seleccionada) return
    const siguiente = { ...seleccionada.onboardingChecklist, [clave]: !seleccionada.onboardingChecklist[clave] }
    try {
      await api.actualizarOnboarding(seleccionada.id, siguiente)
      await cargar()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar el checklist')
    }
  }

  const convertirEnEmpleado = () => {
    if (!seleccionada) return
    const partes = seleccionada.nombre.trim().split(/\s+/)
    const nombres = partes.length > 1 ? partes.slice(0, Math.ceil(partes.length / 2)).join(' ') : seleccionada.nombre
    const apellidos = partes.length > 1 ? partes.slice(Math.ceil(partes.length / 2)).join(' ') : ''
    const correoSugerido = sugerirCorreoCorporativo(
      seleccionada.nombre,
      empleados.map((e) => e.correoCorporativo),
    )
    navegar('/nuevo-empleado', {
      state: {
        desdeCandidato: seleccionada.nombre,
        nombres,
        apellidos,
        cargo: formulario.cargo,
        correoCorporativo: correoSugerido,
        supervisorId: seleccionada.entrevistadorTecnicoId || formulario.supervisorId || '',
      },
    })
  }

  const exportar = () => {
    const preguntas = formulario.preguntas.filter((p) =>
      p.tipo !== 'archivo' && p.tipo !== 'imagen' && (!p.aplicaA || p.aplicaA.includes(formulario.tipo)))
    const filas = [
      ['Fecha', 'Fase', 'Promedio ★', 'F1 TH ★', 'F2 Técnica ★', 'F3 CEO ★', ...preguntas.map((p) => p.etiqueta), 'Notas'],
      ...lista.map((p) => [
        new Date(p.creadaEn).toLocaleDateString('es'),
        etiquetaDe(ESTADOS_POSTULACION, p.estado),
        formatoEstrellas(p.puntajePromedio),
        formatoEstrellas(p.evaluaciones.th?.promedio),
        formatoEstrellas(p.evaluaciones.tecnica?.promedio),
        formatoEstrellas(p.evaluaciones.ceo?.promedio),
        ...preguntas.map((q) => textoDeRespuesta(q, p.respuestas)),
        p.notas,
      ]),
    ]
    descargarCsv(`postulaciones-${formulario.slug}.csv`, filas)
  }

  // Acción principal recomendada según la fase del Manual de Val-u.
  const accionPrincipal = (p: Postulacion): { texto: string; ejecutar: () => void; acento?: boolean } | null => {
    if (p.estado === 'nueva') {
      return p.invitadaEn
        ? { texto: 'Iniciar entrevista (Fase 1 · TH)', ejecutar: () => setModalFase('th'), acento: true }
        : { texto: 'Invitar a entrevista (Google Calendar)', ejecutar: () => setModalCorreo('invitacion_th'), acento: true }
    }
    if (p.estado === 'entrevista_th') {
      return { texto: p.evaluaciones.th ? 'Editar evaluación TH' : 'Iniciar entrevista (Fase 1 · TH)', ejecutar: () => setModalFase('th'), acento: true }
    }
    if (p.estado === 'entrevista_tecnica') {
      return { texto: p.evaluaciones.tecnica ? 'Editar evaluación técnica' : 'Iniciar entrevista técnica (Fase 2)', ejecutar: () => setModalFase('tecnica'), acento: true }
    }
    if (p.estado === 'entrevista_ceo') {
      return { texto: p.evaluaciones.ceo ? 'Editar evaluación CEO' : 'Iniciar entrevista final (Fase 3 · CEO)', ejecutar: () => setModalFase('ceo'), acento: true }
    }
    if (p.estado === 'oferta') {
      return { texto: 'Enviar correo Fase 4 (Oferta laboral)', ejecutar: () => setModalCorreo('oferta_propuesta'), acento: true }
    }
    if (p.estado === 'contratada') {
      return { texto: 'Dar de alta en el Directorio (Fase 5)', ejecutar: convertirEnEmpleado, acento: true }
    }
    return null
  }

  return (
    <>
      <p><Link to="/reclutamiento">← Volver a reclutamiento</Link></p>
      <div className="cabecera-pagina">
        <div>
          <h1 style={{ marginBottom: 4 }}>Postulaciones</h1>
          <div className="suave">{formulario.titulo} · {formulario.cargo}</div>
        </div>
        <div className="acciones">
          <select aria-label="Filtrar por fase" style={{ width: 'auto' }} value={filtro}
            onChange={(e) => setFiltro(e.target.value as typeof filtro)}>
            <option value="activas">Activas ({lista.filter((p) => p.estado !== 'descartada').length})</option>
            <option value="todas">Todas ({lista.length})</option>
            {ESTADOS_POSTULACION.map((s) => (
              <option key={s.valor} value={s.valor}>
                {s.etiqueta} ({lista.filter((p) => p.estado === s.valor).length})
              </option>
            ))}
          </select>
          {lista.length > 0 && <button className="secundario" onClick={exportar}>Exportar CSV</button>}
        </div>
      </div>
      {error && <p className="error" role="alert">{error}</p>}

      <div className="tarjeta tabla-envoltura">
        <p className="ayuda" style={{ marginTop: 0, marginBottom: 10 }}>
          Ordenadas automáticamente de mayor a menor calificación (★) para agilizar la selección.
        </p>
        {filtradas.length === 0 ? <p className="suave">No hay postulaciones en esta vista.</p> : (
          <table>
            <thead>
              <tr><th>Candidato</th><th>Fase</th><th>Calificación</th><th>Fecha</th></tr>
            </thead>
            <tbody>
              {filtradas.map((p) => (
                <tr key={p.id} className={`clicable${abierta === p.id ? ' fila-seleccionada' : ''}`}
                  tabIndex={0} onClick={() => abrir(p)}
                  onKeyDown={(e) => { if (e.key === 'Enter') abrir(p) }}>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <strong>{p.nombre || '(sin nombre)'}</strong>
                    <div className="ayuda" style={{ marginTop: 0 }}>{p.correo}</div>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <span className={`estado ${CLASE_ESTADO[p.estado]}`}>{etiquetaDe(ESTADOS_POSTULACION, p.estado)}</span>
                  </td>
                  <td><InsigniaEstrellas promedio={p.puntajePromedio} evaluaciones={p.evaluaciones} compacta /></td>
                  <td style={{ whiteSpace: 'nowrap' }}>{new Date(p.creadaEn).toLocaleDateString('es')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {seleccionada && (() => {
        const principal = accionPrincipal(seleccionada)
        const idx = indiceFase(seleccionada.estado)
        const evals = (['th', 'tecnica', 'ceo'] as FaseEntrevista[])
          .map((f) => seleccionada.evaluaciones[f])
          .filter((x): x is NonNullable<typeof x> => Boolean(x))

        return (
          <div className="tarjeta">
            <div className="cabecera-pagina" style={{ marginBottom: 12 }}>
              <div>
                <h2 style={{ marginBottom: 4 }}>{seleccionada.nombre}</h2>
                <InsigniaEstrellas promedio={seleccionada.puntajePromedio} evaluaciones={seleccionada.evaluaciones} />
              </div>
              <div className="acciones">
                {principal && (
                  <button type="button" className={principal.acento ? 'acento' : ''} onClick={principal.ejecutar}>
                    {principal.texto}
                  </button>
                )}
                {seleccionada.estado === 'nueva' && !seleccionada.invitadaEn && (
                  <button type="button" className="secundario" onClick={() => setModalFase('th')}>
                    Iniciar entrevista TH
                  </button>
                )}
                {seleccionada.estado === 'oferta' && (
                  <button type="button" className="secundario" onClick={() => void marcarContratada()}>
                    Marcar contratada
                  </button>
                )}
                <div className="menu-acciones">
                  <button type="button" className="secundario chico" aria-label="Más acciones"
                    aria-expanded={menuAbierto} onClick={() => setMenuAbierto((m) => !m)}>
                    •••
                  </button>
                  {menuAbierto && (
                    <div className="menu-acciones-panel">
                      <button type="button" onClick={() => { setMenuAbierto(false); setModalFase('th') }}>
                        {seleccionada.evaluaciones.th ? 'Ver / editar Fase 1 (TH)' : 'Iniciar Fase 1 (TH)'}
                      </button>
                      <button type="button" onClick={() => { setMenuAbierto(false); setModalFase('tecnica') }}>
                        {seleccionada.evaluaciones.tecnica ? 'Ver / editar Fase 2 (Técnica)' : 'Iniciar Fase 2 (Técnica)'}
                      </button>
                      <button type="button" onClick={() => { setMenuAbierto(false); setModalFase('ceo') }}>
                        {seleccionada.evaluaciones.ceo ? 'Ver / editar Fase 3 (CEO)' : 'Iniciar Fase 3 (CEO)'}
                      </button>
                      <button type="button" onClick={() => { setMenuAbierto(false); setModalCorreo('invitacion_tecnica') }}>
                        Correo invitación Fase 2
                      </button>
                      <button type="button" onClick={() => { setMenuAbierto(false); setModalCorreo('invitacion_ceo') }}>
                        Correo invitación Fase 3 (CEO)
                      </button>
                      <button type="button" onClick={() => { setMenuAbierto(false); setModalCorreo('oferta_reunion') }}>
                        Correo reunión de oferta (Fase 4)
                      </button>
                      <button type="button" onClick={() => { setMenuAbierto(false); setModalCorreo('oferta_propuesta') }}>
                        Correo propuesta formal (Fase 4)
                      </button>
                      <button type="button" className="texto-peligro" onClick={() => { setMenuAbierto(false); setModalCorreo('rechazo') }}>
                        Descartar y enviar rechazo + feedback
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Línea de progreso de las 5 fases */}
            {seleccionada.estado === 'descartada' ? (
              <p className="error" style={{ marginBottom: 14 }}>
                Postulación descartada.{seleccionada.motivoDescarte && ` Feedback: ${seleccionada.motivoDescarte}`}
              </p>
            ) : (
              <div className="pasos" aria-label="Progreso del reclutamiento">
                {FASES_BARRA.map((f, i) => (
                  <div key={f.estado} className={`paso${i < idx ? ' hecho' : i === idx ? ' actual' : ''}`}>
                    {f.titulo}
                  </div>
                ))}
              </div>
            )}

            {aviso && <p className="exito" role="status">{aviso}</p>}

            {/* Resumen de entrevistas evaluadas */}
            {evals.length > 0 && (
              <div style={{ marginBottom: 16 }}>
                <h3>Historial de entrevistas ({evals.length}/3)</h3>
                <div className="rejilla">
                  {evals.map((ev) => (
                    <div className="panel-previo" key={ev.fase} style={{ marginBottom: 0 }}>
                      <div className="cabecera-pagina" style={{ marginBottom: 6 }}>
                        <strong>{ETIQUETA_FASE[ev.fase]}</strong>
                        <InsigniaEstrellas promedio={ev.promedio} compacta />
                      </div>
                      <div className="ayuda" style={{ marginTop: 0 }}>
                        {ev.evaluadorNombre} · {new Date(ev.actualizadaEn).toLocaleDateString('es')}
                        {ev.avanza === true && ' · Avanza'}
                        {ev.avanza === false && ' · No avanza'}
                      </div>
                      {ev.comentarios && <p className="pequeno" style={{ margin: '6px 0' }}>{ev.comentarios}</p>}
                      <button type="button" className="enlace pequeno" onClick={() => setModalFase(ev.fase)}>
                        Ver respuestas / editar
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Checklist Fase 5: Incorporación */}
            {seleccionada.estado === 'contratada' && (
              <div className="panel-previo" style={{ marginBottom: 16 }}>
                <div className="cabecera-pagina" style={{ marginBottom: 8 }}>
                  <h3 style={{ margin: 0 }}>Fase 5 · Checklist de incorporación</h3>
                  <button type="button" className="chico acento" onClick={convertirEnEmpleado}>
                    Dar de alta en el Directorio
                  </button>
                </div>
                <div className="checklist-onboarding">
                  {CHECKLIST_ONBOARDING.map((item) => (
                    <label className="opcion" key={item.clave}>
                      <input type="checkbox" checked={Boolean(seleccionada.onboardingChecklist[item.clave])}
                        onChange={() => void toggleChecklist(item.clave)} />
                      <span>{item.texto}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {/* Entrevistadores asignados y estado manual */}
            <div className="entrevista">
              <h3>Seguimiento y entrevistadores asignados</h3>
              <div className="rejilla-2">
                <div className="campo">
                  <label htmlFor="ent-tec">Jefe directo (Fase 2 · Técnica)</label>
                  <select id="ent-tec" value={tecId} onChange={(e) => setTecId(e.target.value)}>
                    <option value="">Sin asignar</option>
                    {empleados.map((e) => <option key={e.id} value={e.id}>{nombreCompleto(e)} — {e.cargo}</option>)}
                  </select>
                </div>
                <div className="campo">
                  <label htmlFor="ent-ceo">CEO (Fase 3 · Final)</label>
                  <select id="ent-ceo" value={ceoId} onChange={(e) => setCeoId(e.target.value)}>
                    <option value="">Sin asignar</option>
                    {empleados.map((e) => <option key={e.id} value={e.id}>{nombreCompleto(e)} — {e.cargo}</option>)}
                  </select>
                </div>
                <div className="campo">
                  <label htmlFor="estado-post">Fase actual</label>
                  <select id="estado-post" value={estado} onChange={(e) => setEstado(e.target.value as EstadoPostulacion)}>
                    {ESTADOS_POSTULACION.map((s) => <option key={s.valor} value={s.valor}>{s.etiqueta}</option>)}
                  </select>
                </div>
                <div className="campo">
                  <label>Estado de correos</label>
                  <div className="ayuda" style={{ marginTop: 8 }}>
                    {seleccionada.invitadaEn ? `Invitación inicial: ${new Date(seleccionada.invitadaEn).toLocaleDateString('es')}` : 'Sin invitación inicial'}
                    {seleccionada.ofertaEnviadaEn && ` · Oferta Fase 4: ${new Date(seleccionada.ofertaEnviadaEn).toLocaleDateString('es')}`}
                  </div>
                </div>
              </div>
              <div className="campo">
                <label htmlFor="notas-post">Notas internas</label>
                <textarea id="notas-post" value={notas} onChange={(e) => setNotas(e.target.value)} />
              </div>
              <button type="button" onClick={() => void guardarDetalles()}>Guardar seguimiento</button>
            </div>

            {/* Datos y CV de la postulación inicial */}
            <details style={{ marginTop: 18 }}>
              <summary className="enlace-detalles">Ver respuestas completas del formulario inicial y CV</summary>
              <div style={{ marginTop: 12 }}>
                {seleccionada.aceptoPrivacidadEn && (
                  <p className="ayuda">
                    Aceptó la política de privacidad (versión {seleccionada.versionPrivacidad}) el{' '}
                    {new Date(seleccionada.aceptoPrivacidadEn).toLocaleDateString('es')}.
                  </p>
                )}
                {formulario.preguntas.filter((p) => esVisible(p, formulario.tipo, seleccionada.respuestas)).map((p) => (
                  <div className="dato" key={p.id}>
                    <div className="etiqueta">{p.etiqueta}</div>
                    <div className="valor"><Respuesta p={p} post={seleccionada} /></div>
                  </div>
                ))}
              </div>
            </details>
          </div>
        )
      })()}

      {seleccionada && modalFase && (
        <ModalEntrevista
          postulacion={seleccionada}
          formulario={formulario}
          fase={modalFase}
          onCerrar={() => setModalFase(null)}
          onGuardar={guardarEvaluacion}
        />
      )}

      {seleccionada && modalCorreo && (
        <ModalCorreosReclutamiento
          postulacion={seleccionada}
          formulario={formulario}
          tipoInicial={modalCorreo}
          nombreCeo={nombrePorId(seleccionada.entrevistadorCeoId || formulario.ceoId) || 'Dubraska Villalonga'}
          modoDemo={api.modo === 'demo'}
          onCerrar={() => setModalCorreo(null)}
          onEnviar={enviarCorreo}
          onRegistrar={registrarCorreo}
        />
      )}
    </>
  )
}
