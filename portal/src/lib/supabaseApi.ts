import { createClient } from '@supabase/supabase-js'
import type { Api, CambiosEmpleado } from './api'
import { FINANCIEROS_VACIOS, PREFERENCIAS_VACIAS, valorActual } from './campos'
import { errorDeArchivoPago, errorDePago } from './pagos'
import { esVisible, ordenarPostulacionesPorCalidad, respuestasVisibles, slugDe } from './reclutamiento'
import { errorDeImagen } from './utiles'
import { hoyISO } from './vacaciones'
import type {
  BorradorEvaluacion, BorradorPlantillaTecnica, Compensacion, DatosAlta, DatosPrimerIngreso, DocumentoPago, Empleado,
  EntrevistaAsignada, EvaluacionEntrevista, FaseEntrevista, FichaAdmin, FichaCompleta, Financieros,
  FormularioReclutamiento, MiembroEquipo, Pago, PlantillaRubricaTecnica, Postulacion, Preferencias, Solicitud, SolicitudVacaciones,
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

  // Los mensajes que escribimos nosotros en las funciones del servidor (código P0001) se muestran tal cual.
  // Cualquier otro error técnico va a la consola y al usuario se le da un mensaje sencillo,
  // para no revelar nombres de tablas, reglas internas ni detalles de la base de datos.
  const fallo = (error: { message: string; code?: string; status?: number } | null) => {
    if (!error) return
    const codigo = error.code ?? ''
    if (codigo === 'P0001') throw new Error(error.message)
    console.error('Error del servidor:', error)
    if (codigo === 'weak_password') throw new Error('La contraseña es demasiado débil. Usa una más larga y variada.')
    if (codigo === 'same_password') throw new Error('Elige una contraseña distinta a la anterior.')
    if (error.status === 429 || codigo.includes('rate_limit')) throw new Error('Demasiados intentos. Espera unos minutos e inténtalo de nuevo.')
    if (codigo === '42501' || error.status === 403) throw new Error('No tienes permiso para realizar esta acción.')
    if (codigo === 'PGRST301' || error.status === 401) throw new Error('Tu sesión expiró. Vuelve a iniciar sesión.')
    if (codigo === '23505') throw new Error('Ese dato ya existe.')
    if (codigo === '23514' || codigo === '22P02') throw new Error('Los datos enviados no son válidos.')
    throw new Error('No se pudo completar la acción. Inténtalo de nuevo; si el problema sigue, contacta al administrador.')
  }

  const miId = async (): Promise<string> => {
    const { data } = await sb.auth.getSession()
    const id = data.session?.user.id
    if (!id) throw new Error('Sesión no iniciada')
    return id
  }

  const empleadoPorId = async (id: string): Promise<Empleado | null> => {
    const [emp, pref] = await Promise.all([
      sb.from('empleados').select('*').eq('id', id).maybeSingle(),
      sb.from('preferencias').select('completada').eq('empleado_id', id).maybeSingle(),
    ])
    fallo(emp.error); fallo(pref.error)
    if (!emp.data) return null
    return {
      ...camel<Empleado>(emp.data as Fila),
      preferenciasCompletadas: Boolean((pref.data as Fila | null)?.completada),
    }
  }

  const EXTENSION_IMAGEN = /^(jpe?g|png|webp)$/

  const mapaTextos = (crudo: unknown): Record<string, string> => {
    if (!crudo || typeof crudo !== 'object' || Array.isArray(crudo)) return {}
    const limpio: Record<string, string> = {}
    for (const [k, v] of Object.entries(crudo as Record<string, unknown>)) {
      if (typeof v === 'string') limpio[k] = v
      else if (typeof v === 'number' || typeof v === 'boolean') limpio[k] = String(v)
    }
    return limpio
  }

  const archivosValidos = (crudo: unknown): Record<string, { ruta: string; nombre: string }> => {
    if (!crudo || typeof crudo !== 'object' || Array.isArray(crudo)) return {}
    const limpio: Record<string, { ruta: string; nombre: string }> = {}
    for (const [k, v] of Object.entries(crudo as Record<string, unknown>)) {
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        const obj = v as Record<string, unknown>
        if (typeof obj.ruta === 'string' && obj.ruta.trim()) {
          limpio[k] = {
            ruta: obj.ruta.trim(),
            nombre: typeof obj.nombre === 'string' && obj.nombre.trim() ? obj.nombre.trim() : 'archivo',
          }
        }
      }
    }
    return limpio
  }

  // Enlaces temporales (5 min) al último archivo de cada tipo: uno para ver y otro para descargar.
  const urlsDeDocumento = async (
    id: string, tipo: 'cedula' | 'rif' | 'foto_perfil', nombreDescarga: string,
  ): Promise<{ ver: string | null; descarga: string | null }> => {
    const { data } = await sb.from('documentos').select('ruta').eq('empleado_id', id)
      .eq('tipo', tipo).order('subido_en', { ascending: false }).limit(1).maybeSingle()
    if (!data) return { ver: null, descarga: null }
    const ruta = String((data as Fila).ruta ?? '')
    if (!ruta.startsWith(`${id}/`)) return { ver: null, descarga: null }
    const bucket = sb.storage.from('documentos')
    const extCruda = ruta.split('.').pop()?.toLowerCase() ?? ''
    const extension = EXTENSION_IMAGEN.test(extCruda) ? extCruda : 'jpg'
    const [ver, descarga] = await Promise.all([
      bucket.createSignedUrl(ruta, 300),
      bucket.createSignedUrl(ruta, 300, { download: `${nombreDescarga}.${extension}` }),
    ])
    return { ver: ver.data?.signedUrl ?? null, descarga: descarga.data?.signedUrl ?? null }
  }

  // Cada subida usa un nombre nuevo: se conserva el historial y no choca con la anterior.
  const subirDocumento = async (id: string, tipo: 'cedula' | 'rif' | 'foto_perfil', archivo: File) => {
    const problema = errorDeImagen(archivo)
    if (problema) throw new Error(problema)
    const extCruda = archivo.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') ?? ''
    const ext = EXTENSION_IMAGEN.test(extCruda) ? extCruda : 'jpg'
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

  const aFormulario = (f: Fila): FormularioReclutamiento => {
    const conteo = (f.postulaciones as { count: number }[] | undefined)?.[0]?.count ?? 0
    const cruda = f.formularios_reclutamiento_config
    const cfg = (Array.isArray(cruda) ? cruda[0] : cruda) as Fila | null | undefined
    const base = camel<FormularioReclutamiento>(f)
    return {
      ...base,
      totalPostulaciones: conteo,
      supervisorId: (cfg?.supervisor_id as string | null) ?? '',
      ceoId: (cfg?.ceo_id as string | null) ?? '',
      salarioReferencia: (cfg?.salario_referencia as string | null) ?? '',
      preguntasTecnicas: Array.isArray(cfg?.preguntas_tecnicas) ? (cfg.preguntas_tecnicas as string[]) : [],
    }
  }

  const aEvaluaciones = (cruda: unknown): Partial<Record<FaseEntrevista, EvaluacionEntrevista>> => {
    if (!Array.isArray(cruda)) return {}
    const mapa: Partial<Record<FaseEntrevista, EvaluacionEntrevista>> = {}
    for (const item of cruda as Fila[]) {
      if (!item || typeof item !== 'object') continue
      const fase = item.fase as FaseEntrevista
      const puntajesCrudos = (item.puntajes && typeof item.puntajes === 'object' && !Array.isArray(item.puntajes))
        ? (item.puntajes as Record<string, unknown>) : {}
      const puntajes: Record<string, number> = {}
      for (const [k, v] of Object.entries(puntajesCrudos)) {
        const n = Number(v)
        if (Number.isInteger(n) && n >= 1 && n <= 5) puntajes[k] = n
      }
      mapa[fase] = {
        fase,
        evaluadorId: typeof item.evaluador_id === 'string' ? item.evaluador_id : '',
        evaluadorNombre: typeof item.evaluador_nombre === 'string' ? item.evaluador_nombre : '',
        respuestas: mapaTextos(item.respuestas),
        puntajes,
        promedio: Number(item.promedio ?? 0),
        avanza: typeof item.avanza === 'boolean' ? item.avanza : null,
        comentarios: typeof item.comentarios === 'string' ? item.comentarios : '',
        actualizadaEn: typeof item.actualizada_en === 'string' ? item.actualizada_en : '',
      }
    }
    return mapa
  }

  const aPostulacion = (f: Fila, urls: Map<string, { ver: string; descarga: string }>): Postulacion => {
    const base = camel<Postulacion>(f)
    const guardados = archivosValidos(f.archivos)
    const checklistCrudo = (f.onboarding_checklist && typeof f.onboarding_checklist === 'object' && !Array.isArray(f.onboarding_checklist))
      ? (f.onboarding_checklist as Record<string, unknown>) : {}
    const onboardingChecklist: Record<string, boolean> = {}
    for (const [k, v] of Object.entries(checklistCrudo)) {
      if (typeof v === 'boolean') onboardingChecklist[k] = v
    }
    return {
      ...base,
      respuestas: mapaTextos(f.respuestas),
      puntajePromedio: f.puntaje_promedio !== null && f.puntaje_promedio !== undefined ? Number(f.puntaje_promedio) : null,
      entrevistadorTecnicoId: typeof f.entrevistador_tecnico_id === 'string' ? f.entrevistador_tecnico_id : '',
      entrevistadorCeoId: typeof f.entrevistador_ceo_id === 'string' ? f.entrevistador_ceo_id : '',
      ofertaEnviadaEn: typeof f.oferta_enviada_en === 'string' ? f.oferta_enviada_en : '',
      motivoDescarte: typeof f.motivo_descarte === 'string' ? f.motivo_descarte : '',
      onboardingChecklist,
      evaluaciones: aEvaluaciones(f.postulacion_evaluaciones),
      archivos: Object.fromEntries(Object.entries(guardados).map(([preguntaId, a]) => [
        preguntaId, { nombre: a.nombre, ver: urls.get(a.ruta)?.ver ?? '', descarga: urls.get(a.ruta)?.descarga ?? '' },
      ])),
    }
  }

  const leerFormularioPublico = async (slug: string): Promise<FormularioReclutamiento | null> => {
    // Usa la RPC pública que solo expone los 9 campos necesarios (nunca enlace_agenda ni creado_por).
    const { data, error } = await sb.rpc('formulario_publico_por_slug', { p_slug: slug })
    fallo(error)
    const fila = Array.isArray(data) ? (data[0] as Fila | undefined) : (data as Fila | null)
    return fila ? aFormulario(fila) : null
  }

  // Enlaces temporales (5 min) para ver y descargar archivos de un bucket privado, en dos llamadas en bloque.
  const firmarRutas = async (bucket: string, rutas: string[]) => {
    const urls = new Map<string, { ver: string; descarga: string }>()
    if (rutas.length === 0) return urls
    const almacen = sb.storage.from(bucket)
    const [ver, descarga] = await Promise.all([
      almacen.createSignedUrls(rutas, 300),
      almacen.createSignedUrls(rutas, 300, { download: true }),
    ])
    for (const v of ver.data ?? []) {
      if (v.path && v.signedUrl) urls.set(v.path, { ver: v.signedUrl, descarga: v.signedUrl })
    }
    for (const d of descarga.data ?? []) {
      const previo = d.path ? urls.get(d.path) : undefined
      if (previo && d.signedUrl) previo.descarga = d.signedUrl
    }
    return urls
  }

  const rutasDePagos = (filas: Fila[]) =>
    filas.flatMap((f) => [f.factura_ruta, f.retencion_ruta]).filter((r): r is string => typeof r === 'string' && r !== '')

  const aPago = (f: Fila, urls: Map<string, { ver: string; descarga: string }>): Pago => {
    const documento = (ruta: unknown, nombre: unknown): DocumentoPago | null => {
      if (typeof ruta !== 'string' || !ruta) return null
      const u = urls.get(ruta)
      return { nombre: String(nombre ?? ''), ver: u?.ver ?? '', descarga: u?.descarga ?? '' }
    }
    return {
      id: f.id as string, empleadoId: f.empleado_id as string, periodo: String(f.periodo).slice(0, 10),
      montoBase: Number(f.monto_base ?? 0), bono: Number(f.bono ?? 0), conceptoBono: (f.concepto_bono as string | null) ?? '',
      total: Number(f.total ?? 0), moneda: (f.moneda as string | null) ?? 'USD', fechaPago: (f.fecha_pago as string | null) ?? '',
      estado: f.estado as Pago['estado'], factura: documento(f.factura_ruta, f.factura_nombre),
      retencion: documento(f.retencion_ruta, f.retencion_nombre), avisoEnviadoEn: (f.aviso_enviado_en as string | null) ?? '',
    }
  }

  return {
    modo: 'supabase',

    async sesion() {
      const { data } = await sb.auth.getSession()
      const id = data.session?.user.id
      if (!id) return null
      const e = await empleadoPorId(id)
      if (!e || !e.activo) {
        await sb.auth.signOut()
        return null
      }
      return e
    },

    onCambioSesion(cb) {
      const { data } = sb.auth.onAuthStateChange((evento) => {
        if (evento === 'PASSWORD_RECOVERY') cb('recovery')
        else if (evento === 'SIGNED_IN') cb('signed_in')
        else if (evento === 'SIGNED_OUT') cb('signed_out')
      })
      return () => data.subscription.unsubscribe()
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
      // El trigger trg_sincronizar_cambio_clave_auth en auth.users limpia debe_cambiar_clave
      // y audita clave_cambiada automáticamente solo cuando cambia encrypted_password.
      const { error } = await sb.auth.updateUser({ password: nueva })
      fallo(error)
    },

    async enviarBienvenidaPrimerAcceso() {
      await sb.functions.invoke('enviar-correo', {
        body: { accion: 'bienvenida_primer_acceso' },
      })
    },

    async miFicha() { return fichaDe(await miId()) },

    async completarPrimerIngreso(d: DatosPrimerIngreso) {
      const numeroCuenta = d.financieros.cuentaNumero.replace(/\D/g, '')
      if (!d.financieros.cuentaBanco.trim() || numeroCuenta.length < 20) {
        throw new Error('Indica el banco y un número de cuenta de al menos 20 dígitos.')
      }
      const id = await miId()
      const perfil = await sb.rpc('completar_perfil', {
        p_ci: d.ci, p_rif: d.rif, p_fecha_nacimiento: d.fechaNacimiento, p_correo_personal: d.correoPersonal,
        p_telefono: d.telefono, p_pais: d.pais, p_ciudad: d.ciudad,
      })
      fallo(perfil.error)
      const fin = await sb.from('datos_financieros').insert({
        empleado_id: id, ...snake({ ...d.financieros, cuentaNumero: numeroCuenta }),
      })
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

    async confirmarDatosBancariosIniciales(f) {
      const { error } = await sb.rpc('confirmar_datos_bancarios_iniciales', {
        p_cuenta_banco: f.cuentaBanco,
        p_cuenta_numero: f.cuentaNumero,
        p_cuenta_tipo: f.cuentaTipo,
        p_otro_metodo_pago: f.otroMetodoPago,
      })
      fallo(error)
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

    async misVacaciones() {
      const id = await miId()
      const { data, error } = await sb.from('vacaciones_solicitudes').select('*')
        .eq('empleado_id', id).order('fecha_inicio', { ascending: false })
      fallo(error)
      return ((data ?? []) as Fila[]).map((f) => camel<SolicitudVacaciones>(f))
    },

    async solicitarVacaciones(inicio, fin, dias, pocaAnticipacion, nota) {
      const { error } = await sb.from('vacaciones_solicitudes').insert({
        empleado_id: await miId(), fecha_inicio: inicio, fecha_fin: fin, dias,
        poca_anticipacion: pocaAnticipacion, nota: nota.trim() || null,
      })
      fallo(error)
    },

    async cancelarVacaciones(id) {
      const { error } = await sb.rpc('cancelar_vacaciones', { p_id: id })
      fallo(error)
    },

    async miEquipo() {
      const { data, error } = await sb.rpc('mi_equipo')
      fallo(error)
      return ((data ?? []) as Fila[]).map((f): MiembroEquipo => ({
        id: f.id as string, nombre: `${f.nombres as string} ${f.apellidos as string}`, cargo: (f.cargo as string) ?? '',
        telefono: (f.telefono as string | null) ?? '', correo: (f.correo_corporativo as string | null) ?? '',
      }))
    },

    async vacacionesDelEquipo() {
      // La seguridad por fila entrega solo lo que esta persona puede ver (su equipo o, si es admin, todo).
      const { data, error } = await sb.from('vacaciones_solicitudes').select('*').order('fecha_inicio')
      fallo(error)
      return ((data ?? []) as Fila[]).map((f) => camel<SolicitudVacaciones>(f))
    },

    async resolverVacaciones(id, aprobar, motivo, contraoferta) {
      const { error } = await sb.rpc('resolver_vacaciones', {
        p_id: id, p_aprobar: aprobar, p_motivo: motivo,
        p_contra_inicio: contraoferta?.inicio ?? null, p_contra_fin: contraoferta?.fin ?? null, p_contra_dias: contraoferta?.dias ?? null,
      })
      fallo(error)
    },

    async responderContraofertaVacaciones(id, aceptar) {
      const { error } = await sb.rpc('responder_contraoferta_vacaciones', { p_id: id, p_aceptar: aceptar })
      fallo(error)
    },

    formularioPublico: leerFormularioPublico,

    async enviarPostulacion(slug, respuestas, enviados, versionPrivacidad) {
      const f = await leerFormularioPublico(slug)
      if (!f) throw new Error('Este formulario no está disponible')
      const id = crypto.randomUUID()
      const archivos: Record<string, { ruta: string; nombre: string }> = {}
      for (const [preguntaId, archivo] of Object.entries(enviados)) {
        const pregunta = f.preguntas.find((p) => p.id === preguntaId)
        if (!pregunta || !esVisible(pregunta, f.tipo, respuestas)) continue
        const ext = archivo.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin'
        const ruta = `${id}/${preguntaId.replace(/[^a-zA-Z0-9_-]/g, '')}.${ext}`
        const subida = await sb.storage.from('postulaciones').upload(ruta, archivo, { upsert: false })
        fallo(subida.error)
        archivos[preguntaId] = { ruta, nombre: archivo.name }
      }
      const limpias = respuestasVisibles(f.preguntas, f.tipo, respuestas)
      const { error } = await sb.from('postulaciones').insert({
        id, formulario_id: f.id, nombre: limpias.nombre ?? '', correo: limpias.correo ?? '',
        respuestas: limpias, archivos, version_privacidad: versionPrivacidad,
      })
      fallo(error)
    },

    async listarFormularios() {
      const { data, error } = await sb.from('formularios_reclutamiento')
        .select('*, postulaciones(count), formularios_reclutamiento_config(*)')
        .order('creado_en', { ascending: false })
      fallo(error)
      return ((data ?? []) as Fila[]).map(aFormulario)
    },

    async obtenerFormulario(id) {
      const { data, error } = await sb.from('formularios_reclutamiento')
        .select('*, postulaciones(count), formularios_reclutamiento_config(*)')
        .eq('id', id).single()
      fallo(error)
      return aFormulario(data as Fila)
    },

    async guardarFormulario(b) {
      const campos = {
        titulo: b.titulo.trim(), cargo: b.cargo.trim(), tipo: b.tipo, modalidad: b.modalidad,
        enlace_agenda: b.enlaceAgenda.trim() || null, preguntas: b.preguntas,
      }
      let formularioId = b.id ?? ''
      if (formularioId) {
        const { error } = await sb.from('formularios_reclutamiento').update(campos).eq('id', formularioId)
        fallo(error)
      } else {
        const { data, error } = await sb.from('formularios_reclutamiento')
          .insert({ ...campos, slug: slugDe(b.titulo), creado_por: await miId() }).select('id').single()
        fallo(error)
        formularioId = (data as Fila).id as string
      }
      const cfg = await sb.from('formularios_reclutamiento_config').upsert({
        formulario_id: formularioId,
        supervisor_id: b.supervisorId || null,
        ceo_id: b.ceoId || null,
        salario_referencia: b.salarioReferencia.trim() || null,
        preguntas_tecnicas: b.preguntasTecnicas.map((p) => p.trim()).filter(Boolean).slice(0, 10),
        actualizado_en: new Date().toISOString(),
      })
      fallo(cfg.error)
      return formularioId
    },

    async cambiarEstadoFormulario(id, estado) {
      const { error } = await sb.from('formularios_reclutamiento').update({ estado }).eq('id', id)
      fallo(error)
    },

    async listarPostulaciones(formularioId) {
      const { data, error } = await sb.from('postulaciones')
        .select('*, postulacion_evaluaciones(*)')
        .eq('formulario_id', formularioId).order('creada_en', { ascending: false })
      fallo(error)
      const filas = (data ?? []) as Fila[]
      const rutas = filas.flatMap((f) => Object.values(archivosValidos(f.archivos)).map((a) => a.ruta))
      const urls = await firmarRutas('postulaciones', rutas)
      return ordenarPostulacionesPorCalidad(filas.map((f) => aPostulacion(f, urls)))
    },

    async invitarEntrevista(id) {
      const { error } = await sb.rpc('invitar_a_entrevista', { p_id: id })
      fallo(error)
    },

    async actualizarPostulacion(id, estado, notas) {
      const { error } = await sb.from('postulaciones').update({ estado, notas: notas.trim() || null }).eq('id', id)
      fallo(error)
    },

    async asignarEntrevistadores(postulacionId, tecnicoId, ceoId) {
      const { error } = await sb.from('postulaciones').update({
        entrevistador_tecnico_id: tecnicoId || null,
        entrevistador_ceo_id: ceoId || null,
      }).eq('id', postulacionId)
      fallo(error)
    },

    async guardarEvaluacion(postulacionId, ev: BorradorEvaluacion) {
      const { error } = await sb.rpc('guardar_evaluacion_postulacion', {
        p_postulacion_id: postulacionId,
        p_fase: ev.fase,
        p_respuestas: ev.respuestas,
        p_puntajes: ev.puntajes,
        p_avanza: ev.avanza,
        p_comentarios: ev.comentarios.trim() || null,
        p_avanzar_estado: ev.avanzarEstado ?? true,
      })
      fallo(error)
    },

    async enviarCorreoReclutamiento(postulacionId, tipo, asunto, cuerpo, motivoDescarte) {
      const { data, error } = await sb.functions.invoke('enviar-correo', {
        body: {
          accion: 'reclutamiento',
          postulacionId,
          tipo,
          asunto,
          cuerpo,
          motivoDescarte: motivoDescarte ?? null,
        },
      })
      if (error || data?.error) throw new Error(data?.error ?? error?.message ?? 'No se pudo enviar el correo')
    },

    async registrarCorreoReclutamiento(postulacionId, tipo, motivoDescarte) {
      const { error } = await sb.rpc('registrar_correo_reclutamiento', {
        p_postulacion_id: postulacionId,
        p_tipo: tipo,
        p_motivo_descarte: motivoDescarte?.trim() || null,
      })
      fallo(error)
    },

    async actualizarOnboarding(postulacionId, checklist) {
      const { error } = await sb.from('postulaciones')
        .update({ onboarding_checklist: checklist }).eq('id', postulacionId)
      fallo(error)
    },

    async listarPlantillasTecnicas(): Promise<PlantillaRubricaTecnica[]> {
      const { data, error } = await sb.from('plantillas_rubrica_tecnica')
        .select('*')
        .order('nombre')
      fallo(error)
      return ((data ?? []) as Fila[]).map((f) => ({
        id: String(f.id ?? ''),
        nombre: String(f.nombre ?? ''),
        area: String(f.area ?? ''),
        descripcion: String(f.descripcion ?? ''),
        preguntas: Array.isArray(f.preguntas) ? f.preguntas.map((x) => String(x)).filter(Boolean) : [],
        actualizadoEn: String(f.actualizado_en ?? ''),
      }))
    },

    async guardarPlantillaTecnica(p: BorradorPlantillaTecnica): Promise<PlantillaRubricaTecnica> {
      const preguntasLimpias = p.preguntas.map((q) => q.trim()).filter(Boolean).slice(0, 10)
      const campos = {
        nombre: p.nombre.trim(),
        area: p.area.trim() || null,
        descripcion: p.descripcion.trim() || null,
        preguntas: preguntasLimpias,
        actualizado_en: new Date().toISOString(),
      }
      if (!campos.nombre) throw new Error('Escribe un nombre para la plantilla técnica.')
      if (preguntasLimpias.length === 0) throw new Error('Agrega al menos una pregunta técnica.')
      let fila: Fila
      if (p.id) {
        const { data, error } = await sb.from('plantillas_rubrica_tecnica')
          .update(campos).eq('id', p.id).select('*').single()
        fallo(error)
        fila = data as Fila
      } else {
        const { data, error } = await sb.from('plantillas_rubrica_tecnica')
          .insert({ ...campos, creado_por: await miId() }).select('*').single()
        fallo(error)
        fila = data as Fila
      }
      return {
        id: String(fila.id ?? ''),
        nombre: String(fila.nombre ?? ''),
        area: String(fila.area ?? ''),
        descripcion: String(fila.descripcion ?? ''),
        preguntas: Array.isArray(fila.preguntas) ? fila.preguntas.map((x) => String(x)).filter(Boolean) : [],
        actualizadoEn: String(fila.actualizado_en ?? ''),
      }
    },

    async eliminarPlantillaTecnica(id: string) {
      const { error } = await sb.from('plantillas_rubrica_tecnica').delete().eq('id', id)
      fallo(error)
    },

    async misEntrevistasAsignadas(): Promise<EntrevistaAsignada[]> {
      const yo = await miId()
      const { data, error } = await sb.from('postulaciones')
        .select('*, postulacion_evaluaciones(*)')
        .or(`entrevistador_tecnico_id.eq.${yo},entrevistador_ceo_id.eq.${yo}`)
        .not('estado', 'in', '(descartada,contratada)')
      fallo(error)
      const filas = (data ?? []) as Fila[]
      const formIds = [...new Set(filas.map((f) => String(f.formulario_id ?? '')).filter(Boolean))]
      const mapaForms = new Map<string, Fila>()
      if (formIds.length > 0) {
        const { data: formsData, error: formsError } = await sb.rpc('formularios_para_entrevistador', { p_ids: formIds })
        fallo(formsError)
        for (const fm of (formsData ?? []) as Fila[]) {
          mapaForms.set(String(fm.id ?? ''), fm)
        }
      }
      const rutas = filas.flatMap((f) => Object.values(archivosValidos(f.archivos)).map((a) => a.ruta))
      const urls = await firmarRutas('postulaciones', rutas)
      const resultado: EntrevistaAsignada[] = []
      for (const f of filas) {
        const post = aPostulacion(f, urls)
        const formFila = mapaForms.get(post.formularioId)
        if (!formFila) continue
        const form = aFormulario({
          ...formFila,
          formularios_reclutamiento_config: { preguntas_tecnicas: formFila.preguntas_tecnicas },
        })
        const resumenForm = {
          id: form.id, titulo: form.titulo, cargo: form.cargo, tipo: form.tipo, modalidad: form.modalidad,
          preguntas: form.preguntas, preguntasTecnicas: form.preguntasTecnicas, salarioReferencia: '',
        }
        if (post.entrevistadorTecnicoId === yo && (post.estado === 'entrevista_tecnica' || Boolean(post.evaluaciones.tecnica))) {
          resultado.push({ postulacion: post, formulario: resumenForm, faseAsignada: 'tecnica', yaEvaluada: Boolean(post.evaluaciones.tecnica) })
        }
        if (post.entrevistadorCeoId === yo && (post.estado === 'entrevista_ceo' || post.estado === 'oferta' || Boolean(post.evaluaciones.ceo))) {
          resultado.push({ postulacion: post, formulario: resumenForm, faseAsignada: 'ceo', yaEvaluada: Boolean(post.evaluaciones.ceo) })
        }
      }
      return resultado.sort((a, b) => Number(a.yaEvaluada) - Number(b.yaEvaluada) || (b.postulacion.puntajePromedio ?? -1) - (a.postulacion.puntajePromedio ?? -1))
    },

    async misPagos() {
      // La seguridad por fila solo entrega a cada persona sus pagos ya marcados como pagados.
      const { data, error } = await sb.from('pagos').select('*')
        .eq('empleado_id', await miId()).order('periodo', { ascending: false })
      fallo(error)
      const filas = (data ?? []) as Fila[]
      const urls = await firmarRutas('pagos', rutasDePagos(filas))
      return filas.map((f) => aPago(f, urls))
    },

    async pagosDelMes(periodo) {
      const [emp, pag] = await Promise.all([
        sb.from('empleados').select('*').eq('activo', true).order('apellidos'),
        sb.from('pagos').select('*').eq('periodo', periodo),
      ])
      fallo(emp.error); fallo(pag.error)
      const filas = (pag.data ?? []) as Fila[]
      const urls = await firmarRutas('pagos', rutasDePagos(filas))
      return ((emp.data ?? []) as Fila[]).map((f) => {
        const empleado = camel<Empleado>(f)
        const fila = filas.find((p) => p.empleado_id === empleado.id)
        return { empleado, pago: fila ? aPago(fila, urls) : null }
      })
    },

    async datosDePago(id) {
      const [empleado, fin] = await Promise.all([
        empleadoPorId(id),
        sb.from('datos_financieros').select('*').eq('empleado_id', id).maybeSingle(),
      ])
      fallo(fin.error)
      if (!empleado) throw new Error('Empleado no encontrado')
      return { empleado, financieros: conTextos<Financieros>(FINANCIEROS_VACIOS, fin.data as Fila | null) }
    },

    async guardarPago(b, factura, retencion) {
      const problema = errorDePago(b)
      if (problema) throw new Error(problema)
      for (const f of [factura, retencion]) {
        const mal = f ? errorDeArchivoPago(f) : ''
        if (mal) throw new Error(mal)
      }
      const subir = async (archivo: File, tipo: 'factura' | 'retencion') => {
        const ext = archivo.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin'
        const ruta = `${b.empleadoId}/${b.periodo.slice(0, 7)}/${tipo}-${Date.now()}.${ext}`
        const subida = await sb.storage.from('pagos').upload(ruta, archivo, { upsert: false })
        fallo(subida.error)
        return ruta
      }
      const campos: Fila = {
        empleado_id: b.empleadoId, periodo: b.periodo, monto_base: b.montoBase, bono: b.bono,
        concepto_bono: b.bono > 0 ? b.conceptoBono.trim() : null, moneda: b.moneda.trim().toUpperCase(),
        estado: b.estado, fecha_pago: b.fechaPago || (b.estado === 'pagado' ? hoyISO() : null),
      }
      if (factura) { campos.factura_ruta = await subir(factura, 'factura'); campos.factura_nombre = factura.name }
      if (retencion) { campos.retencion_ruta = await subir(retencion, 'retencion'); campos.retencion_nombre = retencion.name }
      const { error } = await sb.from('pagos').upsert(campos, { onConflict: 'empleado_id,periodo' })
      fallo(error)
    },

    async prepararMesDePagos(periodo) {
      const { data, error } = await sb.rpc('preparar_pagos_mes', { p_periodo: periodo })
      fallo(error)
      return Number(data ?? 0)
    },

    async enviarAvisoPago(id) {
      const { data, error } = await sb.functions.invoke('enviar-correo', {
        body: { accion: 'aviso_pago', pagoId: id },
      })
      if (error || data?.error) {
        // Si aún no hay SMTP configurado en Edge Functions, registramos igualmente el aviso pendiente.
        if (typeof data?.error === 'string' && data.error.includes('SMTP_USER')) {
          const { error: errRpc } = await sb.rpc('avisar_pago', { p_id: id })
          fallo(errRpc)
          return
        }
        throw new Error(data?.error ?? error?.message ?? 'No se pudo enviar el aviso de pago')
      }
    },

    async listarEmpleados() {
      const emp = (await sb.from('empleados').select('*').order('apellidos'))
      fallo(emp.error)
      return ((emp.data ?? []) as Fila[]).map((f) => ({
        ...camel<Empleado>(f),
        preferenciasCompletadas: true,
      }))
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
      const fila = snake(cambios)
      if ('supervisor_id' in fila && !fila.supervisor_id) fila.supervisor_id = null
      if ('departamento' in fila && typeof fila.departamento === 'string') fila.departamento = fila.departamento.trim() || null
      const { error } = await sb.from('empleados').update(fila).eq('id', id)
      fallo(error)
      await sb.from('auditoria').insert({
        usuario_id: await miId(), accion: 'empleado_editado', tabla: 'empleados',
        registro_id: id, detalle: cambios,
      })
    },

    async asignarResponsableDepartamento(departamento, supervisorId) {
      const { data, error } = await sb.rpc('asignar_responsable_departamento', {
        p_departamento: departamento.trim(),
        p_supervisor_id: supervisorId || null,
      })
      fallo(error)
      return Number(data ?? 0)
    },

    async cambiarActivo(id, activo) {
      const { data, error } = await sb.functions.invoke('gestionar-acceso', {
        body: { empleadoId: id, activo },
      })
      if (error || data?.error) throw new Error(data?.error ?? error?.message ?? 'No se pudo actualizar el acceso del empleado')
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
