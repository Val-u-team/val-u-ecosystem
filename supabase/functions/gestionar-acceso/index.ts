// Baja o reactivación real de un empleado: solo la puede ejecutar un administrador activo.
// Actualiza empleados.activo, suspende/reactiva la cuenta en Supabase Auth (ban_duration)
// para revocar sesiones y tokens de refresco, y registra el evento en auditoría.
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

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return responder({ error: 'Solicitud inválida' }, 400)
  }

  const empleadoId = String(body.empleadoId ?? '').trim()
  if (!/^[0-9a-f-]{36}$/i.test(empleadoId) || typeof body.activo !== 'boolean') {
    return responder({ error: 'Datos no válidos' }, 400)
  }
  const activo = body.activo

  if (!activo && empleadoId === usuario.user.id) {
    return responder({ error: 'No puedes desactivar tu propia cuenta' }, 400)
  }

  const { error: errAuth } = await admin.auth.admin.updateUserById(empleadoId, {
    ban_duration: activo ? 'none' : '876000h',
  })
  if (errAuth) {
    console.error('updateUserById ban_duration falló', errAuth)
    return responder({ error: 'No se pudo actualizar el acceso en autenticación.' })
  }

  const { error: errEmp } = await admin.from('empleados').update({ activo }).eq('id', empleadoId)
  if (errEmp) {
    console.error('update empleados.activo falló', errEmp)
    return responder({ error: 'No se pudo actualizar el estado del empleado.' })
  }

  await admin.from('auditoria').insert({
    usuario_id: usuario.user.id,
    accion: activo ? 'empleado_reactivado' : 'empleado_dado_de_baja',
    tabla: 'empleados',
    registro_id: empleadoId,
  })

  return responder({ ok: true })
})
