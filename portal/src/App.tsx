import { lazy, Suspense } from 'react'
import type { ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth'
import Layout from './components/Layout'
import Login from './pages/Login'

// Cada pantalla se descarga solo cuando se visita: quien no es administrador nunca baja los paneles de admin.
const NuevaClave = lazy(() => import('./pages/NuevaClave'))
const PrimerIngreso = lazy(() => import('./pages/PrimerIngreso'))
const MiPerfil = lazy(() => import('./pages/MiPerfil'))
const MisPreferencias = lazy(() => import('./pages/MisPreferencias'))
const Vacaciones = lazy(() => import('./pages/Vacaciones'))
const Equipo = lazy(() => import('./pages/Equipo'))
const EntrevistasAsignadas = lazy(() => import('./pages/EntrevistasAsignadas'))
const MisPagos = lazy(() => import('./pages/MisPagos'))
const Pagos = lazy(() => import('./pages/admin/Pagos'))
const Postular = lazy(() => import('./pages/Postular'))
const Privacidad = lazy(() => import('./pages/Privacidad'))
const Reclutamiento = lazy(() => import('./pages/admin/Reclutamiento'))
const PlantillasTecnicas = lazy(() => import('./pages/admin/PlantillasTecnicas'))
const EditorFormulario = lazy(() => import('./pages/admin/EditorFormulario'))
const Postulaciones = lazy(() => import('./pages/admin/Postulaciones'))
const Directorio = lazy(() => import('./pages/admin/Directorio'))
const Ficha = lazy(() => import('./pages/admin/Ficha'))
const Solicitudes = lazy(() => import('./pages/admin/Solicitudes'))
const NuevoEmpleado = lazy(() => import('./pages/admin/NuevoEmpleado'))
const Dashboard = lazy(() => import('./pages/admin/Dashboard'))

function Protegida({ children, soloAdmin = false }: { children: ReactNode; soloAdmin?: boolean }) {
  const { usuario } = useAuth()
  if (!usuario) return <Navigate to="/entrar" replace />
  if (usuario.debeCambiarClave) return <Navigate to="/nueva-clave" replace />
  if (!usuario.perfilCompleto) return <Navigate to="/primer-ingreso" replace />
  if (!usuario.preferenciasCompletadas) return <Navigate to="/encuesta-inicial" replace />
  if (soloAdmin && usuario.rol !== 'admin') return <Navigate to="/perfil" replace />
  return <>{children}</>
}

function Inicio() {
  const { usuario } = useAuth()
  if (!usuario) return <Navigate to="/entrar" replace />
  if (usuario.debeCambiarClave) return <Navigate to="/nueva-clave" replace />
  if (!usuario.perfilCompleto) return <Navigate to="/primer-ingreso" replace />
  if (!usuario.preferenciasCompletadas) return <Navigate to="/encuesta-inicial" replace />
  return <Navigate to={usuario.rol === 'admin' ? '/directorio' : '/perfil'} replace />
}

export default function App() {
  const { usuario, cargando } = useAuth()
  if (cargando) return <p className="pagina suave">Cargando…</p>

  return (
    <BrowserRouter>
      <Suspense fallback={<p className="pagina suave">Cargando…</p>}>
        <Routes>
          <Route path="/" element={<Inicio />} />
          <Route path="/postular/:slug" element={<Postular />} />
          <Route path="/privacidad" element={<Privacidad />} />
          <Route path="/entrar" element={usuario ? <Navigate to="/" replace /> : <Login />} />
          <Route path="/nueva-clave" element={usuario ? <NuevaClave /> : <Navigate to="/entrar" replace />} />
          <Route path="/primer-ingreso" element={
            !usuario ? <Navigate to="/entrar" replace />
              : usuario.debeCambiarClave ? <Navigate to="/nueva-clave" replace />
                : usuario.perfilCompleto ? <Navigate to="/" replace /> : <PrimerIngreso />
          } />
          <Route path="/encuesta-inicial" element={
            !usuario ? <Navigate to="/entrar" replace />
              : usuario.debeCambiarClave ? <Navigate to="/nueva-clave" replace />
                : !usuario.perfilCompleto ? <Navigate to="/primer-ingreso" replace />
                  : usuario.preferenciasCompletadas ? <Navigate to="/" replace /> : <MisPreferencias inicial />
          } />
          <Route element={<Protegida><Layout /></Protegida>}>
            <Route path="/perfil" element={<MiPerfil />} />
            <Route path="/preferencias" element={<MisPreferencias />} />
            <Route path="/vacaciones" element={<Vacaciones />} />
            <Route path="/equipo" element={<Equipo />} />
            <Route path="/entrevistas" element={<EntrevistasAsignadas />} />
            <Route path="/mis-pagos" element={<MisPagos />} />
            <Route path="/pagos" element={<Protegida soloAdmin><Pagos /></Protegida>} />
            <Route path="/directorio" element={<Protegida soloAdmin><Directorio /></Protegida>} />
            <Route path="/empleado/:id" element={<Protegida soloAdmin><Ficha /></Protegida>} />
            <Route path="/solicitudes" element={<Protegida soloAdmin><Solicitudes /></Protegida>} />
            <Route path="/nuevo-empleado" element={<Protegida soloAdmin><NuevoEmpleado /></Protegida>} />
            <Route path="/reclutamiento" element={<Protegida soloAdmin><Reclutamiento /></Protegida>} />
            <Route path="/reclutamiento/plantillas" element={<Protegida soloAdmin><PlantillasTecnicas /></Protegida>} />
            <Route path="/reclutamiento/nuevo" element={<Protegida soloAdmin><EditorFormulario /></Protegida>} />
            <Route path="/reclutamiento/:id/editar" element={<Protegida soloAdmin><EditorFormulario /></Protegida>} />
            <Route path="/reclutamiento/:id/postulaciones" element={<Protegida soloAdmin><Postulaciones /></Protegida>} />
            <Route path="/dashboard" element={<Protegida soloAdmin><Dashboard /></Protegida>} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  )
}
