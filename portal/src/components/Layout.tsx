import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth'
import MenuDesplegable from './MenuDesplegable'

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
      setVacacionesPendientes(lista.filter((s) => (s.estado === 'pendiente' || s.estado === 'contraoferta_pendiente') && s.empleadoId !== usuarioId).length)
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
            {esAdmin ? (
              <>
                <NavLink to="/directorio">Directorio</NavLink>
                <NavLink to="/dashboard">Dashboard</NavLink>
                <MenuDesplegable titulo="Equipo" contador={pendientes + vacacionesPendientes} items={[
                  { a: '/solicitudes', texto: 'Solicitudes de cambio', contador: pendientes },
                  { a: '/equipo', texto: 'Vacaciones del equipo', contador: vacacionesPendientes },
                  { a: '/reclutamiento', texto: 'Reclutamiento' },
                  { a: '/pagos', texto: 'Pagos' },
                  { a: '/nuevo-empleado', texto: 'Nuevo empleado' },
                ]} />
                <MenuDesplegable titulo="Mi espacio" items={[
                  { a: '/perfil', texto: 'Mi perfil' },
                  { a: '/preferencias', texto: 'Mis preferencias' },
                  { a: '/vacaciones', texto: 'Mis vacaciones' },
                  { a: '/mis-pagos', texto: 'Mis pagos' },
                ]} />
              </>
            ) : (
              <>
                <NavLink to="/perfil">Mi perfil</NavLink>
                <NavLink to="/preferencias">Mis preferencias</NavLink>
                <NavLink to="/vacaciones">Mis vacaciones</NavLink>
                <NavLink to="/mis-pagos">Mis pagos</NavLink>
                {veEquipo && (
                  <NavLink to="/equipo">
                    Mi equipo
                    {vacacionesPendientes > 0 && <span className="insignia-contador">{vacacionesPendientes}</span>}
                  </NavLink>
                )}
              </>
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
