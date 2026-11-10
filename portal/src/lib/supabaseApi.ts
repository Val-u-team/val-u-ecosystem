import { createClient } from '@supabase/supabase-js'
import type { Api, CambiosEmpleado } from './api'
import { FINANCIEROS_VACIOS, PREFERENCIAS_VACIAS, valorActual } from './campos'
import type {
  Compensacion, DatosAlta, DatosPrimerIngreso, Empleado, FichaAdmin,
  FichaCompleta, Financieros, Preferencias, Solicitud,
} from '../types'

type Fila = Record<string, unknown>

const aSnake = (s: string) => s.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)
const aCamel = (s: string) => s.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase())

function snake(obj: object): Fila {
  return Object.fromEntries(Object.entries(obj).map(([k, v]) => [aSnake(k), v]))
}

function camel<T>(fila: Fila): T {
  return Object.fromEntries(
    Object.entries(fila).map(([k, v]) => [aCamel(k), v ?? (Array.isArray(v) ? [] : '')]),
  ) as T
}

function conTextos<T extends object>(base: T, fila: Fila | null): T {
  if (!fila) return { ...base }
  const lectura = Object.fromEntries(
    Object.entries(fila).map(([k, v]) => [aCamel(k), v]),
  )
  const resultado: Record<string, unknown> = { ...(base as Record<string, unknown>) }
  for (const k of Object.keys(base)) {
    if (lectura[k] !== undefined && lectura[k] !== null) resultado[k] = lectura[k]
  }
  return resultado as T
}

export function crearSupabaseApi(): Api {
  const sb = createClient(
    import.meta.env.VITE_SUPABASE_URL as string,
    import.meta.env.VITE_SUPABASE_ANON_KEY as string,
  )

  const fallo = (error: { message: string } | null) => {
    if (error) throw new Error(error.message)
  }

  const miId = async (): Promise<string> => {
    const { data } = await sb.auth.getSession()
    const id = data.session?.user.id
    if (!id) throw new Error('Sesión no iniciada')
    return id
  }

  const empleadoPorId = async (id: string): Promise<Empleado | null> => {
    const { data, error } = await sb.from('empleados').select('*').eq('id', id).maybeSingle()
    fallo(error)
    return data ? camel<Empleado>(data as Fila) : null
  }

  // Enlaces temporales (5 min) al último archivo de cada tipo: uno para ver y otro para descargar.
  const urlsDeDocumento = async (
    id: string, tipo: 'cedula' | 'rif' | 'foto_perfil', nombreDescarga: string,
  ): Promise<{ ver: string | null; descarga: string | null }> => {
    const { data } = await sb.from('documentos').select('ruta').eq('empleado_id', id)
      .eq('tipo', tipo).order('subido_en', { ascending: false }).limit(1).maybeSingle()
    if (!data) return { ver: null, descarga: null }
    const ruta = (data as Fila).ruta as string
    const bucket = sb.storage.from('documentos')
    const extension = ruta.split('.').pop() ?? 'jpg'
    const [ver, descarga] = await Promise.all([
      bucket.createSignedUrl(ruta, 300),
      bucket.createSignedUrl(ruta, 300, { download: `${nombreDescarga}.${extension}` }),
    ])
    return { ver: ver.data?.signedUrl ?? null, descarga: descarga.data?.signedUrl ?? null }
  }

  // Cada subida usa un nombre nuevo: se conserva el historial y no choca con la anterior.
  const subirDocumento = async (id: string, tipo: 'cedula' | 'rif' | 'foto_perfil', archivo: File) => {
    const ext = archivo.name.split('.').pop()?.toLowerCase() ?? 'jpg'
    const ruta = `${id}/${tipo}-${Date.now()}.${ext}`
    const subida = await sb.storage.from('documentos').upload(ruta, archivo, { upsert: false })
    fallo(subida.error)
    const doc = await sb.from('documentos').insert({ empleado_id: id, tipo, ruta })
    fallo(doc.error)
  }

  const fichaDe = async (id: string): Promise<FichaCompleta> => {
    const empleado = await empleadoPorId(id)
    if (!empleado) throw new Error('Empleado no encontrado')
    const [fin, pref] = await Promise.all([
      sb.from('datos_financieros').select('*').eq('empleado_id', id).maybeSingle(),
      sb.from('preferencias').select('*').eq('empleado_id', id).maybeSingle(),
    ])
    fallo(fin.error); fallo(pref.error)
    const [cedula, rif, foto] = await Promise.all([
      urlsDeDocumento(id, 'cedula', `cedula-${empleado.nombres}-${empleado.apellidos}`),
      urlsDeDocumento(id, 'rif', `rif-${empleado.nombres}-${empleado.apellidos}`),
      urlsDeDocumento(id, 'foto_perfil', `foto-${empleado.nombres}-${empleado.apellidos}`),
    ])
    return {
      empleado,
      financieros: conTextos<Financieros>(FINANCIEROS_VACIOS, fin.data as Fila | null),
      preferencias: conTextos<Preferencias>(PREFERENCIAS_VACIAS, pref.data as Fila | null),
      cedulaUrl: cedula.ver,
      cedulaDescargaUrl: cedula.descarga,
      rifUrl: rif.ver,
      rifDescargaUrl: rif.descarga,
      fotoUrl: foto.ver,
      fotoDescargaUrl: foto.descarga,
    }
  }

  const aSolicitud = (f: Fila): Solicitud => {
    const s = camel<Solicitud & { empleados?: { nombres: string; apellidos: string } }>(f)
    const emp = f.empleados as { nombres: string; apellidos: string } | undefined
    return { ...s, empleadoNombre: emp ? `${emp.nombres} ${emp.apellidos}` : '' }
  }

  return {
    modo: 'supabase',

    async sesion() {
      const { data } = await sb.auth.getSession()
      const id = data.session?.user.id
      if (!id) return null
      const e = await empleadoPorId(id)
      return e && e.activo ? e : null
    },

    async iniciarSesion(correo, clave) {
      const { data, error } = await sb.auth.signInWithPassword({ email: correo.trim(), password: clave })
      if (error || !data.user) throw new Error('Correo o contraseña incorrectos')
      const e = await empleadoPorId(data.user.id)
      if (!e || !e.activo) {
        await sb.auth.signOut()
        throw new Error('Tu acceso está desactivado. Contacta al administrador.')
      }
      return e
    },

    async cerrarSesion() { await sb.auth.signOut() },

    async recuperarClave(correo) {
      const { error } = await sb.auth.resetPasswordForEmail(correo.trim(), {
        redirectTo: `${window.location.origin}/nueva-clave`,
      })
      fallo(error)
    },

    async cambiarClave(nueva) {
      const { error } = await sb.auth.updateUser({ password: nueva })
      fallo(error)
    },

    async miFicha() { return fichaDe(await miId()) },

    async completarPrimerIngreso(d: DatosPrimerIngreso) {
      const id = await miId()
      const perfil = await sb.rpc('completar_perfil', {
        p_ci: d.ci, p_rif: d.rif, p_fecha_nacimiento: d.fechaNacimiento, p_correo_personal: d.correoPersonal,
        p_telefono: d.telefono, p_pais: d.pais, p_ciudad: d.ciudad,
      })
      fallo(perfil.error)
      const fin = await sb.from('datos_financieros').insert({ empleado_id: id, ...snake(d.financieros) })
      fallo(fin.error)
      if (d.cedula) await subirDocumento(id, 'cedula', d.cedula)
      if (d.fotoRif) await subirDocumento(id, 'rif', d.fotoRif)
      if (d.fotoPerfil) await subirDocumento(id, 'foto_perfil', d.fotoPerfil)
    },

    async actualizarCedula(archivo) {
      await subirDocumento(await miId(), 'cedula', archivo)
    },

    async actualizarRif(archivo) {
      await subirDocumento(await miId(), 'rif', archivo)
    },

    async actualizarFotoPerfil(archivo) {
      await subirDocumento(await miId(), 'foto_perfil', archivo)
    },

    async guardarPreferencias(p) {
      const id = await miId()
      const { error } = await sb.from('preferencias').upsert({ empleado_id: id, ...snake(p) })
      fallo(error)
    },

    async crearSolicitud(campo, valorNuevo) {
      const id = await miId()
      const { empleado, financieros } = await fichaDe(id)
      const { error } = await sb.from('solicitudes_cambio').insert({
        empleado_id: id, campo, valor_anterior: valorActual(campo, empleado, financieros),
        valor_nuevo: valorNuevo,
      })
      fallo(error)
    },

    async misSolicitudes() {
      const id = await miId()
      const { data, error } = await sb.from('solicitudes_cambio').select('*')
        .eq('empleado_id', id).order('creada_en', { ascending: false })
      fallo(error)
      return ((data ?? []) as Fila[]).map(aSolicitud)
    },

    async listarEmpleados() {
      const { data, error } = await sb.from('empleados').select('*').order('apellidos')
      fallo(error)
      return ((data ?? []) as Fila[]).map((f) => camel<Empleado>(f))
    },

    async ficha(id): Promise<FichaAdmin> {
      const base = await fichaDe(id)
      const { data, error } = await sb.from('compensacion').select('*').eq('empleado_id', id).maybeSingle()
      fallo(error)
      const comp = data ? camel<Compensacion>(data as Fila) : null
      return { ...base, compensacion: comp ? { ...comp, monto: Number(comp.monto) } : null }
    },

    async guardarCompensacion(id, c) {
      const { error } = await sb.from('compensacion').upsert({
        empleado_id: id, ...snake(c), actualizado_en: new Date().toISOString(),
      })
      fallo(error)
    },

    async editarEmpleado(id, cambios: CambiosEmpleado) {
      const { error } = await sb.from('empleados').update(snake(cambios)).eq('id', id)
      fallo(error)
      await sb.from('auditoria').insert({
        usuario_id: await miId(), accion: 'empleado_editado', tabla: 'empleados',
        registro_id: id, detalle: cambios,
      })
    },

    async cambiarActivo(id, activo) {
      const { error } = await sb.from('empleados').update({ activo }).eq('id', id)
      fallo(error)
      await sb.from('auditoria').insert({
        usuario_id: await miId(), accion: activo ? 'empleado_reactivado' : 'empleado_dado_de_baja',
        tabla: 'empleados', registro_id: id,
      })
    },

    async solicitudesPendientes() {
      const { data, error } = await sb.from('solicitudes_cambio')
        .select('*, empleados(nombres, apellidos)').eq('estado', 'pendiente').order('creada_en')
      fallo(error)
      return ((data ?? []) as Fila[]).map(aSolicitud)
    },

    async resolverSolicitud(id, aprobar, motivo) {
      const { error } = await sb.rpc('resolver_solicitud', {
        p_id: id, p_aprobar: aprobar, p_motivo: motivo,
      })
      fallo(error)
    },

    async altaEmpleado(d: DatosAlta) {
      const { data, error } = await sb.functions.invoke('crear-empleado', { body: d })
      fallo(error)
      const resp = data as { error?: string } | null
      if (resp?.error) throw new Error(resp.error)
    },

    async todasPreferencias() {
      const [emp, pref] = await Promise.all([
        sb.from('empleados').select('*').eq('activo', true),
        sb.from('preferencias').select('*').eq('completada', true),
      ])
      fallo(emp.error); fallo(pref.error)
      const empleados = ((emp.data ?? []) as Fila[]).map((f) => camel<Empleado>(f))
      return ((pref.data ?? []) as Fila[]).flatMap((f) => {
        const empleado = empleados.find((e) => e.id === f.empleado_id)
        return empleado
          ? [{ empleado, preferencias: conTextos<Preferencias>(PREFERENCIAS_VACIAS, f) }]
          : []
      })
    },
  }
}
