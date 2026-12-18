import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../auth'
import { InsigniaEstrellas } from '../../components/Estrellas'
import { PREGUNTAS_LISTA } from '../../lib/campos'
import { ETIQUETA_FASE } from '../../lib/reclutamiento'
import { MESES, antiguedad, diaDeNacimiento, mesDeNacimiento, nombreCompleto } from '../../lib/utiles'
import type { Empleado, EntrevistaAsignada, Preferencias } from '../../types'

interface Registro { empleado: Empleado; preferencias: Preferencias }

function contar(valores: string[]): [string, number][] {
  const mapa = new Map<string, { texto: string; n: number }>()
  for (const v of valores) {
    const clave = v.trim().toLowerCase()
    const previo = mapa.get(clave)
    if (previo) previo.n += 1
    else mapa.set(clave, { texto: v.trim(), n: 1 })
  }
  return [...mapa.values()].sort((a, b) => b.n - a.n || a.texto.localeCompare(b.texto)).map((x) => [x.texto, x.n])
}

function Barras({ datos, maximo }: { datos: [string, number][]; maximo: number }) {
  return (
    <>
      {datos.map(([texto, n]) => (
        <div className="barra-dato" key={texto}>
          <span>{texto}</span>
          <div className="pista"><div className="relleno" style={{ width: `${(n / maximo) * 100}%` }} /></div>
          <strong>{n}</strong>
        </div>
      ))}
    </>
  )
}

export default function Dashboard() {
  const { api } = useAuth()
  const [registros, setRegistros] = useState<Registro[] | null>(null)
  const [todos, setTodos] = useState<Empleado[]>([])
  const [entrevistas, setEntrevistas] = useState<EntrevistaAsignada[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    Promise.all([
      api.todasPreferencias(),
      api.listarEmpleados(),
      api.misEntrevistasAsignadas().catch(() => []),
    ])
      .then(([r, e, ent]) => { setRegistros(r); setTodos(e.filter((x) => x.activo)); setEntrevistas(ent) })
      .catch((e: Error) => setError(e.message))
  }, [api])

  const resumen = useMemo(() => {
    if (!registros) return null
    const mesActual = new Date().getMonth() + 1
    const cumples = todos
      .filter((e) => mesDeNacimiento(e.fechaNacimiento) === mesActual)
      .sort((a, b) => diaDeNacimiento(a.fechaNacimiento) - diaDeNacimiento(b.fechaNacimiento))
    const felicitar = new Set(registros.filter((r) => r.preferencias.felicitarCumpleanos).map((r) => r.empleado.id))
    const porPais = contar(todos.map((e) => e.pais).filter(Boolean))
    const alergias = registros.filter((r) => r.preferencias.alergiasODisgustos.trim())
    const sinResponder = todos.filter((e) => !registros.some((r) => r.empleado.id === e.id))
    const antiguo = [...todos].sort((a, b) => a.fechaIngreso.localeCompare(b.fechaIngreso))[0]
    return { mesActual, cumples, felicitar, porPais, alergias, sinResponder, antiguo }
  }, [registros, todos])

  if (error) return <p className="error">{error}</p>
  if (!registros || !resumen) return <p className="suave">Cargando…</p>

  const pendientesEntrevista = entrevistas.filter((x) => !x.yaEvaluada)

  return (
    <>
      <h1>Dashboard de equipo</h1>

      {pendientesEntrevista.length > 0 && (
        <div className="tarjeta aviso-entrevistas">
          <div className="cabecera-pagina" style={{ marginBottom: 8 }}>
            <div>
              <h2 style={{ marginBottom: 2 }}>
                Entrevistas asignadas por Talento Humano ({pendientesEntrevista.length})
              </h2>
              <div className="suave">Tienes candidatos listos para tu evaluación en reclutamiento.</div>
            </div>
            <Link className="boton acento chico" to="/entrevistas">Ir a mis entrevistas</Link>
          </div>
          {pendientesEntrevista.slice(0, 4).map((item) => (
            <div className="dato-pago" key={`${item.postulacion.id}-${item.faseAsignada}`}>
              <div>
                <strong>{item.postulacion.nombre}</strong> · <span className="suave">{item.formulario.cargo}</span>
                <div className="ayuda" style={{ marginTop: 0 }}>{ETIQUETA_FASE[item.faseAsignada]}</div>
              </div>
              <InsigniaEstrellas promedio={item.postulacion.puntajePromedio} evaluaciones={item.postulacion.evaluaciones} compacta />
            </div>
          ))}
        </div>
      )}

      <div className="rejilla">
        <div className="tarjeta">
          <div className="cifra">{todos.length}</div>
          <div className="suave">empleados activos</div>
        </div>
        <div className="tarjeta">
          <div className="cifra">{registros.length}/{todos.length}</div>
          <div className="suave">cuestionarios respondidos</div>
          {resumen.sinResponder.length > 0 && (
            <p className="ayuda">Faltan: {resumen.sinResponder.map(nombreCompleto).join(', ')}</p>
          )}
        </div>
        <div className="tarjeta">
          <div className="cifra">{resumen.antiguo ? antiguedad(resumen.antiguo.fechaIngreso) : '—'}</div>
          <div className="suave">antigüedad mayor{resumen.antiguo && ` (${nombreCompleto(resumen.antiguo)})`}</div>
        </div>
      </div>

      <div className="rejilla">
        <div className="tarjeta">
          <h2>Cumpleaños de {MESES[resumen.mesActual - 1]}</h2>
          {resumen.cumples.length === 0 ? <p className="suave">Ninguno este mes.</p> : resumen.cumples.map((e) => (
            <div className="dato" key={e.id}>
              <div className="valor">
                <strong>{diaDeNacimiento(e.fechaNacimiento)}</strong> · {nombreCompleto(e)}{' '}
                <span className={resumen.felicitar.has(e.id) ? 'estado activo' : 'estado baja'}>
                  {resumen.felicitar.has(e.id) ? 'Quiere felicitación' : 'Prefiere no ser felicitado'}
                </span>
              </div>
            </div>
          ))}
        </div>
        <div className="tarjeta">
          <h2>Equipo por país</h2>
          <Barras datos={resumen.porPais} maximo={Math.max(...resumen.porPais.map((x) => x[1]), 1)} />
        </div>
        <div className="tarjeta">
          <h2>Alergias y disgustos</h2>
          {resumen.alergias.length === 0 ? <p className="suave">Nadie ha indicado alergias.</p> : resumen.alergias.map((r) => (
            <div className="dato" key={r.empleado.id}>
              <div className="etiqueta">{nombreCompleto(r.empleado)}</div>
              <div className="valor">{r.preferencias.alergiasODisgustos}</div>
            </div>
          ))}
        </div>
      </div>

      <h2>Respuestas del cuestionario</h2>
      <p className="suave">Las respuestas iguales se agrupan sin distinguir mayúsculas. Se muestran las 8 más frecuentes.</p>
      <div className="rejilla">
        {PREGUNTAS_LISTA.map((q) => {
          const conteo = contar(registros.flatMap((r) => r.preferencias[q.clave] as string[]))
          return (
            <div className="tarjeta" key={q.clave}>
              <h3>{q.texto}</h3>
              <Barras datos={conteo.slice(0, 8)} maximo={conteo[0]?.[1] ?? 1} />
            </div>
          )
        })}
      </div>
      <p className="ayuda">¿Quieres otro tipo de gráfico o cruzar datos (por país, por antigüedad)? Lo ajustamos sobre la marcha. <Link to="/directorio">Ir al directorio</Link></p>
    </>
  )
}
