import { useMemo, useState } from 'react'
import {
  MODALIDADES, etiquetaDe, mensajeInvitacion, mensajeInvitacionCeo, mensajeInvitacionTecnica,
  mensajePropuestaLaboral, mensajeRechazo, mensajeReunionOferta,
} from '../lib/reclutamiento'
import type { FormularioReclutamiento, Postulacion, TipoCorreoReclutamiento } from '../types'

interface Props {
  postulacion: Postulacion
  formulario: FormularioReclutamiento
  tipoInicial: TipoCorreoReclutamiento
  nombreCeo?: string
  onCerrar: () => void
  onRegistrar: (tipo: TipoCorreoReclutamiento, motivoDescarte?: string) => Promise<void>
}

const OPCIONES: { valor: TipoCorreoReclutamiento; etiqueta: string }[] = [
  { valor: 'invitacion_th', etiqueta: 'Fase 1 · Invitación entrevista inicial (TH)' },
  { valor: 'invitacion_tecnica', etiqueta: 'Fase 2 · Invitación entrevista técnica' },
  { valor: 'invitacion_ceo', etiqueta: 'Fase 3 · Invitación entrevista final (CEO)' },
  { valor: 'oferta_reunion', etiqueta: 'Fase 4 · Invitación a reunión de oferta laboral' },
  { valor: 'oferta_propuesta', etiqueta: 'Fase 4 · Correo formal de propuesta laboral' },
  { valor: 'rechazo', etiqueta: 'Correo de rechazo con feedback' },
]

export default function ModalCorreosReclutamiento({
  postulacion, formulario, tipoInicial, nombreCeo, onCerrar, onRegistrar,
}: Props) {
  const [tipo, setTipo] = useState<TipoCorreoReclutamiento>(tipoInicial)
  const [instruccionesTecnica, setInstruccionesTecnica] = useState('')
  const [feedbackRechazo, setFeedbackRechazo] = useState(postulacion.motivoDescarte || '')
  const [fechaLimite, setFechaLimite] = useState('')
  const [fechaInicio, setFechaInicio] = useState('')
  const [requerimiento, setRequerimiento] = useState(etiquetaDe(MODALIDADES, formulario.modalidad))
  const [horario, setHorario] = useState('Lunes a viernes, hora de Caracas')
  const [modalidadTexto, setModalidadTexto] = useState(formulario.tipo === 'profesor' ? 'Semipresencial' : '100% Remoto')
  const [pagoTexto, setPagoTexto] = useState(formulario.salarioReferencia || '')
  const [incluirRsu, setIncluirRsu] = useState(formulario.tipo !== 'honorarios')
  const [cantidadRsu, setCantidadRsu] = useState('10.000')
  const [registrando, setRegistrando] = useState(false)
  const [aviso, setAviso] = useState('')
  const [error, setError] = useState('')

  const mensaje = useMemo(() => {
    if (tipo === 'invitacion_th') return mensajeInvitacion(postulacion.nombre, formulario.cargo, formulario.enlaceAgenda || '[agregar enlace de Google Calendar]')
    if (tipo === 'invitacion_tecnica') return mensajeInvitacionTecnica(postulacion.nombre, formulario.cargo, formulario.enlaceAgenda, instruccionesTecnica)
    if (tipo === 'invitacion_ceo') return mensajeInvitacionCeo(postulacion.nombre, formulario.cargo, formulario.enlaceAgenda, nombreCeo || 'Dubraska Villalonga')
    if (tipo === 'oferta_reunion') return mensajeReunionOferta(postulacion.nombre, formulario.cargo, formulario.enlaceAgenda)
    if (tipo === 'oferta_propuesta') {
      return mensajePropuestaLaboral({
        nombre: postulacion.nombre, cargo: formulario.cargo, fechaLimite, fechaInicio,
        requerimiento, horario, modalidad: modalidadTexto, pago: pagoTexto, incluirRsu, cantidadRsu,
      })
    }
    return mensajeRechazo(postulacion.nombre, formulario.cargo, feedbackRechazo)
  }, [
    tipo, postulacion.nombre, formulario.cargo, formulario.enlaceAgenda, instruccionesTecnica,
    nombreCeo, fechaLimite, fechaInicio, requerimiento, horario, modalidadTexto, pagoTexto,
    incluirRsu, cantidadRsu, feedbackRechazo,
  ])

  const [asuntoEditado, setAsuntoEditado] = useState<string | null>(null)
  const [cuerpoEditado, setCuerpoEditado] = useState<string | null>(null)
  const asuntoFinal = asuntoEditado ?? mensaje.asunto
  const cuerpoFinal = cuerpoEditado ?? mensaje.cuerpo

  const cambiarTipo = (nuevo: TipoCorreoReclutamiento) => {
    setTipo(nuevo); setAsuntoEditado(null); setCuerpoEditado(null); setAviso(''); setError('')
  }

  const registrar = async () => {
    setError(''); setAviso(''); setRegistrando(true)
    try {
      await onRegistrar(tipo, tipo === 'rechazo' ? feedbackRechazo : undefined)
      setAviso('Envío registrado y estado actualizado en el sistema.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar el correo')
    } finally {
      setRegistrando(false)
    }
  }

  const copiar = async () => {
    setError(''); setAviso('')
    try {
      await navigator.clipboard.writeText(`Asunto: ${asuntoFinal}\n\n${cuerpoFinal}`)
      setAviso('Correo copiado al portapapeles.')
    } catch {
      setError('No se pudo copiar automáticamente. Selecciona el texto y cópialo manualmente.')
    }
  }

  const correoLimpio = postulacion.correo.trim().replace(/[?&#\s]/g, '')
  const hrefMailto = `mailto:${encodeURIComponent(correoLimpio)}?subject=${encodeURIComponent(asuntoFinal)}&body=${encodeURIComponent(cuerpoFinal)}`

  return (
    <div className="fondo-modal" role="dialog" aria-modal="true" aria-labelledby="titulo-correo">
      <div className="modal modal-ancho" style={{ maxWidth: 680 }}>
        <div className="cabecera-pagina" style={{ marginBottom: 10 }}>
          <div>
            <h2 id="titulo-correo" style={{ marginBottom: 2 }}>Correos predeterminados</h2>
            <div className="suave">Para: {postulacion.nombre} ({postulacion.correo})</div>
          </div>
          <button type="button" className="chico secundario" onClick={onCerrar}>Cerrar</button>
        </div>

        <div className="campo">
          <label htmlFor="tipo-correo">Plantilla del Manual de Val-u</label>
          <select id="tipo-correo" value={tipo} onChange={(e) => cambiarTipo(e.target.value as TipoCorreoReclutamiento)}>
            {OPCIONES.map((o) => <option key={o.valor} value={o.valor}>{o.etiqueta}</option>)}
          </select>
        </div>

        {tipo === 'invitacion_tecnica' && (
          <div className="campo">
            <label htmlFor="inst-tec">Temas o instrucciones de la prueba / entrevista técnica</label>
            <textarea id="inst-tec" rows={3} placeholder="Ej.: competencias a evaluar, temas a investigar o instrucciones del simulacro…"
              value={instruccionesTecnica}
              onChange={(e) => { setInstruccionesTecnica(e.target.value); setCuerpoEditado(null) }} />
          </div>
        )}

        {tipo === 'rechazo' && (
          <div className="campo">
            <label htmlFor="fb-rechazo">Razones y feedback breve para el candidato</label>
            <textarea id="fb-rechazo" rows={3} placeholder="Ej.: Tu experiencia es valiosa, pero buscamos un perfil con mayor experiencia práctica en…"
              value={feedbackRechazo}
              onChange={(e) => { setFeedbackRechazo(e.target.value); setCuerpoEditado(null) }} />
          </div>
        )}

        {tipo === 'oferta_propuesta' && (
          <div className="panel-previo" style={{ marginBottom: 12 }}>
            <div className="rejilla-2">
              <div className="campo"><label htmlFor="of-lim">Fecha límite respuesta (24 h)</label>
                <input id="of-lim" placeholder="Ej.: mañana a las 6:00 pm hora Caracas" value={fechaLimite}
                  onChange={(e) => { setFechaLimite(e.target.value); setCuerpoEditado(null) }} /></div>
              <div className="campo"><label htmlFor="of-ini">Fecha tentativa de incorporación</label>
                <input id="of-ini" placeholder="Ej.: lunes 5 de enero" value={fechaInicio}
                  onChange={(e) => { setFechaInicio(e.target.value); setCuerpoEditado(null) }} /></div>
              <div className="campo"><label htmlFor="of-req">Requerimiento / horas</label>
                <input id="of-req" value={requerimiento}
                  onChange={(e) => { setRequerimiento(e.target.value); setCuerpoEditado(null) }} /></div>
              <div className="campo"><label htmlFor="of-hor">Horario</label>
                <input id="of-hor" value={horario}
                  onChange={(e) => { setHorario(e.target.value); setCuerpoEditado(null) }} /></div>
              <div className="campo"><label htmlFor="of-mod">Modalidad</label>
                <input id="of-mod" value={modalidadTexto}
                  onChange={(e) => { setModalidadTexto(e.target.value); setCuerpoEditado(null) }} /></div>
              <div className="campo"><label htmlFor="of-pago">Compensación / pago</label>
                <input id="of-pago" placeholder="Ej.: USD 900 mensuales" value={pagoTexto}
                  onChange={(e) => { setPagoTexto(e.target.value); setCuerpoEditado(null) }} /></div>
            </div>
            <div className="acciones" style={{ marginTop: 4 }}>
              <label className="opcion">
                <input type="checkbox" checked={incluirRsu}
                  onChange={(e) => { setIncluirRsu(e.target.checked); setCuerpoEditado(null) }} />
                Incluir condiciones de RSU (vesting 4 años / 1 year cliff)
              </label>
              {incluirRsu && (
                <input aria-label="Cantidad de RSU" style={{ width: 120 }} value={cantidadRsu}
                  onChange={(e) => { setCantidadRsu(e.target.value); setCuerpoEditado(null) }} />
              )}
            </div>
          </div>
        )}

        <div className="campo">
          <label htmlFor="asunto-correo">Asunto</label>
          <input id="asunto-correo" value={asuntoFinal} onChange={(e) => setAsuntoEditado(e.target.value)} />
        </div>
        <div className="campo">
          <label htmlFor="cuerpo-correo">Mensaje (puedes editarlo antes de enviar)</label>
          <textarea id="cuerpo-correo" rows={10} value={cuerpoFinal} onChange={(e) => setCuerpoEditado(e.target.value)} />
        </div>

        {error && <p className="error" role="alert">{error}</p>}
        {aviso && <p className="exito" role="status">{aviso}</p>}

        <div className="acciones">
          <button type="button" className="acento" disabled={registrando} onClick={() => void registrar()}>
            {registrando ? 'Registrando…' : 'Registrar envío en el sistema'}
          </button>
          <a className="boton" href={hrefMailto} onClick={() => { void registrar() }}>
            Abrir en mi correo y registrar
          </a>
          <button type="button" className="secundario" onClick={() => void copiar()}>Copiar texto</button>
        </div>
      </div>
    </div>
  )
}
