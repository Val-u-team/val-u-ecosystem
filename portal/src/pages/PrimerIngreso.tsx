import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import FormularioPreferencias from '../components/FormularioPreferencias'
import { FINANCIEROS_VACIOS, PREFERENCIAS_VACIAS, preferenciasCompletas } from '../lib/campos'
import { errorDeImagen, reducirFotoPerfil } from '../lib/utiles'
import type { Financieros, Preferencias } from '../types'

const PASOS = ['Datos personales', 'Pago', 'Documentos', 'Preferencias']

export default function PrimerIngreso() {
  const { api, usuario, refrescar, salir } = useAuth()
  const navegar = useNavigate()
  const [paso, setPaso] = useState(0)
  const [personal, setPersonal] = useState({
    ci: '', rif: '', fechaNacimiento: '', correoPersonal: '', telefono: '', pais: '', ciudad: '',
  })
  const [fin, setFin] = useState<Financieros>({ ...FINANCIEROS_VACIOS })
  const [cedula, setCedula] = useState<File | null>(null)
  const [fotoRif, setFotoRif] = useState<File | null>(null)
  const [foto, setFoto] = useState<File | null>(null)
  const [prefs, setPrefs] = useState<Preferencias>({ ...PREFERENCIAS_VACIAS })
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  const personalOk = Object.values(personal).every((v) => v.trim() !== '')
  const pagoOk = (fin.pmBanco && fin.pmTelefono && fin.pmCi) || fin.cuentaNumero || fin.otroMetodoPago
  const cedulaOk = cedula !== null && fotoRif !== null
  const prefsOk = preferenciasCompletas(prefs)
  const puedeAvanzar = [personalOk, Boolean(pagoOk), cedulaOk, prefsOk][paso]

  const elegirCedula = (f: File | null) => {
    setError('')
    const problema = f ? errorDeImagen(f) : ''
    if (problema) return setError(problema)
    setCedula(f)
  }

  const elegirRif = (f: File | null) => {
    setError('')
    const problema = f ? errorDeImagen(f) : ''
    if (problema) return setError(problema)
    setFotoRif(f)
  }

  const elegirFoto = (f: File | null) => {
    setError('')
    const problema = f ? errorDeImagen(f) : ''
    if (problema) return setError(problema)
    setFoto(f)
  }

  const terminar = async () => {
    setError(''); setEnviando(true)
    try {
      await api.completarPrimerIngreso({
        ...personal, financieros: fin, cedula, fotoRif,
        fotoPerfil: foto ? await reducirFotoPerfil(foto) : null,
      })
      await api.guardarPreferencias({ ...prefs, completada: true })
      await refrescar()
      navegar('/perfil', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la información')
    } finally {
      setEnviando(false)
    }
  }

  const poner = (k: keyof typeof personal, v: string) => setPersonal({ ...personal, [k]: v })
  const ponerFin = (k: keyof Financieros, v: string) => setFin({ ...fin, [k]: v })

  return (
    <main className="pagina">
      <div className="cabecera-pagina">
        <h1>Bienvenido, {usuario?.nombres}</h1>
        <button type="button" className="secundario chico" onClick={() => void salir()}>Cerrar sesión</button>
      </div>
      <p className="suave">
        Completa esta información una sola vez. Más adelante, los datos personales y de pago se
        cambian enviando una solicitud al administrador. Conoce cómo cuidamos tus datos en nuestra{' '}
        <a href="/privacidad" target="_blank" rel="noreferrer">política de privacidad</a>.
      </p>

      <div className="pasos" aria-label="Progreso">
        {PASOS.map((p, i) => (
          <div key={p} className={`paso ${i < paso ? 'hecho' : i === paso ? 'actual' : ''}`}>{i + 1}. {p}</div>
        ))}
      </div>

      <div className="tarjeta">
        {paso === 0 && (
          <div className="rejilla-2">
            <div className="campo"><label htmlFor="ci">CI</label>
              <input id="ci" value={personal.ci} onChange={(e) => poner('ci', e.target.value)} /></div>
            <div className="campo"><label htmlFor="rif">RIF</label>
              <input id="rif" value={personal.rif} onChange={(e) => poner('rif', e.target.value)} /></div>
            <div className="campo"><label htmlFor="nac">Fecha de nacimiento</label>
              <input id="nac" type="date" value={personal.fechaNacimiento} onChange={(e) => poner('fechaNacimiento', e.target.value)} /></div>
            <div className="campo"><label htmlFor="cp">Correo personal</label>
              <input id="cp" type="email" value={personal.correoPersonal} onChange={(e) => poner('correoPersonal', e.target.value)} /></div>
            <div className="campo"><label htmlFor="tel">Teléfono</label>
              <input id="tel" type="tel" value={personal.telefono} onChange={(e) => poner('telefono', e.target.value)} /></div>
            <div className="campo"><label htmlFor="pais">País</label>
              <input id="pais" value={personal.pais} onChange={(e) => poner('pais', e.target.value)} /></div>
            <div className="campo"><label htmlFor="ciudad">Ciudad</label>
              <input id="ciudad" value={personal.ciudad} onChange={(e) => poner('ciudad', e.target.value)} /></div>
          </div>
        )}

        {paso === 1 && (
          <>
            <h3>Pago móvil</h3>
            <div className="rejilla-2">
              <div className="campo"><label htmlFor="pmb">Banco</label>
                <input id="pmb" value={fin.pmBanco} onChange={(e) => ponerFin('pmBanco', e.target.value)} /></div>
              <div className="campo"><label htmlFor="pmt">Teléfono</label>
                <input id="pmt" value={fin.pmTelefono} onChange={(e) => ponerFin('pmTelefono', e.target.value)} /></div>
              <div className="campo"><label htmlFor="pmc">CI del titular</label>
                <input id="pmc" value={fin.pmCi} onChange={(e) => ponerFin('pmCi', e.target.value)} /></div>
            </div>
            <h3>Cuenta bancaria</h3>
            <div className="rejilla-2">
              <div className="campo"><label htmlFor="cb">Banco</label>
                <input id="cb" value={fin.cuentaBanco} onChange={(e) => ponerFin('cuentaBanco', e.target.value)} /></div>
              <div className="campo"><label htmlFor="cn">Número de cuenta</label>
                <input id="cn" value={fin.cuentaNumero} onChange={(e) => ponerFin('cuentaNumero', e.target.value)} /></div>
              <div className="campo"><label htmlFor="ct">Tipo de cuenta</label>
                <input id="ct" value={fin.cuentaTipo} placeholder="Corriente, ahorro…" onChange={(e) => ponerFin('cuentaTipo', e.target.value)} /></div>
            </div>
            <div className="campo">
              <label htmlFor="otro">Otro método de pago (si estás fuera del país)</label>
              <input id="otro" value={fin.otroMetodoPago} placeholder="Ej.: Zelle, PayPal, transferencia internacional" onChange={(e) => ponerFin('otroMetodoPago', e.target.value)} />
              <div className="ayuda">Completa el pago móvil, la cuenta bancaria o el otro método.</div>
            </div>
          </>
        )}

        {paso === 2 && (
          <div className="campo">
            <label htmlFor="ced">Foto de tu cédula</label>
            <input id="ced" type="file" accept="image/jpeg,image/png,image/webp"
              onChange={(e) => elegirCedula(e.target.files?.[0] ?? null)} />
            <div className="ayuda">JPG, PNG o WEBP, hasta 5 MB. Solo tú y el administrador podrán verla.</div>
            {cedula && <p className="exito">Archivo listo: {cedula.name}</p>}
            <div className="campo" style={{ marginTop: 20 }}>
              <label htmlFor="rifFoto">Foto de tu RIF</label>
              <input id="rifFoto" type="file" accept="image/jpeg,image/png,image/webp"
                onChange={(e) => elegirRif(e.target.files?.[0] ?? null)} />
              <div className="ayuda">JPG, PNG o WEBP, hasta 5 MB.</div>
              {fotoRif && <p className="exito">Archivo listo: {fotoRif.name}</p>}
            </div>
            <div className="campo" style={{ marginTop: 20 }}>
              <label htmlFor="foto">Foto de perfil (opcional)</label>
              <input id="foto" type="file" accept="image/jpeg,image/png,image/webp"
                onChange={(e) => elegirFoto(e.target.files?.[0] ?? null)} />
              <div className="ayuda">Puedes agregarla o cambiarla después desde Mi perfil.</div>
              {foto && <p className="exito">Archivo listo: {foto.name}</p>}
            </div>
          </div>
        )}

        {paso === 3 && <FormularioPreferencias valor={prefs} onCambio={setPrefs} />}

        {error && <p className="error" role="alert">{error}</p>}

        <div className="acciones">
          {paso > 0 && <button type="button" className="secundario" onClick={() => setPaso(paso - 1)}>Atrás</button>}
          {paso < PASOS.length - 1
            ? <button type="button" disabled={!puedeAvanzar} onClick={() => setPaso(paso + 1)}>Siguiente</button>
            : <button type="button" disabled={!puedeAvanzar || enviando} onClick={() => void terminar()}>Terminar</button>}
        </div>
      </div>
    </main>
  )
}
