import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../auth'
import { IconoBasura, IconoLapiz } from '../../components/Iconos'
import type { PlantillaRubricaTecnica } from '../../types'

const MAX_PREGUNTAS = 10

interface EditorEstado {
  id?: string
  nombre: string
  area: string
  descripcion: string
  preguntas: string[]
}

const EDITOR_VACIO: EditorEstado = {
  nombre: '',
  area: '',
  descripcion: '',
  preguntas: [''],
}

export default function PlantillasTecnicas() {
  const { api } = useAuth()
  const [lista, setLista] = useState<PlantillaRubricaTecnica[] | null>(null)
  const [busqueda, setBusqueda] = useState('')
  const [editor, setEditor] = useState<EditorEstado | null>(null)
  const [nuevaPregunta, setNuevaPregunta] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')

  const cargar = useCallback(async () => {
    try {
      setLista(await api.listarPlantillasTecnicas())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar las plantillas técnicas')
    }
  }, [api])

  useEffect(() => { void cargar() }, [cargar])

  const filtradas = useMemo(() => {
    if (!lista) return []
    const q = busqueda.trim().toLowerCase()
    if (!q) return lista
    return lista.filter((p) =>
      p.nombre.toLowerCase().includes(q)
      || p.area.toLowerCase().includes(q)
      || p.descripcion.toLowerCase().includes(q)
      || p.preguntas.some((t) => t.toLowerCase().includes(q)),
    )
  }, [lista, busqueda])

  const abrirNueva = () => {
    setError(''); setAviso(''); setNuevaPregunta('')
    setEditor({ ...EDITOR_VACIO, preguntas: [] })
  }

  const abrirEditar = (p: PlantillaRubricaTecnica) => {
    setError(''); setAviso(''); setNuevaPregunta('')
    setEditor({
      id: p.id,
      nombre: p.nombre,
      area: p.area,
      descripcion: p.descripcion,
      preguntas: [...p.preguntas],
    })
  }

  const duplicar = (p: PlantillaRubricaTecnica) => {
    setError(''); setAviso(''); setNuevaPregunta('')
    setEditor({
      nombre: `${p.nombre} (copia)`,
      area: p.area,
      descripcion: p.descripcion,
      preguntas: [...p.preguntas],
    })
  }

  const moverPregunta = (idx: number, delta: -1 | 1) => {
    if (!editor) return
    const dest = idx + delta
    if (dest < 0 || dest >= editor.preguntas.length) return
    const copia = [...editor.preguntas]
    ;[copia[idx], copia[dest]] = [copia[dest], copia[idx]]
    setEditor({ ...editor, preguntas: copia })
  }

  const agregarPregunta = () => {
    if (!editor) return
    const limpia = nuevaPregunta.trim()
    if (!limpia || editor.preguntas.length >= MAX_PREGUNTAS) return
    setEditor({ ...editor, preguntas: [...editor.preguntas, limpia] })
    setNuevaPregunta('')
  }

  const guardar = async (ev: FormEvent) => {
    ev.preventDefault()
    if (!editor) return
    setError(''); setAviso('')
    const pendientes = [...editor.preguntas]
    if (nuevaPregunta.trim() && pendientes.length < MAX_PREGUNTAS) {
      pendientes.push(nuevaPregunta.trim())
    }
    const limpias = pendientes.map((x) => x.trim()).filter(Boolean)
    if (!editor.nombre.trim()) return setError('Indica un nombre para la plantilla (ej.: Ventas, User Success, Diseñador).')
    if (limpias.length === 0) return setError('Agrega al menos una pregunta técnica.')

    setGuardando(true)
    try {
      await api.guardarPlantillaTecnica({
        id: editor.id,
        nombre: editor.nombre,
        area: editor.area,
        descripcion: editor.descripcion,
        preguntas: limpias,
      })
      setEditor(null)
      setNuevaPregunta('')
      await cargar()
      setAviso('Plantilla técnica guardada. Ya está disponible en vacantes y en entrevistas Fase 2.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la plantilla')
    } finally {
      setGuardando(false)
    }
  }

  const eliminar = async (p: PlantillaRubricaTecnica) => {
    if (!window.confirm(`¿Eliminar la plantilla "${p.nombre}"? Las entrevistas ya guardadas conservarán sus preguntas.`)) return
    setError(''); setAviso('')
    try {
      await api.eliminarPlantillaTecnica(p.id)
      if (editor?.id === p.id) setEditor(null)
      await cargar()
      setAviso(`Plantilla "${p.nombre}" eliminada.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar la plantilla')
    }
  }

  if (!lista) return error ? <p className="error">{error}</p> : <p className="suave">Cargando…</p>

  return (
    <>
      <div className="cabecera-pagina">
        <div>
          <h1>Plantillas de rúbrica técnica</h1>
          <p className="suave" style={{ marginBottom: 0 }}>
            Crea y edita bancos de preguntas por rol (Ventas, User Success, Diseño, etc.) para usarlos en vacantes y al iniciar la entrevista técnica (Fase 2).
          </p>
        </div>
        <div className="acciones">
          <Link className="boton secundario" to="/reclutamiento">Ir a Reclutamiento</Link>
          <button type="button" onClick={abrirNueva}>Nueva plantilla</button>
        </div>
      </div>

      {error && <p className="error" role="alert">{error}</p>}
      {aviso && <p className="exito" role="status">{aviso}</p>}

      {editor && (
        <form className="tarjeta" onSubmit={guardar}>
          <div className="cabecera-pagina" style={{ marginBottom: 10 }}>
            <h2 style={{ marginBottom: 0 }}>{editor.id ? 'Editar plantilla técnica' : 'Nueva plantilla técnica'}</h2>
            <button type="button" className="secundario chico" onClick={() => setEditor(null)}>Cerrar</button>
          </div>
          <div className="rejilla-2">
            <div className="campo">
              <label htmlFor="pt-nombre">Nombre de la plantilla</label>
              <input
                id="pt-nombre"
                required
                maxLength={100}
                placeholder="Ej.: Ventas, User Success, Diseñador/a UX…"
                value={editor.nombre}
                onChange={(e) => setEditor({ ...editor, nombre: e.target.value })}
              />
            </div>
            <div className="campo">
              <label htmlFor="pt-area">Área o departamento (opcional)</label>
              <input
                id="pt-area"
                maxLength={80}
                placeholder="Ej.: Comercial, Producto, Diseño, Profesores…"
                value={editor.area}
                onChange={(e) => setEditor({ ...editor, area: e.target.value })}
              />
            </div>
          </div>
          <div className="campo">
            <label htmlFor="pt-desc">Descripción o guía breve para el entrevistador (opcional)</label>
            <input
              id="pt-desc"
              maxLength={240}
              placeholder="Ej.: Enfócate en manejo de objeciones, seguimiento y simulacro de llamada."
              value={editor.descripcion}
              onChange={(e) => setEditor({ ...editor, descripcion: e.target.value })}
            />
          </div>

          <div className="campo">
            <label htmlFor="pt-nueva">
              Preguntas técnicas ({editor.preguntas.length} de {MAX_PREGUNTAS})
            </label>
            {editor.preguntas.map((q, idx) => (
              <div className="acciones" key={idx} style={{ marginBottom: 8, flexWrap: 'nowrap' }}>
                <input
                  value={q}
                  aria-label={`Pregunta técnica ${idx + 1}`}
                  onChange={(e) => setEditor({
                    ...editor,
                    preguntas: editor.preguntas.map((x, j) => (j === idx ? e.target.value : x)),
                  })}
                />
                <button
                  type="button"
                  className="secundario chico"
                  aria-label="Subir pregunta"
                  disabled={idx === 0}
                  onClick={() => moverPregunta(idx, -1)}
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="secundario chico"
                  aria-label="Bajar pregunta"
                  disabled={idx === editor.preguntas.length - 1}
                  onClick={() => moverPregunta(idx, 1)}
                >
                  ↓
                </button>
                <button
                  type="button"
                  className="boton-icono peligro"
                  aria-label={`Quitar pregunta ${idx + 1}`}
                  onClick={() => setEditor({
                    ...editor,
                    preguntas: editor.preguntas.filter((_, j) => j !== idx),
                  })}
                >
                  <IconoBasura />
                </button>
              </div>
            ))}

            {editor.preguntas.length < MAX_PREGUNTAS && (
              <div className="acciones" style={{ marginTop: 6, flexWrap: 'nowrap' }}>
                <input
                  id="pt-nueva"
                  value={nuevaPregunta}
                  placeholder="Escribe una pregunta técnica o caso práctico y pulsa Enter…"
                  onChange={(e) => setNuevaPregunta(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      agregarPregunta()
                    }
                  }}
                />
                <button
                  type="button"
                  className="secundario chico"
                  disabled={!nuevaPregunta.trim()}
                  onClick={agregarPregunta}
                >
                  Agregar
                </button>
              </div>
            )}
          </div>

          <div className="acciones">
            <button type="submit" disabled={guardando}>
              {guardando ? 'Guardando…' : 'Guardar plantilla'}
            </button>
            <button type="button" className="secundario" onClick={() => setEditor(null)}>Cancelar</button>
          </div>
        </form>
      )}

      <div className="campo" style={{ maxWidth: 420 }}>
        <input
          type="search"
          aria-label="Buscar plantillas técnicas"
          placeholder="Buscar por nombre, área o pregunta…"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />
      </div>

      {filtradas.length === 0 && (
        <div className="tarjeta">
          <p className="suave" style={{ marginBottom: 0 }}>
            {lista.length === 0
              ? 'Aún no hay plantillas creadas. Pulsa "Nueva plantilla" para elaborar la primera.'
              : 'No hay plantillas que coincidan con tu búsqueda.'}
          </p>
        </div>
      )}

      {filtradas.map((p) => (
        <div className="tarjeta" key={p.id}>
          <div className="cabecera-pagina" style={{ marginBottom: 8 }}>
            <div>
              <h2 style={{ marginBottom: 4 }}>{p.nombre}</h2>
              <div className="suave">
                {p.area && <span className="chip">{p.area}</span>}
                <span>{p.preguntas.length} {p.preguntas.length === 1 ? 'pregunta' : 'preguntas'}</span>
              </div>
            </div>
            <div className="acciones" style={{ gap: 6 }}>
              <button
                type="button"
                className="boton-icono"
                title="Editar plantilla"
                aria-label={`Editar plantilla ${p.nombre}`}
                onClick={() => abrirEditar(p)}
              >
                <IconoLapiz />
              </button>
              <button type="button" className="secundario chico" onClick={() => duplicar(p)}>
                Duplicar
              </button>
              <button
                type="button"
                className="boton-icono peligro"
                title="Eliminar plantilla"
                aria-label={`Eliminar plantilla ${p.nombre}`}
                onClick={() => void eliminar(p)}
              >
                <IconoBasura />
              </button>
            </div>
          </div>

          {p.descripcion && <p className="suave" style={{ marginBottom: 10 }}>{p.descripcion}</p>}

          <ol style={{ margin: 0, paddingLeft: 20 }}>
            {p.preguntas.map((q, idx) => (
              <li key={idx} style={{ marginBottom: 4, fontSize: '0.94rem' }}>{q}</li>
            ))}
          </ol>
        </div>
      ))}
    </>
  )
}
