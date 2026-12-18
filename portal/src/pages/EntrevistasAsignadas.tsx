import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../auth'
import { InsigniaEstrellas } from '../components/Estrellas'
import ModalEntrevista from '../components/ModalEntrevista'
import { ETIQUETA_FASE, MODALIDADES, etiquetaDe } from '../lib/reclutamiento'
import type { BorradorEvaluacion, EntrevistaAsignada } from '../types'

export default function EntrevistasAsignadas() {
  const { api } = useAuth()
  const [lista, setLista] = useState<EntrevistaAsignada[] | null>(null)
  const [abierta, setAbierta] = useState<EntrevistaAsignada | null>(null)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')

  const cargar = useCallback(async () => {
    try { setLista(await api.misEntrevistasAsignadas()) }
    catch (err) { setError(err instanceof Error ? err.message : 'No se pudieron cargar tus entrevistas asignadas') }
  }, [api])

  useEffect(() => { void cargar() }, [cargar])

  const guardar = async (borrador: BorradorEvaluacion) => {
    if (!abierta) return
    setError(''); setAviso('')
    await api.guardarEvaluacion(abierta.postulacion.id, borrador)
    setAviso(`Evaluación guardada para ${abierta.postulacion.nombre}.`)
    await cargar()
  }

  if (!lista) return error ? <p className="error">{error}</p> : <p className="suave">Cargando…</p>

  const pendientes = lista.filter((x) => !x.yaEvaluada)
  const completadas = lista.filter((x) => x.yaEvaluada)

  return (
    <>
      <h1>Mis entrevistas asignadas</h1>
      <p className="suave">
        Aquí aparecen los candidatos asignados por Talento Humano para tu entrevista (técnica o final). Al abrir la evaluación verás el CV y las calificaciones de fases anteriores.
      </p>
      {error && <p className="error" role="alert">{error}</p>}
      {aviso && <p className="exito" role="status">{aviso}</p>}

      <h2>Pendientes ({pendientes.length})</h2>
      {pendientes.length === 0 ? (
        <div className="tarjeta"><p className="suave">No tienes entrevistas pendientes por evaluar.</p></div>
      ) : pendientes.map((item) => {
        const cv = item.postulacion.archivos.cv ?? Object.values(item.postulacion.archivos)[0]
        return (
          <div className="tarjeta" key={`${item.postulacion.id}-${item.faseAsignada}`}>
            <div className="cabecera-pagina" style={{ marginBottom: 8 }}>
              <div>
                <h3 style={{ marginBottom: 2 }}>{item.postulacion.nombre}</h3>
                <div className="suave">
                  {item.formulario.cargo} · {etiquetaDe(MODALIDADES, item.formulario.modalidad)}
                </div>
              </div>
              <span className="estado pendiente">{ETIQUETA_FASE[item.faseAsignada]}</span>
            </div>
            <div className="cabecera-pagina" style={{ marginBottom: 12 }}>
              <InsigniaEstrellas promedio={item.postulacion.puntajePromedio} evaluaciones={item.postulacion.evaluaciones} />
              <div className="acciones">
                {cv?.descarga && (
                  <a className="boton chico secundario" href={cv.descarga} download={cv.nombre}>Descargar CV</a>
                )}
                <button type="button" className="acento" onClick={() => setAbierta(item)}>
                  Iniciar entrevista
                </button>
              </div>
            </div>
            {item.postulacion.evaluaciones.th?.comentarios && (
              <p className="ayuda" style={{ marginTop: 0 }}>
                <strong>Nota de Talento Humano:</strong> {item.postulacion.evaluaciones.th.comentarios}
              </p>
            )}
            {item.faseAsignada === 'ceo' && item.postulacion.evaluaciones.tecnica?.comentarios && (
              <p className="ayuda" style={{ marginTop: 4 }}>
                <strong>Nota del Jefe Directo:</strong> {item.postulacion.evaluaciones.tecnica.comentarios}
              </p>
            )}
          </div>
        )
      })}

      {completadas.length > 0 && (
        <>
          <h2>Ya evaluadas ({completadas.length})</h2>
          <div className="tarjeta tabla-envoltura">
            <table>
              <thead>
                <tr><th>Candidato</th><th>Cargo</th><th>Tu fase</th><th>Promedio</th><th></th></tr>
              </thead>
              <tbody>
                {completadas.map((item) => (
                  <tr key={`${item.postulacion.id}-${item.faseAsignada}`}>
                    <td><strong>{item.postulacion.nombre}</strong></td>
                    <td>{item.formulario.cargo}</td>
                    <td><span className="estado activo">{ETIQUETA_FASE[item.faseAsignada]}</span></td>
                    <td><InsigniaEstrellas promedio={item.postulacion.puntajePromedio} evaluaciones={item.postulacion.evaluaciones} compacta /></td>
                    <td>
                      <button type="button" className="secundario chico" onClick={() => setAbierta(item)}>
                        Ver / editar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {abierta && (
        <ModalEntrevista
          postulacion={abierta.postulacion}
          formulario={abierta.formulario}
          fase={abierta.faseAsignada}
          onCerrar={() => setAbierta(null)}
          onGuardar={guardar}
        />
      )}
    </>
  )
}
