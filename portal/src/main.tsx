import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import App from './App'
import { AuthProvider } from './auth'
import { crearApi } from './lib/api'

crearApi().then((api) => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <AuthProvider api={api}>
        <App />
      </AuthProvider>
    </StrictMode>,
  )
})
