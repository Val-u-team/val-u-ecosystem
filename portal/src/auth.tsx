import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { Api } from './lib/api'
import type { Empleado } from './types'

interface Contexto {
  api: Api
  usuario: Empleado | null
  cargando: boolean
  entrar(correo: string, clave: string): Promise<Empleado>
  salir(): Promise<void>
  refrescar(): Promise<void>
}

const AuthContext = createContext<Contexto | null>(null)

export function AuthProvider({ api, children }: { api: Api; children: ReactNode }) {
  const [usuario, setUsuario] = useState<Empleado | null>(null)
  const [cargando, setCargando] = useState(true)

  const refrescar = useCallback(async () => {
    try {
      setUsuario(await api.sesion())
    } catch {
      setUsuario(null)
    } finally {
      setCargando(false)
    }
  }, [api])

  useEffect(() => {
    void refrescar()
    if (!api.onCambioSesion) return
    return api.onCambioSesion((ev) => {
      if (ev === 'signed_out') setUsuario(null)
      else void refrescar()
    })
  }, [api, refrescar])

  const valor = useMemo<Contexto>(() => ({
    api, usuario, cargando, refrescar,
    async entrar(correo, clave) {
      const e = await api.iniciarSesion(correo, clave)
      setUsuario(e)
      return e
    },
    async salir() {
      await api.cerrarSesion()
      setUsuario(null)
    },
  }), [api, usuario, cargando, refrescar])

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>
}

export function useAuth(): Contexto {
  const c = useContext(AuthContext)
  if (!c) throw new Error('useAuth fuera de AuthProvider')
  return c
}
