import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import BienvenidaAnimada, { hayBienvenidaPendiente } from '../components/BienvenidaAnimada'
import FormularioPreferencias from '../components/FormularioPreferencias'
import { FINANCIEROS_VACIOS, preferenciasCompletas } from '../lib/campos'
import type { Financieros, Preferencias } from '../types'

type DatosBancariosEditables = Pick<Financieros, 'cuentaBanco' | 'cuentaNumero' | 'cuentaTipo' | 'otroMetodoPago'>

function datosBancariosValidos(f: DatosBancariosEditables): boolean {
  const banco = f.cuentaBanco.trim()
  const numero = f.cuentaNumero.replace(/\D/g, '')
  const otro = f.otroMetodoPago.trim()
  if (banco || numero) return Boolean(banco) && numero.length >= 20
  return Boolean(otro)
}

export default function MisPreferencias({ inicial = false }: { inicial?: boolean }) {
  const { api, usuario, refrescar, salir } = useAuth()
  const navegar = useNavigate()
  const [prefs, setPrefs] = useState<Preferencias | null>(null)
  const [finOriginal, setFinOriginal] = useState<DatosBancariosEditables>({
    cuentaBanco: FINANCIEROS_VACIOS.cuentaBanco,
    cuentaNumero: FINANCIEROS_VACIOS.cuentaNumero,
    cuentaTipo: FINANCIEROS_VACIOS.cuentaTipo,
    otroMetodoPago: FINANCIEROS_VACIOS.otroMetodoPago,
  })
  const [finEdit, setFinEdit] = useState<DatosBancariosEditables>({
    cuentaBanco: '',
    cuentaNumero: '',
    cuentaTipo: '',
    otroMetodoPago: '',
  })
  const [decisionBanco, setDecisionBanco] = useState<'pendiente' | 'confirmar' | 'editar'>('pendiente')
  const [mensaje, setMensaje] = useState('')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [mostrarBienvenida, setMostrarBienvenida] = useState(() => Boolean(inicial && hayBienvenidaPendiente()))

  useEffect(() => {
    api.miFicha().then((f) => {
      setPrefs(f.preferencias)
      const base: DatosBancariosEditables = {
        cuentaBanco: f.financieros.cuentaBanco,
        cuentaNumero: f.financieros.cuentaNumero,
        cuentaTipo: f.financieros.cuentaTipo,
        otroMetodoPago: f.financieros.otroMetodoPago,
      }
      setFinOriginal(base)
      setFinEdit(base)
      if (!datosBancariosValidos(base)) {
        setDecisionBanco('editar')
      }
    }).catch((e: Error) => setError(e.message))
  }, [api])

  if (!prefs) {
    return (
      <>
        {mostrarBienvenida && (
          <BienvenidaAnimada nombre={usuario?.nombres} onTerminar={() => setMostrarBienvenida(false)} />
        )}
        {error ? <p className={inicial ? 'pagina error' : 'error'}>{error}</p> : <p className={inicial ? 'pagina suave' : 'suave'}>Cargando…</p>}
      </>
    )
  }

  const tieneDatosGuardados = datosBancariosValidos(finOriginal)
  const finActivo = decisionBanco === 'editar' ? finEdit : finOriginal
  const bancoOk = !inicial || (decisionBanco !== 'pendiente' && datosBancariosValidos(finActivo))
  const completas = preferenciasCompletas(prefs)
  const puedeGuardar = completas && bancoOk && !guardando

  const ponerFin = (k: keyof DatosBancariosEditables, v: string) => setFinEdit((prev) => ({ ...prev, [k]: v }))

  const guardar = async () => {
    setGuardando(true); setError(''); setMensaje('')
    try {
      if (inicial) {
        await api.confirmarDatosBancariosIniciales(finActivo)
      }
      await api.guardarPreferencias({ ...prefs, completada: true })
      setPrefs({ ...prefs, completada: true })
      await refrescar()
      if (inicial) {
        navegar('/', { replace: true })
        return
      }
      setMensaje('Preferencias guardadas.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron guardar')
    } finally {
      setGuardando(false)
    }
  }

  const contenido = (
    <>
      <div className="cabecera-pagina">
        <h1>{inicial ? `¡Bienvenido/a, ${usuario?.nombres ?? ''}!` : 'Mis preferencias'}</h1>
        {inicial && (
          <button type="button" className="secundario chico" onClick={() => void salir()}>Cerrar sesión</button>
        )}
      </div>
      <p className="suave">
        {inicial
          ? 'Antes de entrar al portal, verifica tus datos bancarios y responde nuestra encuesta de equipo para conocernos mejor.'
          : <>Estas respuestas ayudan al equipo a conocerse. Puedes cambiarlas cuando quieras{prefs.completada && '; el administrador recibirá un aviso cuando lo hagas'}.</>}
      </p>
      {!prefs.completada && !inicial && (
        <p className="error">Tu cuestionario aún no está completo. Respóndelo para terminar tu registro.</p>
      )}

      {inicial && (
        <div className="tarjeta">
          <h2>1. Verifica tus datos bancarios</h2>
          <p className="suave">
            Revisa la información de pago que tenemos registrada. Si todo está correcto, confírmala; si cambió algún dato, puedes actualizarlo ahora mismo.
          </p>

          {tieneDatosGuardados ? (
            <>
              <div className="panel-previo" style={{ marginBottom: 14 }}>
                <div className="rejilla-datos">
                  <div className="dato" style={{ marginBottom: 0 }}>
                    <div className="etiqueta">Banco</div>
                    <div className={`valor${finOriginal.cuentaBanco ? '' : ' vacio'}`}>
                      {finOriginal.cuentaBanco || 'Sin registrar'}
                    </div>
                  </div>
                  <div className="dato" style={{ marginBottom: 0 }}>
                    <div className="etiqueta">Número de cuenta</div>
                    <div className={`valor${finOriginal.cuentaNumero ? '' : ' vacio'}`}>
                      {finOriginal.cuentaNumero || 'Sin registrar'}
                    </div>
                  </div>
                  <div className="dato" style={{ marginBottom: 0 }}>
                    <div className="etiqueta">Tipo de cuenta</div>
                    <div className={`valor${finOriginal.cuentaTipo ? '' : ' vacio'}`}>
                      {finOriginal.cuentaTipo || 'Sin registrar'}
                    </div>
                  </div>
                  <div className="dato" style={{ marginBottom: 0 }}>
                    <div className="etiqueta">Otro método de pago</div>
                    <div className={`valor${finOriginal.otroMetodoPago ? '' : ' vacio'}`}>
                      {finOriginal.otroMetodoPago || 'Sin registrar'}
                    </div>
                  </div>
                </div>
              </div>

              <div className="acciones" style={{ marginBottom: decisionBanco === 'editar' ? 14 : 4 }}>
                <label className="opcion">
                  <input
                    type="radio"
                    name="verificacion-banco"
                    checked={decisionBanco === 'confirmar'}
                    onChange={() => setDecisionBanco('confirmar')}
                  />
                  Sí, mis datos bancarios están correctos
                </label>
                <label className="opcion">
                  <input
                    type="radio"
                    name="verificacion-banco"
                    checked={decisionBanco === 'editar'}
                    onChange={() => setDecisionBanco('editar')}
                  />
                  Quiero corregir o actualizar mis datos bancarios
                </label>
              </div>
              {decisionBanco === 'pendiente' && (
                <div className="ayuda error">Selecciona si tus datos están correctos o si deseas editarlos.</div>
              )}
            </>
          ) : (
            <p className="nota-amarilla" style={{ marginBottom: 14 }}>
              Aún no tenemos registrada tu cuenta bancaria o método de pago. Complétalo aquí antes de continuar.
            </p>
          )}

          {decisionBanco === 'editar' && (
            <div style={{ marginTop: 10 }}>
              <div className="rejilla-2">
                <div className="campo">
                  <label htmlFor="enc-cb">Banco</label>
                  <input
                    id="enc-cb"
                    value={finEdit.cuentaBanco}
                    placeholder="Ej.: Banesco, Mercantil, BDV…"
                    onChange={(e) => ponerFin('cuentaBanco', e.target.value)}
                  />
                </div>
                <div className="campo">
                  <label htmlFor="enc-cn">Número de cuenta (mínimo 20 dígitos)</label>
                  <input
                    id="enc-cn"
                    inputMode="numeric"
                    value={finEdit.cuentaNumero}
                    placeholder="Solo números (20 dígitos)"
                    onChange={(e) => ponerFin('cuentaNumero', e.target.value.replace(/\D/g, ''))}
                  />
                </div>
                <div className="campo">
                  <label htmlFor="enc-ct">Tipo de cuenta</label>
                  <input
                    id="enc-ct"
                    value={finEdit.cuentaTipo}
                    placeholder="Corriente, ahorro…"
                    onChange={(e) => ponerFin('cuentaTipo', e.target.value)}
                  />
                </div>
                <div className="campo">
                  <label htmlFor="enc-otro">Otro método de pago (opcional / exterior)</label>
                  <input
                    id="enc-otro"
                    value={finEdit.otroMetodoPago}
                    placeholder="Ej.: Zelle, PayPal, Binance, transferencia internacional"
                    onChange={(e) => ponerFin('otroMetodoPago', e.target.value)}
                  />
                </div>
              </div>
              <div className={datosBancariosValidos(finEdit) ? 'ayuda exito' : 'ayuda error'}>
                {datosBancariosValidos(finEdit)
                  ? 'Datos de pago listos para guardar.'
                  : 'Indica tu banco y un número de cuenta de al menos 20 dígitos (o un método de pago alternativo).'}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="tarjeta">
        {inicial && <h2>2. Encuesta del equipo</h2>}
        <FormularioPreferencias valor={prefs} onCambio={setPrefs} />
        {error && <p className="error" role="alert">{error}</p>}
        {mensaje && <p className="exito" role="status">{mensaje}</p>}
        {inicial && !puedeGuardar && !guardando && (
          <p className="ayuda" style={{ marginBottom: 10 }}>
            {!bancoOk
              ? 'Primero confirma o completa tus datos bancarios en la sección superior.'
              : 'Completa todas las preguntas de la encuesta (y el mínimo de viñetas en cada una) para activar el botón.'}
          </p>
        )}
        <button disabled={!puedeGuardar} onClick={() => void guardar()}>
          {guardando ? 'Guardando…' : inicial ? 'Guardar y entrar al portal' : 'Guardar cambios'}
        </button>
      </div>
    </>
  )

  return inicial ? (
    <>
      {mostrarBienvenida && (
        <BienvenidaAnimada nombre={usuario?.nombres} onTerminar={() => setMostrarBienvenida(false)} />
      )}
      <main className="pagina">{contenido}</main>
    </>
  ) : contenido
}
