import { iniciales } from '../lib/utiles'
import type { Empleado } from '../types'

interface Props {
  empleado: Pick<Empleado, 'nombres' | 'apellidos'>
  url?: string | null
  grande?: boolean
}

export default function Avatar({ empleado, url, grande }: Props) {
  const clase = grande ? 'avatar grande' : 'avatar'
  return url
    ? <img className={clase} src={url} alt={`Foto de ${empleado.nombres} ${empleado.apellidos}`} />
    : <span className={clase} aria-hidden="true">{iniciales(empleado)}</span>
}
