import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useAuth } from './auth'
import Layout from './components/Layout'
import Login from './pages/Login'
import NuevaClave from './pages/NuevaClave'
import PrimerIngreso from './pages/PrimerIngreso'
import MiPerfil from './pages/MiPerfil'
import MisPreferencias from './pages/MisPreferencias'
import Directorio from './pages/admin/Directorio'
import Ficha from './pages/admin/Ficha'
import Solicitudes from './pages/admin/Solicitudes'
import NuevoEmpleado from './pages/admin/NuevoEmpleado'
import Dashboard from './pages/admin/Dashboard'

function Protegida({ children, soloAdmin = false }: { children: ReactNode; soloAdmin?: boolean }) {
  const { usuario } = useAuth()
  if (!usuario) return <Navigate to="/entrar" replace />
  if (!usuario.perfilCompleto) return <Navigate to="/primer-ingreso" replace />
  if (soloAdmin && usuario.rol !== 'admin') return <Navigate to="/perfil" replace />
  return <>{children}</>
}

function Inicio() {
  const { usuario } = useAuth()
  if (!usuario) return <Navigate to="/entrar" replace />
  if (!usuario.perfilCompleto) return <Navigate to="/primer-ingreso" replace />
  return <Navigate to={usuario.rol === 'admin' ? '/directorio' : '/perfil'} replace />
}

export default function App() {
  const { usuario, cargando } = useAuth()
  if (cargando) return <p className="pagina suave">Cargando…</p>

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Inicio />} />
        <Route path="/entrar" element={usuario ? <Navigate to="/" replace /> : <Login />} />
        <Route path="/nueva-clave" element={usuario ? <NuevaClave /> : <Navigate to="/entrar" replace />} />
        <Route path="/primer-ingreso" element={
          !usuario ? <Navigate to="/entrar" replace />
            : usuario.perfilCompleto ? <Navigate to="/" replace /> : <PrimerIngreso />
        } />
        <Route element={<Protegida><Layout /></Protegida>}>
          <Route path="/perfil" element={<MiPerfil />} />
          <Route path="/preferencias" element={<MisPreferencias />} />
          <Route path="/directorio" element={<Protegida soloAdmin><Directorio /></Protegida>} />
          <Route path="/empleado/:id" element={<Protegida soloAdmin><Ficha /></Protegida>} />
          <Route path="/solicitudes" element={<Protegida soloAdmin><Solicitudes /></Protegida>} />
          <Route path="/nuevo-empleado" element={<Protegida soloAdmin><NuevoEmpleado /></Protegida>} />
          <Route path="/dashboard" element={<Protegida soloAdmin><Dashboard /></Protegida>} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
