import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth'

export default function Layout() {
  const { api, usuario, salir } = useAuth()
  const { pathname } = useLocation()
  const [pendientes, setPendientes] = useState(0)
  const [veEquipo, setVeEquipo] = useState(false)
  const [vacacionesPendientes, setVacacionesPendientes] = useState(0)
  const esAdmin = usuario?.rol === 'admin'
  const usuarioId = usuario?.id

  // Los contadores se vuelven a pedir al cambiar de pantalla, para que reflejen lo recién resuelto.
  useEffect(() => {
    if (!esAdmin) return
    api.solicitudesPendientes().then((s) => setPendientes(s.length)).catch(() => setPendientes(0))
  }, [api, esAdmin, pathname])

  useEffect(() => {
    let vigente = true
    ;(async () => {
      const miembros = esAdmin ? [] : await api.miEquipo()
      const supervisa = esAdmin || miembros.length > 0
      const lista = supervisa ? await api.vacacionesDelEquipo() : []
      if (!vigente) return
      setVeEquipo(supervisa)
      setVacacionesPendientes(lista.filter((s) => s.estado === 'pendiente' && s.empleadoId !== usuarioId).length)
    })().catch(() => { if (vigente) { setVeEquipo(false); setVacacionesPendientes(0) } })
    return () => { vigente = false }
  }, [api, esAdmin, usuarioId, pathname])

  if (!usuario) return null

  return (
    <>
      {api.modo === 'demo' && (
        <div className="aviso-demo">
          Modo demostración: datos ficticios guardados solo en este navegador.
        </div>
      )}
      <header className="barra">
        <div className="barra-interior">
          <img src="/logo-blanco.webp" alt="Val-u" />
          <nav aria-label="Principal">
            {esAdmin && (
              <>
                <NavLink to="/directorio">Directorio</NavLink>
                <NavLink to="/solicitudes">
                  Solicitudes
                  {pendientes > 0 && <span className="insignia-contador">{pendientes}</span>}
                </NavLink>
                <NavLink to="/dashboard">Dashboard</NavLink>
                <NavLink to="/reclutamiento">Reclutamiento</NavLink>
                <NavLink to="/pagos">Pagos</NavLink>
                <NavLink to="/nuevo-empleado">Nuevo empleado</NavLink>
              </>
            )}
            <NavLink to="/perfil">Mi perfil</NavLink>
            <NavLink to="/preferencias">Mis preferencias</NavLink>
            <NavLink to="/vacaciones">Vacaciones</NavLink>
            <NavLink to="/mis-pagos">Mis pagos</NavLink>
            {veEquipo && (
              <NavLink to="/equipo">
                Equipo
                {vacacionesPendientes > 0 && <span className="insignia-contador">{vacacionesPendientes}</span>}
              </NavLink>
            )}
          </nav>
          <div className="usuario">
            <span>{usuario.nombres}</span>
            <button className="chico acento" onClick={() => void salir()}>Cerrar sesión</button>
          </div>
        </div>
      </header>
      <main className="pagina">
        <Outlet />
      </main>
      <footer className="pie"><a href="/privacidad">Política de privacidad</a></footer>
    </>
  )
}
