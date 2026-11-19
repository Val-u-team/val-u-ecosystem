import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import App from './App'
import { AuthProvider } from './auth'
import { crearApi } from './lib/api'

const raiz = createRoot(document.getElementById('root')!)

crearApi().then((api) => {
  raiz.render(
    <StrictMode>
      <AuthProvider api={api}>
        <App />
      </AuthProvider>
    </StrictMode>,
  )
}).catch((error: unknown) => {
  // Detalle técnico solo en la consola; en pantalla, un mensaje sencillo.
  console.error(error)
  raiz.render(
    <main className="pagina">
      <h1>Servicio no disponible</h1>
      <p className="suave">No se pudo iniciar la aplicación. Inténtalo más tarde o contacta al administrador.</p>
    </main>,
  )
})
