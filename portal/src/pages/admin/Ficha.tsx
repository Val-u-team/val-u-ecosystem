import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../../auth'
import { Dato } from '../MiPerfil'
import { CAMPOS_SOLICITABLES, PREGUNTAS_LISTA, PREGUNTAS_TEXTO, valorActual } from '../../lib/campos'
import Avatar from '../../components/Avatar'
import { antiguedad, formatoFecha, nombreCompleto } from '../../lib/utiles'
import type { Compensacion, Empleado, FichaAdmin } from '../../types'

function Documento({ titulo, vacio, ver, descarga, archivo }: {
  titulo: string; vacio: string; ver: string | null; descarga: string | null; archivo: string
}) {
  return (
    <div>
      <h3>{titulo}</h3>
      {ver ? (
        <>
          <a href={ver} target="_blank" rel="noreferrer">
            <img src={ver} alt={titulo} style={{ maxWidth: 280, width: '100%', borderRadius: 10, display: 'block', marginBottom: 10 }} />
          </a>
          {descarga && <a className="boton chico secundario" href={descarga} download={archivo}>Descargar</a>}
        </>
      ) : <p className="suave">{vacio}</p>}
    </div>
  )
}

const COMP_VACIA: Compensacion = { tipo: 'mensual', monto: 0, moneda: 'USD', rsu: '' }

export default function Ficha() {
  const { id = '' } = useParams()
  const { api, usuario } = useAuth()
  const [ficha, setFicha] = useState<FichaAdmin | null>(null)
  const [error, setError] = useState('')
  const [mensaje, setMensaje] = useState('')
  const [datos, setDatos] = useState<Empleado | null>(null)
  const [comp, setComp] = useState<Compensacion>(COMP_VACIA)
  const [personas, setPersonas] = useState<Empleado[]>([])

  const cargar = useCallback(async () => {
    try {
      const f = await api.ficha(id)
      setFicha(f); setDatos(f.empleado); setComp(f.compensacion ?? COMP_VACIA)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar la ficha')
    }
  }, [api, id])

  useEffect(() => { void cargar() }, [cargar])
  useEffect(() => { api.listarEmpleados().then(setPersonas).catch(() => setPersonas([])) }, [api])

  if (error && !ficha) return <p className="error">{error}</p>
  if (!ficha || !datos) return <p className="suave">Cargando…</p>

  const { empleado: e, financieros: f, preferencias: p } = ficha
  const esYo = usuario?.id === e.id

  const ejecutar = async (tarea: () => Promise<void>, ok: string) => {
    setError(''); setMensaje('')
    try { await tarea(); setMensaje(ok); await cargar() }
    catch (err) { setError(err instanceof Error ? err.message : 'No se pudo completar la acción') }
  }

  const guardarDatos = (ev: FormEvent) => {
    ev.preventDefault()
    void ejecutar(() => api.editarEmpleado(e.id, {
      nombres: datos.nombres, apellidos: datos.apellidos, cargo: datos.cargo,
      departamento: datos.departamento, fechaIngreso: datos.fechaIngreso, pais: datos.pais,
      ciudad: datos.ciudad, telefono: datos.telefono, rol: datos.rol, supervisorId: datos.supervisorId,
    }), 'Datos guardados.')
  }

  const guardarComp = (ev: FormEvent) => {
    ev.preventDefault()
    void ejecutar(() => api.guardarCompensacion(e.id, { ...comp, monto: Number(comp.monto) }), 'Compensación guardada.')
  }

  const cambiarActivo = () => {
    const pregunta = e.activo
      ? `¿Dar de baja a ${nombreCompleto(e)}? Perderá el acceso, pero sus datos se conservan.`
      : `¿Reactivar a ${nombreCompleto(e)}?`
    if (window.confirm(pregunta)) void ejecutar(() => api.cambiarActivo(e.id, !e.activo), e.activo ? 'Empleado dado de baja.' : 'Empleado reactivado.')
  }

  const poner = (k: keyof Empleado, v: string) => setDatos({ ...datos, [k]: v })

  return (
    <>
      <p><Link to="/directorio">← Volver al directorio</Link></p>
      <div className="cabecera-pagina">
        <div className="persona">
          <Avatar empleado={e} url={ficha.fotoUrl} grande />
          <div>
            <h1>{nombreCompleto(e)}</h1>
            <div className="suave">
              {e.cargo} · {antiguedad(e.fechaIngreso)} en Val-u{' '}
              <span className={`estado ${e.activo ? 'activo' : 'baja'}`}>{e.activo ? 'Activo' : 'Baja'}</span>
            </div>
            {ficha.fotoDescargaUrl && (
              <a className="boton chico secundario" style={{ marginTop: 8 }} href={ficha.fotoDescargaUrl}
                download={`foto-${e.nombres}-${e.apellidos}.jpg`}>Descargar foto de perfil</a>
            )}
          </div>
        </div>
        {!esYo && (
          <button className={e.activo ? 'peligro' : ''} onClick={cambiarActivo}>
            {e.activo ? 'Dar de baja' : 'Reactivar'}
          </button>
        )}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {mensaje && <p className="exito" role="status">{mensaje}</p>}

      <div className="tarjeta">
        <h2>Datos del empleado</h2>
        <div className="rejilla-datos">
          <Dato etiqueta="Correo corporativo" valor={e.correoCorporativo} />
          <Dato etiqueta="Fecha de ingreso" valor={formatoFecha(e.fechaIngreso)} />
          {CAMPOS_SOLICITABLES.map((c) => {
            const v = valorActual(c.clave, e, f)
            return <Dato key={c.clave} etiqueta={c.etiqueta} valor={c.clave === 'fechaNacimiento' ? formatoFecha(v) : v} />
          })}
        </div>
        <div className="rejilla">
          <Documento titulo="Foto de la cédula" vacio="No hay foto de cédula cargada."
            ver={ficha.cedulaUrl} descarga={ficha.cedulaDescargaUrl} archivo={`cedula-${e.nombres}-${e.apellidos}`} />
          <Documento titulo="Foto del RIF" vacio="No hay foto del RIF cargada."
            ver={ficha.rifUrl} descarga={ficha.rifDescargaUrl} archivo={`rif-${e.nombres}-${e.apellidos}`} />
        </div>
      </div>

      <form className="tarjeta" onSubmit={guardarDatos}>
        <h2>Editar ficha</h2>
        <div className="rejilla-2">
          <div className="campo"><label htmlFor="n">Nombres</label>
            <input id="n" required value={datos.nombres} onChange={(ev) => poner('nombres', ev.target.value)} /></div>
          <div className="campo"><label htmlFor="a">Apellidos</label>
            <input id="a" required value={datos.apellidos} onChange={(ev) => poner('apellidos', ev.target.value)} /></div>
          <div className="campo"><label htmlFor="c">Cargo</label>
            <input id="c" required value={datos.cargo} onChange={(ev) => poner('cargo', ev.target.value)} /></div>
          <div className="campo"><label htmlFor="dep">Departamento</label>
            <input id="dep" placeholder="Ej.: Producto y UX, Data / Tech, Profesores…" value={datos.departamento} onChange={(ev) => poner('departamento', ev.target.value)} /></div>
          <div className="campo"><label htmlFor="fi">Fecha de ingreso</label>
            <input id="fi" type="date" required value={datos.fechaIngreso} onChange={(ev) => poner('fechaIngreso', ev.target.value)} /></div>
          <div className="campo"><label htmlFor="t">Teléfono</label>
            <input id="t" value={datos.telefono} onChange={(ev) => poner('telefono', ev.target.value)} /></div>
          <div className="campo"><label htmlFor="p">País</label>
            <input id="p" value={datos.pais} onChange={(ev) => poner('pais', ev.target.value)} /></div>
          <div className="campo"><label htmlFor="ci">Ciudad</label>
            <input id="ci" value={datos.ciudad} onChange={(ev) => poner('ciudad', ev.target.value)} /></div>
          <div className="campo"><label htmlFor="r">Rol</label>
            <select id="r" value={datos.rol} disabled={esYo} onChange={(ev) => poner('rol', ev.target.value)}>
              <option value="empleado">Empleado</option>
              <option value="admin">Administrador</option>
            </select></div>
          <div className="campo"><label htmlFor="sup">Supervisor (aprueba sus vacaciones)</label>
            <select id="sup" value={datos.supervisorId} onChange={(ev) => poner('supervisorId', ev.target.value)}>
              <option value="">Sin supervisor (lo aprueba un administrador)</option>
              {personas.filter((p) => p.id !== e.id && p.activo).map((p) => (
                <option key={p.id} value={p.id}>{nombreCompleto(p)}</option>
              ))}
            </select></div>
        </div>
        <button type="submit">Guardar ficha</button>
      </form>

      <form className="tarjeta" onSubmit={guardarComp}>
        <h2>Compensación</h2>
        <p className="ayuda">Solo la ven los administradores. El empleado no tiene acceso a estos datos.</p>
        <div className="rejilla-2">
          <div className="campo"><label htmlFor="tipo">Tipo</label>
            <select id="tipo" value={comp.tipo} onChange={(ev) => setComp({ ...comp, tipo: ev.target.value as Compensacion['tipo'] })}>
              <option value="mensual">Mensual</option>
              <option value="por_hora">Por hora</option>
            </select></div>
          <div className="campo"><label htmlFor="monto">Monto</label>
            <input id="monto" type="number" min="0" step="0.01" value={comp.monto}
              onChange={(ev) => setComp({ ...comp, monto: Number(ev.target.value) })} /></div>
          <div className="campo"><label htmlFor="mon">Moneda</label>
            <input id="mon" value={comp.moneda} onChange={(ev) => setComp({ ...comp, moneda: ev.target.value })} /></div>
          <div className="campo"><label htmlFor="rsu">RSU</label>
            <input id="rsu" value={comp.rsu} onChange={(ev) => setComp({ ...comp, rsu: ev.target.value })} /></div>
        </div>
        <button type="submit">Guardar compensación</button>
      </form>

      <div className="tarjeta">
        <h2>Preferencias laborales</h2>
        {!p.completada ? <p className="suave">Aún no ha respondido el cuestionario.</p> : (
          <>
            <Dato etiqueta="Por qué trabaja en Val-u" valor={p.razonTrabajar} />
            {PREGUNTAS_LISTA.map((q) => (
              <div className="dato" key={q.clave}>
                <div className="etiqueta">{q.texto}</div>
                <div>{(p[q.clave] as string[]).map((v) => <span className="chip" key={v}>{v}</span>)}</div>
              </div>
            ))}
            <div className="rejilla-2">
              {PREGUNTAS_TEXTO.map((q) => <Dato key={q.clave} etiqueta={q.texto} valor={p[q.clave] as string} />)}
              <Dato etiqueta="¿Quiere que lo feliciten en su cumpleaños?" valor={p.felicitarCumpleanos ? 'Sí' : 'No'} />
            </div>
          </>
        )}
      </div>
    </>
  )
}
