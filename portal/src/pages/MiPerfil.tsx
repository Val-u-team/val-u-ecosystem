import { useCallback, useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { useAuth } from '../auth'
import Avatar from '../components/Avatar'
import { CAMPOS_SOLICITABLES, etiquetaCampo, valorActual } from '../lib/campos'
import type { Grupo } from '../lib/campos'
import { antiguedad, errorDeImagen, formatoFecha, nombreCompleto, reducirFotoPerfil } from '../lib/utiles'
import type { FichaCompleta, Solicitud } from '../types'

export function Dato({ etiqueta, valor, children }: { etiqueta: string; valor?: string; children?: ReactNode }) {
  return (
    <div className="dato">
      <div className="etiqueta">{etiqueta}</div>
      <div className="dato-fila">
        <div className={valor ? 'valor' : 'valor vacio'}>{valor || 'Sin dato'}</div>
        {children}
      </div>
    </div>
  )
}

const TITULOS: Record<Grupo, string> = {
  empleado: 'Datos personales',
  financiero: 'Datos de pago',
}

export default function MiPerfil() {
  const { api } = useAuth()
  const [ficha, setFicha] = useState<FichaCompleta | null>(null)
  const [solicitudes, setSolicitudes] = useState<Solicitud[]>([])
  const [seccion, setSeccion] = useState<Grupo | null>(null)
  const [borrador, setBorrador] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [enviando, setEnviando] = useState(false)

  const cargar = useCallback(async () => {
    try {
      const [f, s] = await Promise.all([api.miFicha(), api.misSolicitudes()])
      setFicha(f); setSolicitudes(s)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar tu perfil')
    }
  }, [api])

  useEffect(() => { void cargar() }, [cargar])

  // Escape cierra la ventana de solicitud de cambio.
  useEffect(() => {
    if (!seccion) return
    const alPulsar = (ev: KeyboardEvent) => { if (ev.key === 'Escape') setSeccion(null) }
    window.addEventListener('keydown', alPulsar)
    return () => window.removeEventListener('keydown', alPulsar)
  }, [seccion])

  if (error && !ficha) return <p className="error">{error}</p>
  if (!ficha) return <p className="suave">Cargando…</p>

  const { empleado: e, financieros: f } = ficha
  const pendiente = (campo: string) => solicitudes.some((s) => s.campo === campo && s.estado === 'pendiente')
  const camposDe = (g: Grupo) => CAMPOS_SOLICITABLES.filter((c) => c.grupo === g)

  const abrir = (g: Grupo) => {
    setBorrador(Object.fromEntries(camposDe(g).map((c) => [c.clave, valorActual(c.clave, e, f)])))
    setSeccion(g); setError(''); setAviso('')
  }

  // Un solo envío puede traer varios datos: se crea una solicitud por cada dato que cambió.
  const cambios = seccion
    ? camposDe(seccion).filter((c) =>
        !pendiente(c.clave) &&
        borrador[c.clave]?.trim() !== valorActual(c.clave, e, f) &&
        borrador[c.clave]?.trim() !== '')
    : []

  const enviar = async (ev: FormEvent) => {
    ev.preventDefault()
    if (cambios.length === 0) return
    if (seccion === 'financiero' && cambios.some((c) => c.clave === 'cuentaBanco' || c.clave === 'cuentaNumero') &&
        (!borrador.cuentaBanco?.trim() || (borrador.cuentaNumero ?? '').replace(/\D/g, '').length < 20)) {
      setError('La cuenta bancaria principal requiere un banco y al menos 20 dígitos.')
      return
    }
    setEnviando(true); setError('')
    try {
      for (const c of cambios) await api.crearSolicitud(c.clave, borrador[c.clave].trim())
      setSeccion(null)
      setAviso(`Enviaste ${cambios.length} ${cambios.length === 1 ? 'solicitud' : 'solicitudes'} al administrador.`)
      await cargar()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo enviar la solicitud')
      await cargar()
    } finally {
      setEnviando(false)
    }
  }

  const subir = async (archivo: File | undefined, tipo: 'cedula' | 'rif' | 'foto') => {
    if (!archivo) return
    setError(''); setAviso('')
    const problema = errorDeImagen(archivo)
    if (problema) return setError(problema)
    try {
      if (tipo === 'foto') await api.actualizarFotoPerfil(await reducirFotoPerfil(archivo))
      else if (tipo === 'rif') await api.actualizarRif(archivo)
      else await api.actualizarCedula(archivo)
      setAviso({ foto: 'Foto de perfil actualizada.', rif: 'Foto del RIF actualizada.', cedula: 'Foto de cédula actualizada.' }[tipo])
      await cargar()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo subir la imagen')
    }
  }

  const campo = (clave: string) => {
    const c = CAMPOS_SOLICITABLES.find((x) => x.clave === clave)!
    const valor = valorActual(clave, e, f)
    return (
      <Dato key={clave} etiqueta={c.etiqueta} valor={clave === 'fechaNacimiento' ? formatoFecha(valor) : valor}>
        {pendiente(clave) && <span className="estado pendiente">Cambio pendiente</span>}
        {(clave === 'ci' || clave === 'rif') && (() => {
          const tipo = clave === 'ci' ? 'cedula' : 'rif'
          const nombre = clave === 'ci' ? 'cédula' : 'RIF'
          const existe = Boolean(clave === 'ci' ? ficha.cedulaUrl : ficha.rifUrl)
          const texto = `${existe ? 'Actualizar' : 'Subir'} foto de ${nombre}`
          return (
            <span className="boton chico secundario carga-archivo">
              {texto}
              <input type="file" accept="image/jpeg,image/png,image/webp" aria-label={texto}
                onChange={(ev) => { void subir(ev.target.files?.[0], tipo); ev.target.value = '' }} />
            </span>
          )
        })()}
      </Dato>
    )
  }

  const tarjeta = (g: Grupo, cuerpo: ReactNode) => (
    <div className="tarjeta">
      <h2>{TITULOS[g]}</h2>
      {cuerpo}
      <div className="seccion-pie">
        <button className="secundario" onClick={() => abrir(g)}>Solicitar cambio</button>
      </div>
    </div>
  )

  return (
    <>
      <div className="cabecera-pagina">
        <div className="persona">
          <Avatar empleado={e} url={ficha.fotoUrl} grande />
          <div>
            <h1>{nombreCompleto(e)}</h1>
            <div className="suave">{e.cargo} · {antiguedad(e.fechaIngreso)} en Val-u</div>
            <span className="boton chico secundario carga-archivo" style={{ marginTop: 8 }}>
              {ficha.fotoUrl ? 'Cambiar foto de perfil' : 'Subir foto de perfil'}
              <input type="file" accept="image/jpeg,image/png,image/webp" aria-label="Cambiar foto de perfil"
                onChange={(ev) => { void subir(ev.target.files?.[0], 'foto'); ev.target.value = '' }} />
            </span>
          </div>
        </div>
      </div>

      {error && !seccion && <p className="error" role="alert">{error}</p>}
      {aviso && <p className="exito" role="status">{aviso}</p>}

      {tarjeta('empleado', (
        <div className="rejilla-datos">
          <Dato etiqueta="Correo corporativo" valor={e.correoCorporativo} />
          <Dato etiqueta="Cargo" valor={e.cargo} />
          <Dato etiqueta="Fecha de ingreso a Val-u" valor={formatoFecha(e.fechaIngreso)} />
          {camposDe('empleado').map((c) => campo(c.clave))}
        </div>
      ))}

      {tarjeta('financiero', (
        <div className="rejilla-datos">{camposDe('financiero').map((c) => campo(c.clave))}</div>
      ))}

      <div className="tarjeta">
        <h2>Mis solicitudes de cambio</h2>
        {solicitudes.length === 0
          ? <p className="suave">Aún no has enviado solicitudes.</p>
          : (
            <div className="tabla-envoltura">
              <table>
                <thead><tr><th>Dato</th><th>Nuevo valor</th><th>Estado</th></tr></thead>
                <tbody>
                  {solicitudes.map((s) => (
                    <tr key={s.id}>
                      <td>{etiquetaCampo(s.campo)}</td>
                      <td>{s.valorNuevo}</td>
                      <td>
                        <span className={`estado ${s.estado}`}>{s.estado}</span>
                        {s.motivoRechazo && <div className="ayuda">Motivo: {s.motivoRechazo}</div>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </div>

      {seccion && (
        <div className="fondo-modal" role="dialog" aria-modal="true" aria-labelledby="titulo-modal">
          <form className="modal" onSubmit={enviar}>
            <h2 id="titulo-modal">Solicitar cambio: {TITULOS[seccion]}</h2>
            <p className="ayuda">Modifica solo los datos que cambiaron. El administrador revisará cada uno antes de aplicarlo.</p>
            {camposDe(seccion).map((c) => (
              <div className="campo" key={c.clave}>
                <label htmlFor={`c-${c.clave}`}>{c.etiqueta}</label>
                <input id={`c-${c.clave}`} disabled={pendiente(c.clave)}
                  type={c.clave === 'fechaNacimiento' ? 'date' : 'text'}
                  value={borrador[c.clave] ?? ''}
                  inputMode={c.clave === 'cuentaNumero' ? 'numeric' : undefined}
                  onChange={(ev) => setBorrador({ ...borrador, [c.clave]: c.clave === 'cuentaNumero' ? ev.target.value.replace(/\D/g, '') : ev.target.value })} />
                {pendiente(c.clave) && <div className="ayuda">Ya tienes un cambio pendiente para este dato.</div>}
              </div>
            ))}
            {error && <p className="error" role="alert">{error}</p>}
            <div className="acciones">
              <button type="submit" disabled={enviando || cambios.length === 0}>
                Enviar {cambios.length > 0 ? `(${cambios.length})` : ''}
              </button>
              <button type="button" className="secundario" onClick={() => setSeccion(null)}>Cancelar</button>
            </div>
          </form>
        </div>
      )}
    </>
  )
}
