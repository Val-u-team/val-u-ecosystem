import { useEffect, useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../auth'

export default function Layout() {
  const { api, usuario, salir } = useAuth()
  const [pendientes, setPendientes] = useState(0)
  const esAdmin = usuario?.rol === 'admin'

  useEffect(() => {
    if (!esAdmin) return
    api.solicitudesPendientes().then((s) => setPendientes(s.length)).catch(() => setPendientes(0))
  }, [api, esAdmin])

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
          <img src="/logo-blanco.png" alt="Val-u" />
          <nav aria-label="Principal">
            {esAdmin && (
              <>
                <NavLink to="/directorio">Directorio</NavLink>
                <NavLink to="/solicitudes">
                  Solicitudes
                  {pendientes > 0 && <span className="insignia-contador">{pendientes}</span>}
                </NavLink>
                <NavLink to="/dashboard">Dashboard</NavLink>
                <NavLink to="/nuevo-empleado">Nuevo empleado</NavLink>
              </>
            )}
            <NavLink to="/perfil">Mi perfil</NavLink>
            <NavLink to="/preferencias">Mis preferencias</NavLink>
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
    </>
  )
}
