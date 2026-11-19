import { useEffect, useRef, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'

export interface ItemMenu {
  a: string
  texto: string
  contador?: number
}

interface Props {
  titulo: string
  items: ItemMenu[]
  contador?: number
}

// Menú que se abre al pasar el mouse (o al tocarlo / usar el teclado) y se cierra solo al salir,
// al pulsar Escape, al hacer clic fuera o al cambiar de pantalla.
export default function MenuDesplegable({ titulo, items, contador = 0 }: Props) {
  const [abierto, setAbierto] = useState(false)
  const { pathname } = useLocation()
  const raiz = useRef<HTMLDivElement>(null)
  const activo = items.some((i) => pathname === i.a || pathname.startsWith(`${i.a}/`))

  useEffect(() => { setAbierto(false) }, [pathname])

  useEffect(() => {
    if (!abierto) return
    const fuera = (e: MouseEvent | TouchEvent) => {
      if (!raiz.current?.contains(e.target as Node)) setAbierto(false)
    }
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(false) }
    document.addEventListener('mousedown', fuera)
    document.addEventListener('touchstart', fuera)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('mousedown', fuera)
      document.removeEventListener('touchstart', fuera)
      document.removeEventListener('keydown', escape)
    }
  }, [abierto])

  return (
    <div
      className="menu"
      ref={raiz}
      onMouseEnter={() => setAbierto(true)}
      onMouseLeave={() => setAbierto(false)}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setAbierto(false) }}
    >
      <button type="button" className={`menu-boton${activo ? ' activo' : ''}`}
        aria-haspopup="menu" aria-expanded={abierto} onClick={() => setAbierto(true)}>
        {titulo}
        {contador > 0 && <span className="insignia-contador">{contador}</span>}
        <span className="menu-flecha" aria-hidden="true">▾</span>
      </button>
      {abierto && (
        <div className="menu-panel" role="menu">
          {items.map((i) => (
            <NavLink key={i.a} to={i.a} role="menuitem">
              {i.texto}
              {(i.contador ?? 0) > 0 && <span className="insignia-contador">{i.contador}</span>}
            </NavLink>
          ))}
        </div>
      )}
    </div>
  )
}
