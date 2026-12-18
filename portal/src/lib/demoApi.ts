import type { Api, CambiosEmpleado } from './api'
import {
  CAMPOS_SOLICITABLES, FINANCIEROS_VACIOS, PREGUNTAS_LISTA, PREFERENCIAS_VACIAS,
  grupoDeCampo, valorActual,
} from './campos'
import { aFecha, contarHabiles, hoyISO, sumarDias, validarSolicitud } from './vacaciones'
import {
  calcularPromedioBloques, calcularPromedioGlobal, esVisible, ordenarPostulacionesPorCalidad,
  preguntasPorDefecto, respuestasVisibles, slugDe, validarPostulacion,
} from './reclutamiento'
import { VERSION_PRIVACIDAD } from './privacidad'
import { errorDeArchivoPago, errorDePago, mesAnterior, periodoActual } from './pagos'
import type {
  BorradorEvaluacion, BorradorPago, BorradorPlantillaTecnica, Compensacion, DatosAlta, DatosPrimerIngreso, Empleado,
  EntrevistaAsignada, EvaluacionEntrevista, FaseEntrevista, FichaAdmin, FichaCompleta, Financieros,
  FormularioReclutamiento, Pago, PlantillaRubricaTecnica, Postulacion, Preferencias, Solicitud, SolicitudVacaciones,
} from '../types'

// En el estado se guardan solo los nombres de archivo; el contenido va aparte (ver "archivos").
type PostulacionGuardada = Omit<Postulacion, 'archivos'> & { archivos: Record<string, string> }
type PagoGuardado = Omit<Pago, 'factura' | 'retencion' | 'total'> & { factura: string; retencion: string }

const redondear = (n: number) => Math.round(n * 100) / 100

interface Registro {
  empleado: Empleado
  financieros: Financieros
  preferencias: Preferencias
  compensacion: Compensacion | null
}

interface Estado {
  registros: Registro[]
  solicitudes: Solicitud[]
  vacaciones: SolicitudVacaciones[]
  formularios: FormularioReclutamiento[]
  postulaciones: PostulacionGuardada[]
  pagos: PagoGuardado[]
  plantillasTecnicas?: PlantillaRubricaTecnica[]
}

function plantillasTecnicasDemo(): PlantillaRubricaTecnica[] {
  const ahora = new Date().toISOString()
  return [
    {
      id: 'demo-pt-ventas',
      nombre: 'Ventas',
      area: 'Ventas',
      descripcion: 'Rúbrica técnica para evaluar prospección, manejo de objeciones, seguimiento y cierre consultivo.',
      preguntas: [
        '¿Cómo estructurarías una primera llamada o conversación de descubrimiento con un prospecto interesado en Val-u?',
        'Simulacro breve: el cliente dice que el servicio le parece costoso o que lo pensará después. ¿Cómo manejas esa objeción?',
        '¿Qué herramientas o CRM has usado para hacer seguimiento a leads y evitar que se enfríen oportunidades?',
        'Cuéntanos sobre una meta de ventas exigente que lograste cumplir (o qué aprendiste cuando no la alcanzaste).',
        '¿Qué indicadores clave (KPIs) revisas semanalmente para medir tu propio desempeño comercial?',
      ],
      actualizadoEn: ahora,
    },
    {
      id: 'demo-pt-us',
      nombre: 'User Success',
      area: 'User Success',
      descripcion: 'Rúbrica técnica para evaluar acompañamiento al usuario, retención, empatía y resolución de casos.',
      preguntas: [
        'Si un estudiante o cliente reporta frustración porque siente que no avanza como esperaba, ¿cuál sería tu plan paso a paso?',
        '¿Cómo organizas el seguimiento proactivo de múltiples usuarios para detectar riesgos de abandono antes de que ocurran?',
        'Describe una experiencia resolviendo un problema complejo donde tuviste que coordinar con otras áreas (producto, profesores o soporte).',
        '¿Qué métricas consideras clave para saber si un usuario realmente está teniendo éxito con el servicio?',
        'Caso práctico: redacta o explica cómo darías una respuesta clara, cercana y orientada a solución ante un inconveniente técnico.',
      ],
      actualizadoEn: ahora,
    },
    {
      id: 'demo-pt-diseno',
      nombre: 'Diseñador/a Gráfico / UX',
      area: 'Diseño',
      descripcion: 'Rúbrica técnica para evaluar criterio visual, dominio de herramientas, consistencia de marca e iteración.',
      preguntas: [
        'Muéstranos un proyecto de tu portafolio del que te sientas orgulloso/a: ¿cuál era el objetivo y por qué tomaste esas decisiones visuales?',
        '¿Cuál es tu flujo de trabajo habitual en Figma / suite de diseño desde que recibes un brief hasta la entrega final?',
        '¿Cómo aseguras consistencia con la identidad visual de una marca cuando diseñas piezas para distintos formatos (web, redes, presentaciones)?',
        'Cuéntanos una ocasión en la que recibiste feedback fuerte sobre un diseño y cómo lo integraste sin perder calidad ni plazos.',
        'Caso práctico: ¿qué mejorarías visual o funcionalmente en una pantalla o pieza actual de Val-u?',
      ],
      actualizadoEn: ahora,
    },
  ]
}

// Al cambiar la forma de los datos de demostración se sube la versión y se siembran de nuevo.
const CLAVE_ESTADO = 'valu-demo-estado-v8'
const CLAVE_SESION = 'valu-demo-sesion'
// Archivos de la demostración: clave "{id}:cedula", "{id}:rif" o "{id}:foto".
// Se guardan como data URL en el navegador para que sobrevivan al recargar la página.
const CLAVE_ARCHIVOS = 'valu-demo-archivos'

function cargarArchivos(): [string, string][] {
  try { return JSON.parse(localStorage.getItem(CLAVE_ARCHIVOS) ?? '[]') as [string, string][] } catch { return [] }
}

const archivos = new Map<string, string>(cargarArchivos())

const leerComoUrl = (f: File) => new Promise<string>((ok, mal) => {
  const lector = new FileReader()
  lector.onload = () => ok(String(lector.result))
  lector.onerror = () => mal(lector.error)
  lector.readAsDataURL(f)
})

async function guardarEn(clave: string, f: File) {
  archivos.set(clave, await leerComoUrl(f))
  try { localStorage.setItem(CLAVE_ARCHIVOS, JSON.stringify([...archivos])) } catch { /* sin espacio: queda solo en memoria */ }
}

const guardarArchivo = (id: string, tipo: 'cedula' | 'rif' | 'foto', f: File) => guardarEn(`${id}:${tipo}`, f)

const conTotal = (e: Estado, f: FormularioReclutamiento): FormularioReclutamiento => ({
  ...f, totalPostulaciones: e.postulaciones.filter((p) => p.formularioId === f.id).length,
})

function reclutamientoDemo(): Pick<Estado, 'formularios' | 'postulaciones'> {
  const ahora = new Date().toISOString()
  const formularios: FormularioReclutamiento[] = [
    {
      id: 'demo-form-1', slug: 'disenador-grafico-demo', titulo: 'Buscamos Diseñador/a Gráfico/a',
      cargo: 'Diseñador/a gráfico/a', tipo: 'equipo_interno', modalidad: 'tiempo_completo',
      estado: 'publicado', enlaceAgenda: 'https://calendar.google.com/calendar/appointments/schedules/demo',
      preguntas: preguntasPorDefecto(), creadoEn: ahora, totalPostulaciones: 0,
      supervisorId: 'demo-3', ceoId: 'demo-1',
      salarioReferencia: 'USD 800 – 1.000 mensuales (40 h/sem, 100% remoto)',
      preguntasTecnicas: [
        'Muéstranos un caso real de identidad visual que hayas diseñado desde cero y explica tus decisiones.',
        '¿Cómo organizas componentes y librerías reutilizables en Figma para campañas rápidas?',
        'Si recibes feedback contradictorio del equipo con una entrega urgente, ¿cómo lo resuelves?',
      ],
    },
    {
      id: 'demo-form-2', slug: 'profesores-ingles-demo', titulo: 'Profesores de inglés',
      cargo: 'Profesor/a de inglés', tipo: 'profesor', modalidad: 'medio_tiempo',
      estado: 'borrador', enlaceAgenda: '', preguntas: preguntasPorDefecto(),
      creadoEn: ahora, totalPostulaciones: 0,
      supervisorId: 'demo-3', ceoId: 'demo-1',
      salarioReferencia: 'USD 4 por hora de clase (10-15 h/sem, semipresencial)',
      preguntasTecnicas: [
        'Diseña una dinámica de 5 minutos para explicar un tema financiero a estudiantes de bachillerato.',
        '¿Cómo manejas un grupo disperso o poco participativo en el aula?',
      ],
    },
  ]
  const base = {
    formularioId: 'demo-form-1', archivos: {}, notas: '', creadaEn: ahora, invitadaEn: '',
    entrevistadorTecnicoId: 'demo-3', entrevistadorCeoId: 'demo-1',
    puntajePromedio: null as number | null, ofertaEnviadaEn: '', motivoDescarte: '',
    onboardingChecklist: {} as Record<string, boolean>,
    evaluaciones: {} as Partial<Record<FaseEntrevista, EvaluacionEntrevista>>,
    aceptoPrivacidadEn: ahora, versionPrivacidad: VERSION_PRIVACIDAD,
  }
  const evalThCamila: EvaluacionEntrevista = {
    fase: 'th', evaluadorId: 'demo-1', evaluadorNombre: 'Admin Demo',
    respuestas: {
      b_postulacion: 'Aplica a Diseñadora Gráfica; se enteró por recomendación de Elena Prueba.',
      b_conoce_valu: 'Conoce FEME y el enfoque de educación financiera para colegios.',
      ss_iniciativa: 'Rediseñó el sistema de plantillas de redes en su empleo anterior y redujo los tiempos de entrega a la mitad.',
      op_salario: 'Expectativa de USD 900; cómoda con el rango ofrecido de USD 800-1.000.',
      op_horario: 'Disponibilidad inmediata, horario completo remoto.',
    },
    puntajes: { basicas: 5, cv: 4, soft_skills: 5, operativas: 4 },
    promedio: 4.5, avanza: true,
    comentarios: 'Muy buena comunicación, investigó Val-u antes de la reunión y tiene portafolio sólido.',
    actualizadaEn: ahora,
  }
  const evalTecValentina: EvaluacionEntrevista = {
    fase: 'tecnica', evaluadorId: 'demo-3', evaluadorNombre: 'Marco Ejemplo',
    respuestas: {
      tec_1: 'Excelente criterio visual y dominio de tipografía y contraste.',
      tec_2: 'Maneja Auto Layout y tokens en Figma con soltura.',
      tec_simulacro: 'Propuso mejoras concretas a una pieza de FEME en 15 minutos.',
    },
    puntajes: { dominio_tecnico: 5, resolucion_practica: 5, comunicacion_equipo: 4 },
    promedio: 4.67, avanza: true,
    comentarios: 'Perfil senior y resolutivo; lista para conversar con la CEO.',
    actualizadaEn: ahora,
  }
  const evalThValentina: EvaluacionEntrevista = {
    fase: 'th', evaluadorId: 'demo-1', evaluadorNombre: 'Admin Demo',
    respuestas: {
      b_conoce_valu: 'Siguió el proyecto en Instagram y YouTube antes de postular.',
      op_salario: 'Expectativa USD 950 mensuales, alineada con el presupuesto.',
    },
    puntajes: { basicas: 5, cv: 5, soft_skills: 5, operativas: 5 },
    promedio: 5, avanza: true,
    comentarios: 'Destacó en todas las preguntas de soft skills.',
    actualizadaEn: ahora,
  }
  const postulaciones: PostulacionGuardada[] = [
    {
      ...base, id: 'demo-post-3', nombre: 'Valentina Morales', correo: 'valentina.morales@correo.demo',
      estado: 'entrevista_ceo', invitadaEn: ahora, puntajePromedio: 4.84,
      evaluaciones: { th: evalThValentina, tecnica: evalTecValentina },
      respuestas: {
        correo: 'valentina.morales@correo.demo', nombre: 'Valentina Morales',
        hab_tecnicas: 'Figma, Illustrator, Motion Graphics, Branding',
        hab_interpersonales: 'Proactividad, Comunicación asertiva, Trabajo en equipo',
        telefono: '+58 414 555 0303', recomendado: 'no', ciudad: 'Caracas',
        computadora: 'si', tiene_telefono: 'si', internet: 'Fibra óptica',
        expectativa: '950', expectativa__periodo: 'mensual',
      },
    },
    {
      ...base, id: 'demo-post-1', nombre: 'Camila Rojas', correo: 'camila.rojas@correo.demo',
      estado: 'entrevista_tecnica', invitadaEn: ahora, puntajePromedio: 4.5,
      evaluaciones: { th: evalThCamila },
      respuestas: {
        correo: 'camila.rojas@correo.demo', nombre: 'Camila Rojas', hab_tecnicas: 'Figma, Illustrator, Photoshop',
        hab_interpersonales: 'Comunicación, Trabajo en equipo', telefono: '+58 414 555 0101', recomendado: 'si',
        recomendado__texto: 'Elena Prueba', ciudad: 'Valencia', computadora: 'si', tiene_telefono: 'si',
        internet: 'Fibra óptica', expectativa: '900', expectativa__periodo: 'mensual',
      },
    },
    {
      ...base, id: 'demo-post-2', nombre: 'Diego Fernández', correo: 'diego.fernandez@correo.demo', estado: 'nueva',
      respuestas: {
        correo: 'diego.fernandez@correo.demo', nombre: 'Diego Fernández', hab_tecnicas: 'Photoshop, After Effects',
        hab_interpersonales: 'Liderazgo', telefono: '+58 412 555 0202', recomendado: 'no', ciudad: 'Maracaibo',
        computadora: 'no', tiene_telefono: 'si', internet: 'Fibra aérea', expectativa: '12', expectativa__periodo: 'hora',
      },
    },
  ]
  return { formularios, postulaciones }
}

function nuevoEmpleado(
  n: number, nombres: string, apellidos: string, cargo: string, pais: string,
  ciudad: string, nacimiento: string, ingreso: string, rol: Empleado['rol'] = 'empleado',
  completo = true,
): Empleado {
  return {
    id: `demo-${n}`, rol, activo: true, nombres, apellidos,
    ci: completo ? `V-${20000000 + n * 137}` : '',
    rif: completo ? `V-${20000000 + n * 137}-${n}` : '',
    fechaNacimiento: completo ? nacimiento : '', fechaIngreso: ingreso,
    correoPersonal: completo ? `${nombres.toLowerCase()}@correo.demo` : '',
    correoCorporativo: `${nombres.toLowerCase()}.${apellidos.toLowerCase()}@demo.test`,
    telefono: completo ? `+58 412 000 ${1000 + n}` : '', pais: completo ? pais : '',
    ciudad: completo ? ciudad : '', cargo, departamento: '', perfilCompleto: completo,
    debeCambiarClave: false, preferenciasCompletadas: completo, supervisorId: '',
  }
}

// Lunes (o la misma fecha, si ya lo es) en o después de la fecha dada.
function lunesDesde(fecha: string): string {
  const dia = aFecha(fecha).getUTCDay()
  return sumarDias(fecha, (8 - dia) % 7)
}

function vacacionDemo(
  id: string, empleado: Empleado, inicio: string, estado: SolicitudVacaciones['estado'], nota: string,
): SolicitudVacaciones {
  const fin = sumarDias(inicio, 4)
  return {
    id, empleadoId: empleado.id, empleadoNombre: `${empleado.nombres} ${empleado.apellidos}`,
    fechaInicio: inicio, fechaFin: fin, dias: contarHabiles(inicio, fin), pocaAnticipacion: false,
    nota, estado, motivoRechazo: '', contraFechaInicio: '', contraFechaFin: '', contraDias: null, creadaEn: new Date().toISOString(),
  }
}

function tomar(opciones: string[], n: number, cuantos: number): string[] {
  return Array.from({ length: cuantos }, (_, i) => opciones[(n * 3 + i * 2) % opciones.length])
    .filter((v, i, a) => a.indexOf(v) === i)
}

function preferenciasDemo(n: number): Preferencias {
  const base: Preferencias = { ...PREFERENCIAS_VACIAS }
  for (const q of PREGUNTAS_LISTA) {
    ;(base[q.clave] as string[]) = tomar(q.sugerencias, n, q.minimo + 1)
  }
  return {
    ...base,
    razonTrabajar: 'Me gusta el ambiente y lo que aprendo cada semana.',
    pelicula: ['Coco', 'Interestelar', 'Up', 'El Padrino'][n % 4],
    serie: ['Friends', 'Dark', 'The Office'][n % 3],
    caricatura: ['Los Simpson', 'Avatar', 'Bob Esponja'][n % 3],
    deporte: ['Béisbol', 'Fútbol', 'Natación'][n % 3],
    equipo: ['Leones del Caracas', 'Real Madrid', 'Magallanes'][n % 3],
    jugadorOPersonaje: ['Messi', 'Serena Williams', 'Goku'][n % 3],
    comida: ['Pasta', 'Arepas', 'Sushi'][n % 3],
    mascotas: n % 2 === 0 ? 'Un perro llamado Max' : '',
    formaDeElogio: ['En privado', 'Frente al equipo', 'Por escrito'][n % 3],
    felicitarCumpleanos: n % 4 !== 0,
    alergiasODisgustos: n % 3 === 0 ? 'Alérgico al maní' : '',
    completada: true,
  }
}

function sembrar(): Estado {
  const hoy = new Date()
  const mes = String(hoy.getMonth() + 1).padStart(2, '0')
  const personas: Empleado[] = [
    nuevoEmpleado(1, 'Admin', 'Demo', 'Gerente General', 'Venezuela', 'Caracas', '1988-03-14', '2021-02-01', 'admin'),
    nuevoEmpleado(2, 'Elena', 'Prueba', 'Diseñadora', 'Venezuela', 'Valencia', `1992-${mes}-18`, '2022-06-15'),
    nuevoEmpleado(3, 'Marco', 'Ejemplo', 'Desarrollador', 'España', 'Madrid', '1990-11-02', '2023-01-09'),
    nuevoEmpleado(4, 'Lucía', 'Muestra', 'Analista', 'Venezuela', 'Maracaibo', '1995-07-23', '2023-09-04'),
    nuevoEmpleado(5, 'Pablo', 'Ficticio', 'Contador', 'Colombia', 'Bogotá', `1987-${mes}-27`, '2020-10-12'),
    nuevoEmpleado(6, 'Sofía', 'Simulada', 'Soporte', 'Venezuela', 'Caracas', '1998-01-30', '2024-03-18'),
    nuevoEmpleado(7, 'Nuevo', 'Ingreso', 'Asistente', '', '', '', '2026-10-26', 'empleado', false),
  ]
  const registros: Registro[] = personas.map((e, i) => ({
    empleado: e,
    financieros: e.perfilCompleto
      ? {
        ...FINANCIEROS_VACIOS, pmBanco: 'Banco Demo', pmTelefono: e.telefono, pmCi: e.ci,
        // Números de cuenta ficticios, solo para ver la pantalla de pagos con datos.
        ...(i % 2 === 0 ? {} : { cuentaBanco: 'Banco Ejemplo', cuentaNumero: `00000000000000000000${i}`, cuentaTipo: 'Corriente' }),
      }
      : { ...FINANCIEROS_VACIOS },
    preferencias: e.perfilCompleto ? preferenciasDemo(i + 1) : { ...PREFERENCIAS_VACIAS },
    compensacion: e.perfilCompleto
      ? { tipo: i % 2 ? 'mensual' : 'por_hora', monto: 12 + i * 3, moneda: 'USD', rsu: '' }
      : null,
  }))
  // Supervisores de demostración: Marco supervisa a Elena y Lucía; Admin supervisa a Marco, Pablo y Sofía.
  const por = (n: number) => registros[n - 1].empleado
  for (const n of [2, 4]) por(n).supervisorId = por(3).id
  for (const n of [3, 5, 6]) por(n).supervisorId = por(1).id

  const hoyTexto = hoyISO(hoy)
  const vacaciones = [
    vacacionDemo('demo-vac-1', por(4), lunesDesde(sumarDias(hoyTexto, 30)), 'pendiente', 'Viaje familiar'),
    vacacionDemo('demo-vac-2', por(6), lunesDesde(sumarDias(hoyTexto, 60)), 'aprobada', ''),
  ]
  // Pagos del mes anterior, ya pagados y sin documentos, para ver la pantalla con historial.
  const anterior = mesAnterior(periodoActual(hoy))
  const pagos: PagoGuardado[] = registros
    .filter((r) => r.empleado.perfilCompleto && r.empleado.rol === 'empleado')
    .map((r, i) => ({
      id: `demo-pago-${i + 1}`, empleadoId: r.empleado.id, periodo: anterior, montoBase: 800 + i * 50,
      bono: i === 0 ? 100 : 0, conceptoBono: i === 0 ? 'Bono de desempeño' : '', moneda: 'USD',
      fechaPago: `${anterior.slice(0, 8)}28`, estado: 'pagado' as const, factura: '', retencion: '',
      avisoEnviadoEn: '',
    }))
  return { registros, solicitudes: [], vacaciones, ...reclutamientoDemo(), pagos, plantillasTecnicas: plantillasTecnicasDemo() }
}

function leer(): Estado {
  try {
    const crudo = localStorage.getItem(CLAVE_ESTADO)
    if (crudo) return JSON.parse(crudo) as Estado
  } catch { /* se siembra de nuevo */ }
  const nuevo = sembrar()
  guardar(nuevo)
  return nuevo
}

function guardar(e: Estado) {
  try { localStorage.setItem(CLAVE_ESTADO, JSON.stringify(e)) } catch { /* sin almacenamiento */ }
}

const pausa = () => new Promise((r) => setTimeout(r, 120))

export function crearDemoApi(): Api {
  const usuarioId = (): string => {
    const id = sessionStorage.getItem(CLAVE_SESION)
    if (!id) throw new Error('Sesión no iniciada')
    return id
  }
  const buscar = (e: Estado, id: string): Registro => {
    const r = e.registros.find((x) => x.empleado.id === id)
    if (!r) throw new Error('Empleado no encontrado')
    return r
  }
  const exigirAdmin = (e: Estado) => {
    if (buscar(e, usuarioId()).empleado.rol !== 'admin') throw new Error('Solo administradores')
  }
  const aPago = (p: PagoGuardado): Pago => {
    const documento = (tipo: 'factura' | 'retencion') => {
      const nombre = p[tipo]
      if (!nombre) return null
      const url = archivos.get(`pago:${p.id}:${tipo}`) ?? ''
      return { nombre, ver: url, descarga: url }
    }
    return {
      ...p, total: redondear(p.montoBase + p.bono), factura: documento('factura'), retencion: documento('retencion'),
    }
  }
  const fichaDe = (r: Registro): FichaCompleta => ({
    empleado: r.empleado, financieros: r.financieros, preferencias: r.preferencias,
    cedulaUrl: archivos.get(`${r.empleado.id}:cedula`) ?? null,
    cedulaDescargaUrl: archivos.get(`${r.empleado.id}:cedula`) ?? null,
    rifUrl: archivos.get(`${r.empleado.id}:rif`) ?? null,
    rifDescargaUrl: archivos.get(`${r.empleado.id}:rif`) ?? null,
    fotoUrl: archivos.get(`${r.empleado.id}:foto`) ?? null,
    fotoDescargaUrl: archivos.get(`${r.empleado.id}:foto`) ?? null,
  })

  return {
    modo: 'demo',

    async sesion() {
      await pausa()
      const id = sessionStorage.getItem(CLAVE_SESION)
      if (!id) return null
      return leer().registros.find((r) => r.empleado.id === id)?.empleado ?? null
    },

    async iniciarSesion(correo) {
      await pausa()
      const r = leer().registros.find(
        (x) => x.empleado.correoCorporativo === correo.trim().toLowerCase(),
      )
      if (!r || !r.empleado.activo) throw new Error('Correo o contraseña incorrectos')
      sessionStorage.setItem(CLAVE_SESION, r.empleado.id)
      return r.empleado
    },

    async cerrarSesion() { sessionStorage.removeItem(CLAVE_SESION) },
    async recuperarClave() { await pausa() },
    async cambiarClave() {
      await pausa()
      const e = leer()
      const r = e.registros.find((x) => x.empleado.id === sessionStorage.getItem(CLAVE_SESION))
      if (r) { r.empleado.debeCambiarClave = false; guardar(e) }
    },
    async enviarBienvenidaPrimerAcceso() { /* en modo demo no envía correos reales */ },

    async miFicha() {
      await pausa()
      return fichaDe(buscar(leer(), usuarioId()))
    },

    async completarPrimerIngreso(d: DatosPrimerIngreso) {
      const e = leer()
      const r = buscar(e, usuarioId())
      if (r.empleado.perfilCompleto) throw new Error('El perfil ya fue completado')
      const numeroCuenta = d.financieros.cuentaNumero.replace(/\D/g, '')
      if (!d.financieros.cuentaBanco.trim() || numeroCuenta.length < 20) {
        throw new Error('Indica el banco y un número de cuenta de al menos 20 dígitos.')
      }
      Object.assign(r.empleado, {
        ci: d.ci, rif: d.rif, fechaNacimiento: d.fechaNacimiento, correoPersonal: d.correoPersonal,
        telefono: d.telefono, pais: d.pais, ciudad: d.ciudad, perfilCompleto: true,
      })
      r.financieros = { ...d.financieros, cuentaNumero: numeroCuenta }
      if (d.cedula) await guardarArchivo(r.empleado.id, 'cedula', d.cedula)
      if (d.fotoRif) await guardarArchivo(r.empleado.id, 'rif', d.fotoRif)
      if (d.fotoPerfil) await guardarArchivo(r.empleado.id, 'foto', d.fotoPerfil)
      guardar(e)
    },

    async actualizarCedula(archivo) {
      await guardarArchivo(usuarioId(), 'cedula', archivo)
    },

    async actualizarRif(archivo) {
      await guardarArchivo(usuarioId(), 'rif', archivo)
    },

    async actualizarFotoPerfil(archivo) {
      await guardarArchivo(usuarioId(), 'foto', archivo)
    },

    async confirmarDatosBancariosIniciales(f) {
      const e = leer()
      const r = buscar(e, usuarioId())
      if (r.preferencias.completada) {
        throw new Error('Tu encuesta inicial ya fue completada; usa una solicitud de cambio para editar tus datos bancarios')
      }
      const banco = f.cuentaBanco.trim()
      const numero = f.cuentaNumero.replace(/\D/g, '')
      const tipo = f.cuentaTipo.trim()
      const otro = f.otroMetodoPago.trim()
      if (banco || numero) {
        if (!banco || numero.length < 20) {
          throw new Error('Indica el banco y un número de cuenta de al menos 20 dígitos.')
        }
      } else if (!otro) {
        throw new Error('Indica tu cuenta bancaria principal (banco y mínimo 20 dígitos) o un método de pago alternativo.')
      }
      r.financieros = {
        ...r.financieros,
        cuentaBanco: banco,
        cuentaNumero: numero,
        cuentaTipo: tipo,
        otroMetodoPago: otro,
      }
      guardar(e)
    },

    async guardarPreferencias(p) {
      const e = leer()
      const r = buscar(e, usuarioId())
      r.preferencias = p
      r.empleado.preferenciasCompletadas = Boolean(p.completada)
      guardar(e)
    },

    async crearSolicitud(campo, valorNuevo) {
      const e = leer()
      const r = buscar(e, usuarioId())
      e.solicitudes.push({
        id: crypto.randomUUID(), empleadoId: r.empleado.id,
        empleadoNombre: `${r.empleado.nombres} ${r.empleado.apellidos}`, campo,
        valorAnterior: valorActual(campo, r.empleado, r.financieros), valorNuevo,
        estado: 'pendiente', motivoRechazo: '', creadaEn: new Date().toISOString(),
      })
      guardar(e)
    },

    async misSolicitudes() {
      const id = usuarioId()
      return leer().solicitudes.filter((s) => s.empleadoId === id).reverse()
    },

    async misVacaciones() {
      const id = usuarioId()
      return leer().vacaciones.filter((v) => v.empleadoId === id)
        .sort((a, b) => b.fechaInicio.localeCompare(a.fechaInicio))
    },

    async solicitarVacaciones(inicio, fin, _dias, _poca, nota) {
      const e = leer()
      const r = buscar(e, usuarioId())
      const propias = e.vacaciones.filter((v) => v.empleadoId === r.empleado.id)
      // Se vuelve a validar aquí: el cliente nunca decide cuántos días se descuentan.
      const v = validarSolicitud(r.empleado.fechaIngreso, inicio, fin, propias, hoyISO())
      if (v.errores.length > 0) throw new Error(v.errores[0])
      e.vacaciones.push({
        id: crypto.randomUUID(), empleadoId: r.empleado.id,
        empleadoNombre: `${r.empleado.nombres} ${r.empleado.apellidos}`,
        fechaInicio: inicio, fechaFin: fin, dias: v.dias, pocaAnticipacion: v.pocaAnticipacion,
        nota: nota.trim(), estado: 'pendiente', motivoRechazo: '', contraFechaInicio: '', contraFechaFin: '', contraDias: null, creadaEn: new Date().toISOString(),
      })
      guardar(e)
    },

    async cancelarVacaciones(id) {
      const e = leer()
      const yo = usuarioId()
      const v = e.vacaciones.find((x) => x.id === id && x.empleadoId === yo)
      if (!v || v.estado !== 'pendiente') throw new Error('Solo puedes cancelar solicitudes pendientes')
      v.estado = 'cancelada'
      guardar(e)
    },

    async miEquipo() {
      const e = leer()
      const yo = usuarioId()
      return e.registros
        .filter((r) => r.empleado.supervisorId === yo && r.empleado.activo)
        .map((r) => ({
          id: r.empleado.id, nombre: `${r.empleado.nombres} ${r.empleado.apellidos}`, cargo: r.empleado.cargo,
          telefono: r.empleado.telefono, correo: r.empleado.correoCorporativo,
        }))
    },

    async vacacionesDelEquipo() {
      const e = leer()
      const yo = buscar(e, usuarioId()).empleado
      const visibles = e.vacaciones.filter((v) =>
        yo.rol === 'admin' || buscar(e, v.empleadoId).empleado.supervisorId === yo.id)
      return visibles.sort((a, b) => a.fechaInicio.localeCompare(b.fechaInicio))
    },

    async resolverVacaciones(id, aprobar, motivo, contraoferta) {
      const e = leer()
      const yo = buscar(e, usuarioId()).empleado
      const v = e.vacaciones.find((x) => x.id === id)
      if (!v || v.estado !== 'pendiente') throw new Error('Solicitud no disponible')
      if (v.empleadoId === yo.id) throw new Error('No puedes resolver tu propia solicitud')
      const puede = yo.rol === 'admin' || buscar(e, v.empleadoId).empleado.supervisorId === yo.id
      if (!puede) throw new Error('No eres supervisor de esta persona')
      if (contraoferta) {
        if (!contraoferta.inicio || !contraoferta.fin || contraoferta.inicio <= hoyISO() || contraoferta.fin < contraoferta.inicio ||
            contraoferta.dias !== contarHabiles(contraoferta.inicio, contraoferta.fin) || contraoferta.dias < 1 || contraoferta.dias > 20) {
          throw new Error('Revisa las fechas y los días de la contraoferta')
        }
        if (e.vacaciones.some((x) => x.id !== id && x.empleadoId === v.empleadoId &&
            ['pendiente', 'contraoferta_pendiente', 'aprobada'].includes(x.estado) && (
              (x.fechaInicio <= contraoferta.fin && x.fechaFin >= contraoferta.inicio) ||
              (x.estado === 'contraoferta_pendiente' && Boolean(x.contraFechaInicio && x.contraFechaFin) &&
                x.contraFechaInicio <= contraoferta.fin && x.contraFechaFin >= contraoferta.inicio)
            ))) {
          throw new Error('La contraoferta se cruza con otra solicitud vigente')
        }
        v.estado = 'contraoferta_pendiente'; v.contraFechaInicio = contraoferta.inicio
        v.contraFechaFin = contraoferta.fin; v.contraDias = contraoferta.dias
      } else {
        v.estado = aprobar ? 'aprobada' : 'rechazada'
        v.motivoRechazo = aprobar ? '' : motivo
      }
      guardar(e)
    },

    async responderContraofertaVacaciones(id, aceptar) {
      const e = leer(); const yo = buscar(e, usuarioId()).empleado
      if (!yo.activo) throw new Error('Tu acceso está desactivado')
      const v = e.vacaciones.find((x) => x.id === id && x.empleadoId === yo.id)
      if (!v || v.estado !== 'contraoferta_pendiente' || !v.contraFechaInicio || !v.contraFechaFin || !v.contraDias) throw new Error('Contraoferta no disponible')
      if (aceptar && v.contraFechaInicio <= hoyISO()) throw new Error('Las fechas de la contraoferta ya pasaron')
      if (aceptar && e.vacaciones.some((x) => x.id !== id && x.empleadoId === yo.id &&
          ['pendiente', 'contraoferta_pendiente', 'aprobada'].includes(x.estado) && (
            (x.fechaInicio <= v.contraFechaFin && x.fechaFin >= v.contraFechaInicio) ||
            (x.estado === 'contraoferta_pendiente' && Boolean(x.contraFechaInicio && x.contraFechaFin) &&
              x.contraFechaInicio <= v.contraFechaFin && x.contraFechaFin >= v.contraFechaInicio)
          ))) {
        throw new Error('Las fechas de la contraoferta se cruzan con otra solicitud vigente')
      }
      if (aceptar) { v.fechaInicio = v.contraFechaInicio; v.fechaFin = v.contraFechaFin; v.dias = v.contraDias; v.estado = 'aprobada' }
      else { v.estado = 'rechazada'; v.motivoRechazo = 'Contraoferta rechazada por el empleado' }
      guardar(e)
    },

    async formularioPublico(slug) {
      await pausa()
      const e = leer()
      const f = e.formularios.find((x) => x.slug === slug && x.estado === 'publicado')
      return f ? conTotal(e, f) : null
    },

    async enviarPostulacion(slug, respuestas, enviados, versionPrivacidad) {
      if (!versionPrivacidad) throw new Error('Debes aceptar la política de privacidad')
      const e = leer()
      const f = e.formularios.find((x) => x.slug === slug && x.estado === 'publicado')
      if (!f) throw new Error('Este formulario no está disponible')
      // Se valida de nuevo aquí: el formulario público nunca se da por bueno.
      if (Object.keys(validarPostulacion(f.preguntas, f.tipo, respuestas, enviados)).length > 0) {
        throw new Error('Revisa las respuestas marcadas')
      }
      const id = crypto.randomUUID()
      const limpias = respuestasVisibles(f.preguntas, f.tipo, respuestas)
      const nombres: Record<string, string> = {}
      for (const [preguntaId, archivo] of Object.entries(enviados)) {
        const pregunta = f.preguntas.find((p) => p.id === preguntaId)
        if (!pregunta || !esVisible(pregunta, f.tipo, respuestas)) continue
        await guardarEn(`post:${id}:${preguntaId}`, archivo)
        nombres[preguntaId] = archivo.name
      }
      e.postulaciones.push({
        id, formularioId: f.id, nombre: limpias.nombre ?? '', correo: limpias.correo ?? '',
        respuestas: limpias, archivos: nombres, estado: 'nueva', notas: '', creadaEn: new Date().toISOString(),
        invitadaEn: '', entrevistadorTecnicoId: f.supervisorId ?? '', entrevistadorCeoId: f.ceoId ?? '',
        puntajePromedio: null, ofertaEnviadaEn: '', motivoDescarte: '', onboardingChecklist: {},
        evaluaciones: {}, aceptoPrivacidadEn: new Date().toISOString(), versionPrivacidad,
      })
      guardar(e)
    },

    async listarFormularios() {
      const e = leer()
      exigirAdmin(e)
      return e.formularios.map((f) => conTotal(e, f)).sort((a, b) => b.creadoEn.localeCompare(a.creadoEn))
    },

    async obtenerFormulario(id) {
      const e = leer()
      exigirAdmin(e)
      const f = e.formularios.find((x) => x.id === id)
      if (!f) throw new Error('Formulario no encontrado')
      return conTotal(e, f)
    },

    async guardarFormulario(b) {
      const e = leer()
      exigirAdmin(e)
      const campos = {
        titulo: b.titulo.trim(), cargo: b.cargo.trim(), tipo: b.tipo, modalidad: b.modalidad,
        enlaceAgenda: b.enlaceAgenda.trim(), preguntas: b.preguntas,
        supervisorId: b.supervisorId ?? '', ceoId: b.ceoId ?? '',
        salarioReferencia: (b.salarioReferencia ?? '').trim(),
        preguntasTecnicas: (b.preguntasTecnicas ?? []).map((p) => p.trim()).filter(Boolean).slice(0, 10),
      }
      if (b.id) {
        const f = e.formularios.find((x) => x.id === b.id)
        if (!f) throw new Error('Formulario no encontrado')
        Object.assign(f, campos)
        guardar(e)
        return f.id
      }
      const nuevo: FormularioReclutamiento = {
        id: crypto.randomUUID(), slug: slugDe(b.titulo), ...campos, estado: 'borrador',
        creadoEn: new Date().toISOString(), totalPostulaciones: 0,
      }
      e.formularios.push(nuevo)
      guardar(e)
      return nuevo.id
    },

    async cambiarEstadoFormulario(id, estado) {
      const e = leer()
      exigirAdmin(e)
      const f = e.formularios.find((x) => x.id === id)
      if (!f) throw new Error('Formulario no encontrado')
      f.estado = estado
      guardar(e)
    },

    async listarPostulaciones(formularioId) {
      const e = leer()
      exigirAdmin(e)
      const lista = e.postulaciones
        .filter((p) => p.formularioId === formularioId)
        .map((p): Postulacion => ({
          ...p,
          archivos: Object.fromEntries(Object.entries(p.archivos).map(([preguntaId, nombre]) => {
            const url = archivos.get(`post:${p.id}:${preguntaId}`) ?? ''
            return [preguntaId, { nombre, ver: url, descarga: url }]
          })),
        }))
      return ordenarPostulacionesPorCalidad(lista)
    },

    async invitarEntrevista(id) {
      const e = leer()
      exigirAdmin(e)
      const p = e.postulaciones.find((x) => x.id === id)
      if (!p) throw new Error('Postulación no encontrada')
      const f = e.formularios.find((x) => x.id === p.formularioId)
      if (!f?.enlaceAgenda) throw new Error('Este formulario no tiene enlace de agenda. Agrégalo al editar el formulario.')
      p.invitadaEn = new Date().toISOString()
      if (p.estado === 'nueva') p.estado = 'entrevista_th'
      guardar(e)
    },

    async actualizarPostulacion(id, estado, notas) {
      const e = leer()
      exigirAdmin(e)
      const p = e.postulaciones.find((x) => x.id === id)
      if (!p) throw new Error('Postulación no encontrada')
      p.estado = estado
      p.notas = notas
      guardar(e)
    },

    async asignarEntrevistadores(postulacionId, tecnicoId, ceoId) {
      const e = leer()
      exigirAdmin(e)
      const p = e.postulaciones.find((x) => x.id === postulacionId)
      if (!p) throw new Error('Postulación no encontrada')
      p.entrevistadorTecnicoId = tecnicoId
      p.entrevistadorCeoId = ceoId
      guardar(e)
    },

    async guardarEvaluacion(postulacionId, ev: BorradorEvaluacion) {
      const e = leer()
      const yo = buscar(e, usuarioId()).empleado
      if (!yo.activo) throw new Error('Tu acceso está desactivado')
      const p = e.postulaciones.find((x) => x.id === postulacionId)
      if (!p) throw new Error('Postulación no encontrada')
      const esAdmin = yo.rol === 'admin'
      if (ev.fase === 'th' && !esAdmin) throw new Error('Solo administradores pueden registrar la entrevista de Talento Humano')
      if (ev.fase === 'tecnica' && !esAdmin && p.entrevistadorTecnicoId !== yo.id) throw new Error('No estás asignado a esta entrevista técnica')
      if (ev.fase === 'ceo' && !esAdmin && p.entrevistadorCeoId !== yo.id) throw new Error('No estás asignado a esta entrevista final')
      const promedio = calcularPromedioBloques(ev.puntajes)
      if (!promedio) throw new Error('Asigna al menos una calificación de 1 a 5 estrellas')
      p.evaluaciones = {
        ...p.evaluaciones,
        [ev.fase]: {
          fase: ev.fase, evaluadorId: yo.id, evaluadorNombre: `${yo.nombres} ${yo.apellidos}`.trim(),
          respuestas: ev.respuestas, puntajes: ev.puntajes, promedio,
          avanza: ev.avanza, comentarios: ev.comentarios.trim(), actualizadaEn: new Date().toISOString(),
        },
      }
      p.puntajePromedio = calcularPromedioGlobal(p.evaluaciones)
      if ((ev.avanzarEstado ?? true) && p.estado !== 'contratada' && p.estado !== 'descartada') {
        if (ev.avanza === false) p.estado = 'descartada'
        else if (ev.fase === 'th') p.estado = ev.avanza === true ? 'entrevista_tecnica' : 'entrevista_th'
        else if (ev.fase === 'tecnica') p.estado = ev.avanza === true ? 'entrevista_ceo' : 'entrevista_tecnica'
        else if (ev.fase === 'ceo') p.estado = ev.avanza === true ? 'oferta' : 'entrevista_ceo'
      }
      guardar(e)
    },

    async enviarCorreoReclutamiento(postulacionId, tipo, _asunto, _cuerpo, motivoDescarte) {
      await this.registrarCorreoReclutamiento(postulacionId, tipo, motivoDescarte)
    },

    async registrarCorreoReclutamiento(postulacionId, tipo, motivoDescarte) {
      const e = leer()
      exigirAdmin(e)
      const p = e.postulaciones.find((x) => x.id === postulacionId)
      if (!p) throw new Error('Postulación no encontrada')
      const ahora = new Date().toISOString()
      if (tipo === 'invitacion_th') {
        p.invitadaEn = ahora
        if (p.estado === 'nueva') p.estado = 'entrevista_th'
      } else if (tipo === 'invitacion_tecnica') {
        if (p.estado === 'nueva' || p.estado === 'entrevista_th') p.estado = 'entrevista_tecnica'
      } else if (tipo === 'invitacion_ceo') {
        if (p.estado === 'nueva' || p.estado === 'entrevista_th' || p.estado === 'entrevista_tecnica') p.estado = 'entrevista_ceo'
      } else if (tipo === 'oferta_reunion' || tipo === 'oferta_propuesta') {
        p.ofertaEnviadaEn = ahora
        if (p.estado !== 'contratada') p.estado = 'oferta'
      } else if (tipo === 'rechazo') {
        p.estado = 'descartada'
        p.motivoDescarte = (motivoDescarte ?? '').trim()
      }
      guardar(e)
    },

    async actualizarOnboarding(postulacionId, checklist) {
      const e = leer()
      exigirAdmin(e)
      const p = e.postulaciones.find((x) => x.id === postulacionId)
      if (!p) throw new Error('Postulación no encontrada')
      p.onboardingChecklist = checklist
      guardar(e)
    },

    async listarPlantillasTecnicas(): Promise<PlantillaRubricaTecnica[]> {
      await pausa()
      const e = leer()
      if (!Array.isArray(e.plantillasTecnicas)) {
        e.plantillasTecnicas = plantillasTecnicasDemo()
        guardar(e)
      }
      return [...e.plantillasTecnicas].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
    },

    async guardarPlantillaTecnica(p: BorradorPlantillaTecnica): Promise<PlantillaRubricaTecnica> {
      const e = leer()
      exigirAdmin(e)
      if (!Array.isArray(e.plantillasTecnicas)) e.plantillasTecnicas = plantillasTecnicasDemo()
      const nombre = p.nombre.trim()
      const preguntas = p.preguntas.map((q) => q.trim()).filter(Boolean).slice(0, 10)
      if (!nombre) throw new Error('Escribe un nombre para la plantilla técnica.')
      if (preguntas.length === 0) throw new Error('Agrega al menos una pregunta técnica.')
      const ahora = new Date().toISOString()
      if (p.id) {
        const existente = e.plantillasTecnicas.find((x) => x.id === p.id)
        if (!existente) throw new Error('Plantilla no encontrada')
        existente.nombre = nombre
        existente.area = p.area.trim()
        existente.descripcion = p.descripcion.trim()
        existente.preguntas = preguntas
        existente.actualizadoEn = ahora
        guardar(e)
        return { ...existente }
      }
      const nueva: PlantillaRubricaTecnica = {
        id: crypto.randomUUID(),
        nombre,
        area: p.area.trim(),
        descripcion: p.descripcion.trim(),
        preguntas,
        actualizadoEn: ahora,
      }
      e.plantillasTecnicas.push(nueva)
      guardar(e)
      return nueva
    },

    async eliminarPlantillaTecnica(id: string) {
      const e = leer()
      exigirAdmin(e)
      e.plantillasTecnicas = (e.plantillasTecnicas ?? []).filter((x) => x.id !== id)
      guardar(e)
    },

    async misEntrevistasAsignadas(): Promise<EntrevistaAsignada[]> {
      const e = leer()
      const yo = buscar(e, usuarioId()).empleado
      if (!yo.activo) return []
      const resultado: EntrevistaAsignada[] = []
      for (const p of e.postulaciones) {
        if (p.estado === 'descartada' || p.estado === 'contratada') continue
        const f = e.formularios.find((x) => x.id === p.formularioId)
        if (!f) continue
        const post: Postulacion = {
          ...p,
          archivos: Object.fromEntries(Object.entries(p.archivos).map(([preguntaId, nombre]) => {
            const url = archivos.get(`post:${p.id}:${preguntaId}`) ?? ''
            return [preguntaId, { nombre, ver: url, descarga: url }]
          })),
        }
        const form = {
          id: f.id, titulo: f.titulo, cargo: f.cargo, tipo: f.tipo, modalidad: f.modalidad,
          preguntas: f.preguntas, preguntasTecnicas: f.preguntasTecnicas ?? [], salarioReferencia: f.salarioReferencia ?? '',
        }
        if (p.entrevistadorTecnicoId === yo.id && (p.estado === 'entrevista_tecnica' || Boolean(p.evaluaciones?.tecnica))) {
          resultado.push({ postulacion: post, formulario: form, faseAsignada: 'tecnica', yaEvaluada: Boolean(p.evaluaciones?.tecnica) })
        }
        if (p.entrevistadorCeoId === yo.id && (p.estado === 'entrevista_ceo' || p.estado === 'oferta' || Boolean(p.evaluaciones?.ceo))) {
          resultado.push({ postulacion: post, formulario: form, faseAsignada: 'ceo', yaEvaluada: Boolean(p.evaluaciones?.ceo) })
        }
      }
      return resultado.sort((a, b) => Number(a.yaEvaluada) - Number(b.yaEvaluada) || (b.postulacion.puntajePromedio ?? -1) - (a.postulacion.puntajePromedio ?? -1))
    },

    async misPagos() {
      const yo = usuarioId()
      // Quien cobra solo ve lo que ya está pagado; los borradores de la administración no se ven.
      return leer().pagos
        .filter((p) => p.empleadoId === yo && p.estado === 'pagado')
        .sort((a, b) => b.periodo.localeCompare(a.periodo))
        .map(aPago)
    },

    async pagosDelMes(periodo) {
      const e = leer()
      exigirAdmin(e)
      return e.registros
        .filter((r) => r.empleado.activo)
        .map((r) => {
          const p = e.pagos.find((x) => x.empleadoId === r.empleado.id && x.periodo === periodo)
          return { empleado: r.empleado, pago: p ? aPago(p) : null }
        })
        .sort((a, b) => a.empleado.apellidos.localeCompare(b.empleado.apellidos))
    },

    async datosDePago(id) {
      const e = leer()
      exigirAdmin(e)
      const r = buscar(e, id)
      return { empleado: r.empleado, financieros: r.financieros }
    },

    async guardarPago(b: BorradorPago, factura, retencion) {
      const e = leer()
      exigirAdmin(e)
      const error = errorDePago(b)
      if (error) throw new Error(error)
      for (const f of [factura, retencion]) {
        const problema = f ? errorDeArchivoPago(f) : ''
        if (problema) throw new Error(problema)
      }
      buscar(e, b.empleadoId)
      let p = e.pagos.find((x) => x.empleadoId === b.empleadoId && x.periodo === b.periodo)
      if (!p) {
        p = {
          id: crypto.randomUUID(), empleadoId: b.empleadoId, periodo: b.periodo, montoBase: 0, bono: 0,
          conceptoBono: '', moneda: 'USD', fechaPago: '', estado: 'pendiente', factura: '', retencion: '',
          avisoEnviadoEn: '',
        }
        e.pagos.push(p)
      }
      Object.assign(p, {
        montoBase: redondear(b.montoBase), bono: redondear(b.bono), conceptoBono: b.bono > 0 ? b.conceptoBono.trim() : '',
        moneda: b.moneda.trim().toUpperCase(), estado: b.estado,
        fechaPago: b.estado === 'pagado' ? (b.fechaPago || hoyISO()) : b.fechaPago,
      })
      if (factura) { await guardarEn(`pago:${p.id}:factura`, factura); p.factura = factura.name }
      if (retencion) { await guardarEn(`pago:${p.id}:retencion`, retencion); p.retencion = retencion.name }
      guardar(e)
    },

    async prepararMesDePagos(periodo) {
      const e = leer()
      exigirAdmin(e)
      const previo = mesAnterior(periodo)
      let creados = 0
      for (const r of e.registros.filter((x) => x.empleado.activo)) {
        if (e.pagos.some((x) => x.empleadoId === r.empleado.id && x.periodo === periodo)) continue
        const ultimo = e.pagos.find((x) => x.empleadoId === r.empleado.id && x.periodo === previo)
        const base = ultimo?.montoBase ?? (r.compensacion?.tipo === 'mensual' ? r.compensacion.monto : 0)
        e.pagos.push({
          id: crypto.randomUUID(), empleadoId: r.empleado.id, periodo, montoBase: base, bono: 0, conceptoBono: '',
          moneda: ultimo?.moneda ?? r.compensacion?.moneda ?? 'USD', fechaPago: '', estado: 'pendiente',
          factura: '', retencion: '', avisoEnviadoEn: '',
        })
        creados += 1
      }
      guardar(e)
      return creados
    },

    async enviarAvisoPago(id) {
      const e = leer()
      exigirAdmin(e)
      const p = e.pagos.find((x) => x.id === id)
      if (!p) throw new Error('Pago no encontrado')
      if (p.estado !== 'pagado') throw new Error('Solo se avisa de pagos ya marcados como pagados')
      p.avisoEnviadoEn = new Date().toISOString()
      guardar(e)
    },

    async listarEmpleados() {
      const e = leer()
      exigirAdmin(e)
      return e.registros.map((r) => r.empleado)
    },

    async ficha(id): Promise<FichaAdmin> {
      const e = leer()
      exigirAdmin(e)
      const r = buscar(e, id)
      return { ...fichaDe(r), compensacion: r.compensacion }
    },

    async guardarCompensacion(id, c) {
      const e = leer()
      exigirAdmin(e)
      buscar(e, id).compensacion = c
      guardar(e)
    },

    async editarEmpleado(id, cambios: CambiosEmpleado) {
      const e = leer()
      exigirAdmin(e)
      if (cambios.supervisorId === id) throw new Error('Una persona no puede ser su propio supervisor')
      Object.assign(buscar(e, id).empleado, cambios)
      guardar(e)
    },

    async asignarResponsableDepartamento(departamento, supervisorId) {
      const e = leer()
      exigirAdmin(e)
      const dep = departamento.trim()
      if (!dep) throw new Error('Indica un departamento válido')
      let n = 0
      for (const r of e.registros) {
        if (r.empleado.activo && r.empleado.departamento === dep && r.empleado.id !== supervisorId) {
          r.empleado.supervisorId = supervisorId
          n += 1
        }
      }
      guardar(e)
      return n
    },

    async cambiarActivo(id, activo) {
      const e = leer()
      exigirAdmin(e)
      buscar(e, id).empleado.activo = activo
      guardar(e)
    },

    async solicitudesPendientes() {
      const e = leer()
      exigirAdmin(e)
      return e.solicitudes.filter((s) => s.estado === 'pendiente')
    },

    async resolverSolicitud(id, aprobar, motivo) {
      const e = leer()
      exigirAdmin(e)
      const s = e.solicitudes.find((x) => x.id === id)
      if (!s || s.estado !== 'pendiente') throw new Error('Solicitud no disponible')
      if (aprobar) {
        const r = buscar(e, s.empleadoId)
        if (!CAMPOS_SOLICITABLES.some((c) => c.clave === s.campo)) throw new Error('Campo no permitido')
        const destino = (grupoDeCampo(s.campo) === 'empleado' ? r.empleado : r.financieros) as unknown as Record<string, unknown>
        destino[s.campo] = s.valorNuevo
      }
      s.estado = aprobar ? 'aprobada' : 'rechazada'
      s.motivoRechazo = aprobar ? '' : motivo
      guardar(e)
    },

    async altaEmpleado(d: DatosAlta) {
      const e = leer()
      exigirAdmin(e)
      const correo = d.correoCorporativo.trim().toLowerCase()
      if (e.registros.some((r) => r.empleado.correoCorporativo === correo)) {
        throw new Error('Ya existe un empleado con ese correo')
      }
      e.registros.push({
        empleado: {
          id: crypto.randomUUID(), rol: d.rol, activo: true, nombres: d.nombres,
          apellidos: d.apellidos, ci: '', rif: '', fechaNacimiento: '', fechaIngreso: d.fechaIngreso,
          correoPersonal: '', correoCorporativo: correo, telefono: '', pais: '', ciudad: '',
          cargo: d.cargo, departamento: '', perfilCompleto: false, debeCambiarClave: false, preferenciasCompletadas: false, supervisorId: d.supervisorId ?? '',
        },
        financieros: { ...FINANCIEROS_VACIOS },
        preferencias: { ...PREFERENCIAS_VACIAS },
        compensacion: null,
      })
      guardar(e)
    },

    async todasPreferencias() {
      const e = leer()
      exigirAdmin(e)
      return e.registros
        .filter((r) => r.preferencias.completada && r.empleado.activo)
        .map((r) => ({ empleado: r.empleado, preferencias: r.preferencias }))
    },
  }
}
