import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth'
import { antiguedad, descargarCsv, formatoFecha, iniciales, nombreCompleto } from '../../lib/utiles'
import type { Empleado } from '../../types'

export default function Directorio() {
  const { api } = useAuth()
  const navegar = useNavigate()
  const [empleados, setEmpleados] = useState<Empleado[] | null>(null)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [pais, setPais] = useState('')
  const [departamento, setDepartamento] = useState('')
  const [verBajas, setVerBajas] = useState(false)
  const [verDepts, setVerDepts] = useState(false)
  const [ocupadoDept, setOcupadoDept] = useState<string | null>(null)

  const cargar = useCallback(async () => {
    try { setEmpleados(await api.listarEmpleados()) }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo cargar el directorio') }
  }, [api])

  useEffect(() => { void cargar() }, [cargar])

  const activos = useMemo(() => (empleados ?? []).filter((e) => e.activo), [empleados])
  const paises = useMemo(() => [...new Set((empleados ?? []).map((e) => e.pais).filter(Boolean))].sort(), [empleados])
  const departamentos = useMemo(
    () => [...new Set((empleados ?? []).map((e) => e.departamento).filter(Boolean))].sort(),
    [empleados],
  )

  const resumenDepartamentos = useMemo(() => {
    return departamentos.map((dep) => {
      const miembros = activos.filter((e) => e.departamento === dep)
      const conteo = new Map<string, number>()
      for (const m of miembros) {
        if (m.supervisorId) conteo.set(m.supervisorId, (conteo.get(m.supervisorId) ?? 0) + 1)
      }
      let principal = ''
      let max = 0
      for (const [sup, c] of conteo) {
        if (c > max) { principal = sup; max = c }
      }
      return { dep, miembros, responsableId: principal }
    })
  }, [activos, departamentos])

  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return (empleados ?? []).filter((e) =>
      (verBajas || e.activo) &&
      (!pais || e.pais === pais) &&
      (!departamento || e.departamento === departamento) &&
      (!q || [nombreCompleto(e), e.correoCorporativo, e.cargo, e.departamento, e.ciudad].join(' ').toLowerCase().includes(q)),
    )
  }, [empleados, busqueda, pais, departamento, verBajas])

  const cambiarResponsable = async (dep: string, supervisorId: string) => {
    setError(''); setAviso(''); setOcupadoDept(dep)
    try {
      const n = await api.asignarResponsableDepartamento(dep, supervisorId)
      const sup = activos.find((x) => x.id === supervisorId)
      setAviso(
        sup
          ? `${nombreCompleto(sup)} quedó asignado/a como responsable de ${dep} (${n} ${n === 1 ? 'persona' : 'personas'}).`
          : `Se quitó el responsable directo de ${dep} (${n} ${n === 1 ? 'persona' : 'personas'}).`,
      )
      await cargar()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar el responsable')
    } finally {
      setOcupadoDept(null)
    }
  }

  const exportar = () => {
    const filas = [
      ['Nombres', 'Apellidos', 'CI', 'Cargo', 'Departamento', 'Correo corporativo', 'Correo personal', 'Teléfono', 'País', 'Ciudad', 'Ingreso', 'Estado'],
      ...visibles.map((e) => [
        e.nombres, e.apellidos, e.ci, e.cargo, e.departamento, e.correoCorporativo, e.correoPersonal, e.telefono,
        e.pais, e.ciudad, formatoFecha(e.fechaIngreso), e.activo ? 'Activo' : 'Baja',
      ]),
    ]
    descargarCsv('directorio-val-u.csv', filas)
  }

  if (error && !empleados) return <p className="error">{error}</p>
  if (!empleados) return <p className="suave">Cargando…</p>

  const nombrePorId = (id: string) => {
    const e = empleados.find((x) => x.id === id)
    return e ? nombreCompleto(e) : ''
  }

  return (
    <>
      <div className="cabecera-pagina">
        <h1>Directorio ({visibles.length})</h1>
        <div className="acciones">
          {departamentos.length > 0 && (
            <button type="button" className="secundario" onClick={() => setVerDepts((v) => !v)}>
              {verDepts ? 'Ocultar departamentos' : 'Departamentos y responsables'}
            </button>
          )}
          <button className="secundario" onClick={exportar}>Exportar a Excel (CSV)</button>
        </div>
      </div>

      {error && <p className="error" role="alert">{error}</p>}
      {aviso && <p className="exito" role="status">{aviso}</p>}

      {verDepts && resumenDepartamentos.length > 0 && (
        <div className="tarjeta">
          <h2>Departamentos y responsables</h2>
          <p className="suave">
            Reasigna en un clic quién supervisa cada departamento (actualiza el supervisor directo de sus integrantes activos).
          </p>
          <div className="tabla-envoltura">
            <table>
              <thead>
                <tr><th>Departamento</th><th>Equipo</th><th>Responsable actual</th></tr>
              </thead>
              <tbody>
                {resumenDepartamentos.map(({ dep, miembros, responsableId }) => (
                  <tr key={dep}>
                    <td><strong>{dep}</strong></td>
                    <td>{miembros.length} {miembros.length === 1 ? 'persona' : 'personas'}</td>
                    <td>
                      <select
                        aria-label={`Responsable de ${dep}`}
                        disabled={ocupadoDept === dep}
                        value={responsableId}
                        onChange={(e) => void cambiarResponsable(dep, e.target.value)}
                      >
                        <option value="">Sin responsable directo (lo ven administradoras)</option>
                        {activos.map((a) => (
                          <option key={a.id} value={a.id}>{nombreCompleto(a)} — {a.cargo}</option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="tarjeta rejilla-2">
        <div>
          <label htmlFor="buscar">Buscar</label>
          <input id="buscar" type="search" placeholder="Nombre, correo, cargo, departamento o ciudad" value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)} />
        </div>
        <div>
          <label htmlFor="dept">Departamento</label>
          <select id="dept" value={departamento} onChange={(e) => setDepartamento(e.target.value)}>
            <option value="">Todos</option>
            {departamentos.map((d) => <option key={d}>{d}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="pais">País</label>
          <select id="pais" value={pais} onChange={(e) => setPais(e.target.value)}>
            <option value="">Todos</option>
            {paises.map((p) => <option key={p}>{p}</option>)}
          </select>
        </div>
        <div style={{ alignSelf: 'end' }}>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 400 }}>
            <input type="checkbox" style={{ width: 'auto' }} checked={verBajas} onChange={(e) => setVerBajas(e.target.checked)} />
            Mostrar empleados dados de baja
          </label>
        </div>
      </div>

      <div className="tarjeta tabla-envoltura">
        <table>
          <thead>
            <tr><th>Empleado</th><th>Cargo / Departamento</th><th>Supervisor</th><th>Antigüedad</th><th>Estado</th></tr>
          </thead>
          <tbody>
            {visibles.map((e) => (
              <tr key={e.id} className="clicable" tabIndex={0}
                onClick={() => navegar(`/empleado/${e.id}`)}
                onKeyDown={(ev) => { if (ev.key === 'Enter') navegar(`/empleado/${e.id}`) }}>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <div className="persona">
                    <span className="avatar">{iniciales(e)}</span>
                    <div>
                      <strong>{nombreCompleto(e)}</strong>
                      <div className="ayuda">{e.correoCorporativo}</div>
                    </div>
                  </div>
                </td>
                <td>
                  {e.cargo}
                  {e.departamento && <div className="ayuda">{e.departamento}</div>}
                </td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  {e.supervisorId ? nombrePorId(e.supervisorId) : <span className="suave">—</span>}
                </td>
                <td style={{ whiteSpace: 'nowrap' }}>{antiguedad(e.fechaIngreso)}</td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  {!e.activo
                    ? <span className="estado baja">Baja</span>
                    : e.perfilCompleto
                      ? <span className="estado activo">Activo</span>
                      : <span className="estado pendiente">Por completar</span>}
                </td>
              </tr>
            ))}
            {visibles.length === 0 && <tr><td colSpan={5} className="suave">No hay empleados con esos filtros.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  )
}
