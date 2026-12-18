import { useState } from 'react'
import { IconoOjo, IconoOjoTachado } from './Iconos'

interface PropiedadesCampoClave {
  id: string
  value: string
  onChange: (valor: string) => void
  autoComplete?: string
  required?: boolean
}

export default function CampoClave({
  id,
  value,
  onChange,
  autoComplete,
  required,
}: PropiedadesCampoClave) {
  const [visible, setVisible] = useState(false)

  return (
    <div className="entrada-clave">
      <input
        id={id}
        type={visible ? 'text' : 'password'}
        required={required}
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <button
        type="button"
        className="boton-ojito"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
        aria-pressed={visible}
        title={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
      >
        {visible ? <IconoOjoTachado /> : <IconoOjo />}
      </button>
    </div>
  )
}
