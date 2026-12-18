import { useState } from 'react'
import type { FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth'
import type { DatosAlta } from '../../types'

const VACIO: DatosAlta = {
  nombres: '', apellidos: '', correoCorporativo: '', cargo: '',
  fechaIngreso: new Date().toISOString().slice(0, 10), rol: 'empleado',
}

interface EstadoPrecarga {
  desdeCandidato?: string
  nombres?: string
  apellidos?: string
  correoCorporativo?: string
  cargo?: string
  supervisorId?: string
}

export default function NuevoEmpleado() {
  const { api } = useAuth()
  const navegar = useNavigate()
  const precarga = (useLocation().state ?? null) as EstadoPrecarga | null
  const [d, setD] = useState<DatosAlta>(() => ({
    ...VACIO,
    nombres: precarga?.nombres ?? '',
    apellidos: precarga?.apellidos ?? '',
    correoCorporativo: precarga?.correoCorporativo ?? '',
    cargo: precarga?.cargo ?? '',
    supervisorId: precarga?.supervisorId ?? '',
  }))
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  const poner = (k: keyof DatosAlta, v: string) => setD({ ...d, [k]: v })

  const enviar = async (ev: FormEvent) => {
    ev.preventDefault()
    setError(''); setEnviando(true)
    try {
      await api.altaEmpleado({ ...d, nombres: d.nombres.trim(), apellidos: d.apellidos.trim(), cargo: d.cargo.trim() })
      navegar('/directorio')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo dar de alta')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <>
      <h1>Nuevo empleado</h1>
      {precarga?.desdeCandidato && (
        <p className="nota-amarilla">
          Datos precargados desde Reclutamiento (Fase 5) para <strong>{precarga.desdeCandidato}</strong>. Revisa el correo corporativo sugerido antes de dar de alta.
        </p>
      )}
      <form className="tarjeta" onSubmit={enviar}>
        <p className="suave">
          {api.modo === 'supabase'
            ? 'Se enviará una invitación al correo corporativo para que la persona cree su contraseña y complete su registro.'
            : 'En modo demostración no se envía ningún correo.'}
        </p>
        <div className="rejilla-2">
          <div className="campo"><label htmlFor="n">Nombres</label>
            <input id="n" required value={d.nombres} onChange={(e) => poner('nombres', e.target.value)} /></div>
          <div className="campo"><label htmlFor="a">Apellidos</label>
            <input id="a" required value={d.apellidos} onChange={(e) => poner('apellidos', e.target.value)} /></div>
          <div className="campo"><label htmlFor="e">Correo corporativo</label>
            <input id="e" type="email" required placeholder="nombre@myval-u.com" value={d.correoCorporativo} onChange={(e) => poner('correoCorporativo', e.target.value)} /></div>
          <div className="campo"><label htmlFor="c">Cargo</label>
            <input id="c" required value={d.cargo} onChange={(e) => poner('cargo', e.target.value)} /></div>
          <div className="campo"><label htmlFor="f">Fecha de ingreso a Val-u</label>
            <input id="f" type="date" required value={d.fechaIngreso} onChange={(e) => poner('fechaIngreso', e.target.value)} /></div>
          <div className="campo"><label htmlFor="r">Rol</label>
            <select id="r" value={d.rol} onChange={(e) => poner('rol', e.target.value)}>
              <option value="empleado">Empleado</option>
              <option value="admin">Administrador</option>
            </select></div>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" disabled={enviando}>Dar de alta</button>
      </form>
    </>
  )
}
