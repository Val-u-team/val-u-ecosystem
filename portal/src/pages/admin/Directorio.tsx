import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth'
import { antiguedad, descargarCsv, formatoFecha, iniciales, nombreCompleto } from '../../lib/utiles'
import type { Empleado } from '../../types'

export default function Directorio() {
  const { api } = useAuth()
  const navegar = useNavigate()
  const [empleados, setEmpleados] = useState<Empleado[] | null>(null)
  const [error, setError] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [pais, setPais] = useState('')
  const [cargo, setCargo] = useState('')
  const [verBajas, setVerBajas] = useState(false)

  useEffect(() => {
    api.listarEmpleados().then(setEmpleados).catch((e: Error) => setError(e.message))
  }, [api])

  const paises = useMemo(() => [...new Set((empleados ?? []).map((e) => e.pais).filter(Boolean))].sort(), [empleados])
  const cargos = useMemo(() => [...new Set((empleados ?? []).map((e) => e.cargo).filter(Boolean))].sort(), [empleados])

  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return (empleados ?? []).filter((e) =>
      (verBajas || e.activo) &&
      (!pais || e.pais === pais) &&
      (!cargo || e.cargo === cargo) &&
      (!q || [nombreCompleto(e), e.correoCorporativo, e.cargo, e.ciudad].join(' ').toLowerCase().includes(q)),
    )
  }, [empleados, busqueda, pais, cargo, verBajas])

  const exportar = () => {
    const filas = [
      ['Nombres', 'Apellidos', 'CI', 'Cargo', 'Correo corporativo', 'Correo personal', 'Teléfono', 'País', 'Ciudad', 'Ingreso', 'Estado'],
      ...visibles.map((e) => [
        e.nombres, e.apellidos, e.ci, e.cargo, e.correoCorporativo, e.correoPersonal, e.telefono,
        e.pais, e.ciudad, formatoFecha(e.fechaIngreso), e.activo ? 'Activo' : 'Baja',
      ]),
    ]
    descargarCsv('directorio-val-u.csv', filas)
  }

  if (error) return <p className="error">{error}</p>
  if (!empleados) return <p className="suave">Cargando…</p>

  return (
    <>
      <div className="cabecera-pagina">
        <h1>Directorio ({visibles.length})</h1>
        <button className="secundario" onClick={exportar}>Exportar a Excel (CSV)</button>
      </div>

      <div className="tarjeta rejilla-2">
        <div>
          <label htmlFor="buscar">Buscar</label>
          <input id="buscar" type="search" placeholder="Nombre, correo, cargo o ciudad" value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)} />
        </div>
        <div>
          <label htmlFor="pais">País</label>
          <select id="pais" value={pais} onChange={(e) => setPais(e.target.value)}>
            <option value="">Todos</option>
            {paises.map((p) => <option key={p}>{p}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="cargo">Cargo</label>
          <select id="cargo" value={cargo} onChange={(e) => setCargo(e.target.value)}>
            <option value="">Todos</option>
            {cargos.map((c) => <option key={c}>{c}</option>)}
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
            <tr><th>Empleado</th><th>Cargo</th><th>Ubicación</th><th>Antigüedad</th><th>Estado</th></tr>
          </thead>
          <tbody>
            {visibles.map((e) => (
              <tr key={e.id} className="clicable" tabIndex={0}
                onClick={() => navegar(`/empleado/${e.id}`)}
                onKeyDown={(ev) => { if (ev.key === 'Enter') navegar(`/empleado/${e.id}`) }}>
                <td>
                  <div className="persona">
                    <span className="avatar">{iniciales(e)}</span>
                    <div>
                      <strong>{nombreCompleto(e)}</strong>
                      <div className="ayuda">{e.correoCorporativo}</div>
                    </div>
                  </div>
                </td>
                <td>{e.cargo}</td>
                <td>{[e.ciudad, e.pais].filter(Boolean).join(', ') || <span className="suave">Pendiente</span>}</td>
                <td>{antiguedad(e.fechaIngreso)}</td>
                <td>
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
