// Envío de correos corporativos de Val-u vía SMTP:
// - reclutamiento y aviso_pago: solo administradores activos.
// - bienvenida_primer_acceso: cualquier empleado activo autenticado, exclusivamente para sí mismo
//   y una sola vez (bloqueo atómico sobre empleados.bienvenida_enviada_en).
// El destinatario siempre se obtiene desde la base de datos (nunca es un relay abierto).
import { createClient } from 'npm:@supabase/supabase-js@2'
import nodemailer from 'npm:nodemailer@6'

const cabeceras = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const responder = (cuerpo: unknown, estado = 200) =>
  new Response(JSON.stringify(cuerpo), {
    status: estado,
    headers: { ...cabeceras, 'Content-Type': 'application/json' },
  })

const TIPOS_RECLUTAMIENTO = new Set([
  'invitacion_th',
  'invitacion_tecnica',
  'invitacion_ceo',
  'oferta_reunion',
  'oferta_propuesta',
  'rechazo',
])

const ORIGENES_PERMITIDOS = /^https:\/\/((ecosystem|directorio)\.myval-u\.com|ecosystem-val-u\.pages\.dev|(ecosystem|directorio)-val-u(-pruebas)?\.adrian28morales\.workers\.dev)$/
const CORREO_UNICO = /^[^\s,;<>()"'@\r\n]+@[^\s,;<>()"'@\r\n]+\.[^\s,;<>()"'@\r\n]{2,}$/

function correoSeguro(valor: unknown): string | null {
  const limpio = String(valor ?? '').trim()
  if (!limpio || limpio.length > 200 || !CORREO_UNICO.test(limpio)) return null
  return limpio
}

function resolverPortalUrl(req: Request): string {
  const configurado = (Deno.env.get('PORTAL_URL') ?? '').trim().replace(/\/+$/, '')
  if (configurado && configurado.startsWith('https://')) return configurado
  const origen = (req.headers.get('origin') ?? '').trim().replace(/\/+$/, '')
  if (ORIGENES_PERMITIDOS.test(origen)) return origen
  return 'https://ecosystem.myval-u.com'
}

function escaparHtml(texto: string): string {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function enlazarHttps(textoEscapado: string): string {
  return textoEscapado.replace(
    /https:\/\/[^\s<>"']+/g,
    (url) => `<a href="${url}" target="_blank" style="color:#05539a;text-decoration:underline;word-break:break-all;">${url}</a>`,
  )
}

function cuerpoAParrafosHtml(cuerpo: string): string {
  const bloques = cuerpo.replace(/\r\n/g, '\n').trim().split(/\n{2,}/)
  return bloques
    .map((bloque) => {
      const html = enlazarHttps(escaparHtml(bloque)).replace(/\n/g, '<br />')
      return `<p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:#14263a;">${html}</p>`
    })
    .join('\n')
}

function fechaHoraVenezuela(fecha: Date): string {
  const texto = new Intl.DateTimeFormat('es-VE', {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone: 'America/Caracas',
  }).format(fecha)
  return `${texto} (hora de Venezuela, UTC-4)`
}

function construirHtmlValu({
  logoUrl,
  titulo,
  cuerpo,
  resumen,
  boton,
}: {
  logoUrl: string
  titulo: string
  cuerpo: string
  resumen?: { etiqueta: string; valor: string }[]
  boton?: { texto: string; url: string }
}): string {
  const bloqueResumen = resumen && resumen.length > 0
    ? `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:18px 0 22px 0;background-color:#f8fbff;border:1px solid #d9e2ec;border-radius:10px;">
        <tr>
          <td style="padding:16px 20px;">
            <p style="margin:0 0 10px 0;font-size:12px;font-weight:700;letter-spacing:0.6px;text-transform:uppercase;color:#05539a;">
              Constancia de primer inicio de sesión
            </p>
            ${resumen.map((item) => `
              <p style="margin:0 0 6px 0;font-size:14px;line-height:1.5;color:#14263a;">
                <strong>${escaparHtml(item.etiqueta)}:</strong> ${escaparHtml(item.valor)}
              </p>`).join('')}
          </td>
        </tr>
      </table>`
    : ''

  const bloqueBoton = boton
    ? `
      <table role="presentation" cellspacing="0" cellpadding="0" align="center" style="margin:22px auto 22px auto;">
        <tr>
          <td align="center" style="border-radius:999px;background-color:#05539a;">
            <a href="${escaparHtml(boton.url)}" target="_blank" style="display:inline-block;padding:13px 28px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:999px;">
              ${escaparHtml(boton.texto)}
            </a>
          </td>
        </tr>
      </table>`
    : ''

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin:0;padding:0;background-color:#f3f6fa;font-family:'Segoe UI',Arial,sans-serif;color:#14263a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f3f6fa;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #d9e2ec;">
          <tr>
            <td style="background-color:#05539a;height:8px;font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <tr>
            <td style="background-color:#fcc114;height:4px;font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <tr>
            <td align="center" style="padding:28px 24px 14px 24px;">
              <img src="${escaparHtml(logoUrl)}" alt="Val-u" width="88" height="88" style="display:block;margin:0 auto;border:0;outline:none;text-decoration:none;" />
            </td>
          </tr>
          <tr>
            <td style="padding:4px 32px 26px 32px;">
              <h1 style="margin:0 0 18px 0;font-size:18px;line-height:1.3;color:#05539a;text-transform:uppercase;text-align:center;letter-spacing:0.4px;">
                ${escaparHtml(titulo)}
              </h1>
              ${cuerpoAParrafosHtml(cuerpo)}
              ${bloqueResumen}
              ${bloqueBoton}
            </td>
          </tr>
          <tr>
            <td align="center" style="background-color:#f8fbff;padding:16px 24px;border-top:1px solid #d9e2ec;font-size:12px;color:#52657a;">
              <strong>Ecosystem Val-u</strong> · Portal del Equipo
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

function crearTransporteSmtp() {
  const host = (Deno.env.get('SMTP_HOST') ?? 'smtp.zoho.com').trim()
  const port = Number(Deno.env.get('SMTP_PORT') ?? '465') || 465
  const user = (Deno.env.get('SMTP_USER') ?? '').trim()
  const pass = (Deno.env.get('SMTP_PASS') ?? '').trim()
  const fromName = (Deno.env.get('SMTP_FROM_NAME') ?? 'Ecosystem Val-u').trim()

  if (!user || !pass) {
    return null
  }
  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  })
  return { transporter, from: `"${fromName.replace(/"/g, '')}" <${user}>` }
}

function etiquetaPeriodo(periodoIso: string): string {
  const partes = periodoIso.split('-')
  if (partes.length < 2) return periodoIso
  const meses = [
    'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
    'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
  ]
  const m = Number(partes[1]) - 1
  return m >= 0 && m < 12 ? `${meses[m]} ${partes[0]}` : periodoIso
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cabeceras })

  const url = Deno.env.get('SUPABASE_URL')!
  const llamante = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  })
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

  const { data: usuario } = await llamante.auth.getUser()
  if (!usuario.user) return responder({ error: 'No autenticado' }, 401)

  const { data: quien } = await admin
    .from('empleados')
    .select('rol, activo, correo_corporativo')
    .eq('id', usuario.user.id)
    .maybeSingle()
  if (!quien || !quien.activo) {
    return responder({ error: 'Tu acceso está desactivado' }, 403)
  }

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return responder({ error: 'Solicitud inválida' }, 400)
  }

  const accion = String(body.accion ?? '')
  const portalUrl = resolverPortalUrl(req)
  const logoUrl = `${portalUrl}/icono-192.png`

  // Acción permitida a cualquier empleado activo únicamente para su propia constancia de primer acceso.
  if (accion === 'bienvenida_primer_acceso') {
    const smtp = crearTransporteSmtp()
    if (!smtp) {
      return responder({ ok: false, pendienteConfigSmtp: true })
    }

    const ahora = new Date()
    const ahoraIso = ahora.toISOString()

    // Bloqueo atómico: solo una llamada puede reservar el envío cuando bienvenida_enviada_en es NULL.
    const { data: reservado } = await admin
      .from('empleados')
      .update({ bienvenida_enviada_en: ahoraIso })
      .eq('id', usuario.user.id)
      .eq('activo', true)
      .is('bienvenida_enviada_en', null)
      .select('id, nombres, apellidos, correo_corporativo, cargo, departamento')
      .maybeSingle()

    if (!reservado) {
      return responder({ ok: true, yaEnviado: true })
    }

    const primerNombre = String(reservado.nombres ?? '').trim().split(/\s+/)[0] || 'hola'
    const nombreCompleto = `${reservado.nombres ?? ''} ${reservado.apellidos ?? ''}`.trim()
    const correoDestino = correoSeguro(reservado.correo_corporativo)
    const fechaLegible = fechaHoraVenezuela(ahora)

    if (!correoDestino) {
      await admin.from('empleados').update({ bienvenida_enviada_en: null }).eq('id', usuario.user.id)
      return responder({ error: 'No hay correo corporativo registrado' }, 400)
    }

    const asunto = `¡Bienvenido/a al Ecosystem Val-u, ${primerNombre}!`
    const cuerpo = [
      `Hola ${primerNombre},`,
      '¡te damos la bienvenida oficial al Ecosystem Val-u, la evolución de nuestro ambiente de trabajo!',
      'Este correo sirve como constancia de tu primer inicio de sesión y activación de cuenta en el Directorio de Empleados.',
      'Desde tu portal podrás consultar tu perfil, gestionar tus vacaciones, revisar tus comprobantes de pago y mantener tus datos siempre al día.',
    ].join('\n\n')

    const resumen: { etiqueta: string; valor: string }[] = [
      { etiqueta: 'Integrante', valor: nombreCompleto },
      { etiqueta: 'Correo corporativo', valor: correoDestino },
      { etiqueta: 'Cargo', valor: String(reservado.cargo ?? '—') },
      ...(reservado.departamento ? [{ etiqueta: 'Departamento', valor: String(reservado.departamento) }] : []),
      { etiqueta: 'Primer acceso registrado', valor: fechaLegible },
    ]

    const html = construirHtmlValu({
      logoUrl,
      titulo: `¡Bienvenido/a al Ecosystem Val-u, ${primerNombre}!`,
      cuerpo,
      resumen,
      boton: { texto: 'Ir al Ecosystem Val-u', url: portalUrl },
    })

    const textoPlano = [
      cuerpo,
      '',
      'Constancia de primer inicio de sesión:',
      ...resumen.map((r) => `- ${r.etiqueta}: ${r.valor}`),
      '',
      portalUrl,
    ].join('\n')

    try {
      await smtp.transporter.sendMail({
        from: smtp.from,
        to: { address: correoDestino, name: '' },
        subject: asunto,
        text: textoPlano,
        html,
      })
    } catch (err) {
      console.error('Error enviando correo SMTP (bienvenida_primer_acceso):', err)
      await admin.from('empleados').update({ bienvenida_enviada_en: null }).eq('id', usuario.user.id)
      return responder({ error: 'No se pudo enviar el correo de bienvenida' })
    }

    await admin.from('auditoria').insert({
      usuario_id: usuario.user.id,
      accion: 'correo_bienvenida_enviado',
      tabla: 'empleados',
      registro_id: usuario.user.id,
      detalle: { correo: correoDestino, enviado_en: ahoraIso },
    })

    return responder({ ok: true })
  }

  // Las acciones de reclutamiento y avisos de pago son estrictamente para administradores activos.
  if (quien.rol !== 'admin') {
    return responder({ error: 'Solo administradores' }, 403)
  }

  const smtp = crearTransporteSmtp()
  if (!smtp) {
    return responder({
      error: 'Falta configurar los secretos SMTP_USER y SMTP_PASS en Supabase Edge Functions para enviar correos automáticos.',
    })
  }

  const replyTo = typeof quien.correo_corporativo === 'string' && quien.correo_corporativo.includes('@')
    ? quien.correo_corporativo.trim()
    : undefined

  if (accion === 'reclutamiento') {
    const postulacionId = String(body.postulacionId ?? '').trim()
    const tipo = String(body.tipo ?? '').trim()
    const asunto = String(body.asunto ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, 200)
    const cuerpo = String(body.cuerpo ?? '').trim().slice(0, 8000)
    const motivoDescarte = typeof body.motivoDescarte === 'string' ? body.motivoDescarte.trim().slice(0, 1000) : null

    if (!/^[0-9a-f-]{36}$/i.test(postulacionId) || !TIPOS_RECLUTAMIENTO.has(tipo)) {
      return responder({ error: 'Datos de postulación no válidos' }, 400)
    }
    if (!asunto || !cuerpo) {
      return responder({ error: 'Indica el asunto y el mensaje del correo' }, 400)
    }

    const { data: post } = await admin
      .from('postulaciones')
      .select('id, nombre, correo')
      .eq('id', postulacionId)
      .maybeSingle()
    const correoCandidato = correoSeguro(post?.correo)
    if (!post || !correoCandidato) {
      return responder({ error: 'Postulación no encontrada o sin un correo electrónico válido' }, 400)
    }

    const html = construirHtmlValu({
      logoUrl,
      titulo: asunto,
      cuerpo,
    })

    try {
      await smtp.transporter.sendMail({
        from: smtp.from,
        to: { address: correoCandidato, name: '' },
        replyTo,
        subject: asunto,
        text: cuerpo,
        html,
      })
    } catch (err) {
      console.error('Error enviando correo SMTP (reclutamiento):', err)
      return responder({
        error: 'No se pudo enviar el correo por Zoho SMTP. Revisa tus credenciales SMTP o usa "Copiar con diseño".',
      })
    }

    const { error: errReg } = await llamante.rpc('registrar_correo_reclutamiento', {
      p_postulacion_id: postulacionId,
      p_tipo: tipo,
      p_motivo_descarte: motivoDescarte,
    })
    if (errReg) {
      console.error('Correo enviado pero registrar_correo_reclutamiento falló:', errReg)
      return responder({ ok: true, advertencia: 'Correo enviado, pero no se pudo actualizar el estado automáticamente.' })
    }

    return responder({ ok: true })
  }

  if (accion === 'aviso_pago') {
    const pagoId = String(body.pagoId ?? '').trim()
    if (!/^[0-9a-f-]{36}$/i.test(pagoId)) {
      return responder({ error: 'Identificador de pago no válido' }, 400)
    }

    const { data: pago } = await admin
      .from('pagos')
      .select('id, empleado_id, periodo, estado')
      .eq('id', pagoId)
      .maybeSingle()
    if (!pago) return responder({ error: 'Pago no encontrado' }, 404)
    if (pago.estado !== 'pagado') {
      return responder({ error: 'Solo se avisa de pagos ya marcados como pagados' }, 400)
    }

    const { data: emp } = await admin
      .from('empleados')
      .select('nombres, correo_corporativo')
      .eq('id', pago.empleado_id)
      .maybeSingle()
    const correoEmpleado = correoSeguro(emp?.correo_corporativo)
    if (!emp || !correoEmpleado) {
      return responder({ error: 'Empleado sin correo corporativo registrado' }, 404)
    }

    const periodoTexto = etiquetaPeriodo(String(pago.periodo))
    const asunto = `Tu pago de ${periodoTexto} ya está disponible — Val-u`
    const cuerpo = [
      `Hola ${emp.nombres},`,
      `ya está registrado y disponible tu comprobante de pago correspondiente a ${periodoTexto} en el Directorio de Empleados de Val-u.`,
      'Puedes consultar el detalle y descargar tus comprobantes en la sección Mis pagos.',
    ].join('\n\n')

    const html = construirHtmlValu({
      logoUrl,
      titulo: `Pago disponible · ${periodoTexto}`,
      cuerpo,
      boton: { texto: 'Ver mis pagos', url: `${portalUrl}/mis-pagos` },
    })

    try {
      await smtp.transporter.sendMail({
        from: smtp.from,
        to: { address: correoEmpleado, name: '' },
        replyTo,
        subject: asunto,
        text: `${cuerpo}\n\n${portalUrl}/mis-pagos`,
        html,
      })
    } catch (err) {
      console.error('Error enviando correo SMTP (aviso_pago):', err)
      return responder({ error: 'No se pudo enviar el aviso de pago por Zoho SMTP.' })
    }

    const { error: errAviso } = await llamante.rpc('avisar_pago', { p_id: pagoId })
    if (errAviso) {
      console.error('Correo de pago enviado pero avisar_pago falló:', errAviso)
    }
    return responder({ ok: true })
  }

  return responder({ error: 'Acción no reconocida' }, 400)
})
