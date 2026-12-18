// Alta de empleado: solo la puede ejecutar un administrador activo.
// Crea el usuario de inicio de sesión, envía la invitación por correo y
// registra la ficha base. Necesita la clave de servicio, por eso vive aquí
// y nunca en el navegador.
import { createClient } from 'npm:@supabase/supabase-js@2'

const cabeceras = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const responder = (cuerpo: unknown, estado = 200) =>
  new Response(JSON.stringify(cuerpo), {
    status: estado,
    headers: { ...cabeceras, 'Content-Type': 'application/json' },
  })

const ORIGENES_PERMITIDOS = /^https:\/\/((ecosystem|directorio)\.myval-u\.com|ecosystem-val-u\.pages\.dev|(ecosystem|directorio)-val-u(-pruebas)?\.adrian28morales\.workers\.dev)$/

function resolverPortalUrl(req: Request): string {
  const configurado = (Deno.env.get('PORTAL_URL') ?? '').trim().replace(/\/+$/, '')
  if (configurado && configurado.startsWith('https://')) return configurado
  const origen = (req.headers.get('origin') ?? '').trim().replace(/\/+$/, '')
  if (ORIGENES_PERMITIDOS.test(origen)) return origen
  return 'https://ecosystem.myval-u.com'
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

  const { data: quien } = await admin.from('empleados').select('rol, activo')
    .eq('id', usuario.user.id).maybeSingle()
  if (!quien || quien.rol !== 'admin' || !quien.activo) {
    return responder({ error: 'Solo administradores' }, 403)
  }

  const d = await req.json()
  const correo = String(d.correoCorporativo ?? '').trim().toLowerCase()
  if (!correo || !d.nombres || !d.apellidos || !d.cargo || !d.fechaIngreso) {
    return responder({ error: 'Faltan datos obligatorios' })
  }
  const rol = d.rol === 'admin' ? 'admin' : 'empleado'

  const portalUrl = resolverPortalUrl(req)
  const { data: invitado, error: errInvitar } = await admin.auth.admin.inviteUserByEmail(correo, {
    redirectTo: `${portalUrl}/nueva-clave`,
  })
  if (errInvitar || !invitado.user) {
    // El detalle técnico queda en los registros del servidor; a quien llama se le da un mensaje sencillo.
    console.error('inviteUserByEmail falló', errInvitar)
    return responder({ error: 'No se pudo invitar a esa dirección. Revisa que el correo sea válido y que no esté ya registrado.' })
  }

  const supervisorId = typeof d.supervisorId === 'string' && /^[0-9a-f-]{36}$/i.test(d.supervisorId) ? d.supervisorId : null
  const { error: errFicha } = await admin.from('empleados').insert({
    id: invitado.user.id, rol, nombres: d.nombres, apellidos: d.apellidos,
    correo_corporativo: correo, cargo: d.cargo, fecha_ingreso: d.fechaIngreso,
    supervisor_id: supervisorId,
  })
  if (errFicha) {
    console.error('insert empleados falló', errFicha)
    await admin.auth.admin.deleteUser(invitado.user.id)
    return responder({ error: 'No se pudo crear la ficha del empleado. Inténtalo de nuevo.' })
  }

  await admin.from('auditoria').insert({
    usuario_id: usuario.user.id, accion: 'empleado_alta', tabla: 'empleados',
    registro_id: invitado.user.id, detalle: { correo, rol },
  })
  return responder({ ok: true })
})
