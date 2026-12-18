import type {
  EstadoFormulario, EstadoPostulacion, EvaluacionEntrevista, FaseEntrevista, Modalidad,
  Postulacion, Pregunta, Respuestas, TipoFormulario, TipoPregunta,
} from '../types'

export const TIPOS_FORMULARIO: { valor: TipoFormulario; etiqueta: string }[] = [
  { valor: 'equipo_interno', etiqueta: 'Equipo interno' },
  { valor: 'profesor', etiqueta: 'Profesor' },
  { valor: 'honorarios', etiqueta: 'Honorarios profesionales' },
]

export const MODALIDADES: { valor: Modalidad; etiqueta: string }[] = [
  { valor: 'tiempo_completo', etiqueta: 'A tiempo completo' },
  { valor: 'medio_tiempo', etiqueta: 'A medio tiempo' },
  { valor: 'proyecto', etiqueta: 'Por proyecto' },
]

export const TIPOS_PREGUNTA: { valor: TipoPregunta; etiqueta: string }[] = [
  { valor: 'texto', etiqueta: 'Texto corto' },
  { valor: 'texto_largo', etiqueta: 'Texto largo' },
  { valor: 'correo', etiqueta: 'Correo electrónico' },
  { valor: 'telefono', etiqueta: 'Teléfono' },
  { valor: 'numero', etiqueta: 'Número' },
  { valor: 'salario', etiqueta: 'Monto con periodicidad (mensual o por hora)' },
  { valor: 'etiquetas', etiqueta: 'Etiquetas (separadas por comas)' },
  { valor: 'si_no', etiqueta: 'Sí / No' },
  { valor: 'opciones', etiqueta: 'Opciones' },
  { valor: 'archivo', etiqueta: 'Archivo (PDF o imagen)' },
  { valor: 'imagen', etiqueta: 'Imagen' },
]

export const ESTADOS_FORMULARIO: Record<EstadoFormulario, string> = {
  borrador: 'Borrador', publicado: 'Publicado', cerrado: 'Cerrado',
}

export const ESTADOS_POSTULACION: { valor: EstadoPostulacion; etiqueta: string }[] = [
  { valor: 'nueva', etiqueta: 'Nueva' },
  { valor: 'entrevista_th', etiqueta: 'Fase 1 · Talento Humano' },
  { valor: 'entrevista_tecnica', etiqueta: 'Fase 2 · Técnica' },
  { valor: 'entrevista_ceo', etiqueta: 'Fase 3 · CEO' },
  { valor: 'oferta', etiqueta: 'Fase 4 · Oferta' },
  { valor: 'contratada', etiqueta: 'Fase 5 · Contratada' },
  { valor: 'descartada', etiqueta: 'Descartada' },
]

export const ETIQUETA_FASE: Record<FaseEntrevista, string> = {
  th: 'Fase 1 · Talento Humano',
  tecnica: 'Fase 2 · Jefe Directo (Técnica)',
  ceo: 'Fase 3 · Entrevista Final (CEO)',
}

export const ETIQUETA_FASE_CORTA: Record<FaseEntrevista, string> = {
  th: 'F1 TH',
  tecnica: 'F2 Téc',
  ceo: 'F3 CEO',
}

export interface PreguntaRubrica {
  id: string
  texto: string
  ayuda?: string
}

export interface BloqueRubrica {
  id: string
  titulo: string
  descripcion: string
  aviso?: string
  preguntas: PreguntaRubrica[]
}

// Guiones estructurados según el Manual de Reclutamiento de Val-u (pp. 3-11).
export function bloquesRubrica(
  fase: FaseEntrevista,
  tipoFormulario: TipoFormulario,
  preguntasTecnicas: string[] = [],
): BloqueRubrica[] {
  if (fase === 'th') {
    const softSkills: PreguntaRubrica[] = [
      {
        id: 'ss_iniciativa',
        texto: 'Cuéntame sobre situaciones laborales o educativas donde hayas tenido que tomar la iniciativa para mejorar algo. ¿Qué acciones tomaste y cuál fue el resultado?',
      },
      {
        id: 'ss_plazo',
        texto: 'Describe una situación en la que tuviste que cumplir con un plazo ajustado para un proyecto importante y además tenías otras ocupaciones. ¿Cómo gestionaste tu tiempo y cómo salió?',
      },
      {
        id: 'ss_problema',
        texto: 'Imagina que estás trabajando en algo y encuentras un problema inesperado. ¿Cómo abordarías la situación para encontrar una solución rápida y efectiva?',
      },
      {
        id: 'ss_mision',
        texto: 'Comentar nuestra misión y objetivo en Latam. ¿Qué estrategias tomarías para alcanzar esto?',
      },
    ]
    if (tipoFormulario === 'profesor') {
      softSkills.push({
        id: 'ss_profesor',
        texto: '¿Qué tipo de profesor dirías que eres?',
        ayuda: 'Pregunta específica del Manual para el rol de Profesor Val-u.',
      })
    }
    return [
      {
        id: 'basicas',
        titulo: '1. Preguntas básicas y motivación',
        descripcion: 'Evalúa preparación previa, interés real en Val-u y claridad al presentarse.',
        preguntas: [
          { id: 'b_postulacion', texto: '¿Sabes a qué postulación estás aplicando? ¿Cómo te enteraste de la postulación?' },
          { id: 'b_origen', texto: '¿De dónde viene y cómo llega a la entrevista? (rapport inicial)' },
          { id: 'b_conoce_valu', texto: '¿Qué sabes de Val-u?' },
          { id: 'b_porque', texto: '¿Por qué estás aplicando?' },
        ],
      },
      {
        id: 'cv',
        titulo: '2. Preguntas de CV y experiencia',
        descripcion: 'Evalúa coherencia del perfil, estructura al responder y disponibilidad de equipos.',
        preguntas: [
          { id: 'cv_experiencia', texto: 'Experiencia laboral' },
          { id: 'cv_estudios', texto: 'Estudios, cursos y voluntariado' },
          { id: 'cv_otra', texto: 'Alguna otra experiencia relevante no incluida en el CV' },
          { id: 'cv_equipos', texto: '¿Tiene celular y laptop disponibles para el rol?' },
        ],
      },
      {
        id: 'soft_skills',
        titulo: '3. Verificación de Soft Skills',
        descripcion: 'Evalúa iniciativa, manejo del tiempo, resolución de problemas y alineación con la misión.',
        preguntas: softSkills,
      },
      {
        id: 'operativas',
        titulo: '4. Preguntas operativas y filtro salarial',
        descripcion: 'Evalúa viabilidad horaria, compromiso, expectativas salariales y disponibilidad.',
        aviso: 'Manual Val-u: comenta de una vez el salario destinado a este rol (dando contexto de horas/modalidad) para filtrar temprano.',
        preguntas: [
          { id: 'op_dependientes', texto: '¿Tienes dependientes? / ¿Estás en algún otro proceso de selección?' },
          { id: 'op_porque_elegirte', texto: 'En una línea: ¿Por qué deberíamos escogerte?' },
          { id: 'op_salario', texto: 'Expectativa salarial y reacción al salario ofrecido para el rol' },
          { id: 'op_objetivos', texto: 'Objetivos a 3 años y reacción respecto a Equity (RSU)' },
          { id: 'op_horario', texto: 'Horario, modalidad (remoto vs presencial y vestimenta) y ¿cuándo podrías empezar?' },
          { id: 'op_preguntas', texto: '¿Tiene preguntas sobre el rol o Val-u?' },
        ],
      },
    ]
  }

  if (fase === 'tecnica') {
    const limpias = preguntasTecnicas.map((p) => p.trim()).filter(Boolean).slice(0, 10)
    const preguntasBloqueTecnico: PreguntaRubrica[] = limpias.length > 0
      ? limpias.map((texto, i) => ({ id: `tec_${i + 1}`, texto }))
      : [
          { id: 'tec_1', texto: 'Dominio de herramientas y conocimientos clave para las tareas diarias del rol' },
          { id: 'tec_2', texto: 'Resolución de caso práctico, pregunta técnica o simulacro del puesto' },
          { id: 'tec_3', texto: 'Criterio, metodología de trabajo y experiencia aplicable en escenarios reales' },
        ]
    return [
      {
        id: 'dominio_tecnico',
        titulo: '1. Competencias técnicas y preguntas del puesto',
        descripcion: 'Evalúa dominio práctico de los conocimientos y herramientas que exige el cargo.',
        preguntas: preguntasBloqueTecnico,
      },
      {
        id: 'resolucion_practica',
        titulo: '2. Desempeño en prueba / simulacro',
        descripcion: 'Evalúa cómo aborda problemas reales, profundidad técnica y calidad de entrega.',
        preguntas: [
          { id: 'tec_simulacro', texto: 'Observaciones sobre la prueba práctica, simulacro o ejemplos presentados' },
        ],
      },
      {
        id: 'comunicacion_equipo',
        titulo: '3. Comunicación y encaje con el equipo',
        descripcion: 'Evalúa claridad al explicar ideas, escucha, receptividad al feedback y autonomía.',
        preguntas: [
          { id: 'tec_ajuste', texto: 'Fortalezas, brechas detectadas y encaje con el equipo directo' },
        ],
      },
    ]
  }

  return [
    {
      id: 'motivacion_valores',
      titulo: '1. Motivación, objetivos y valores',
      descripcion: 'Evalúa propósito profesional, ambición sana y alineación con los valores de Val-u.',
      preguntas: [
        { id: 'ceo_motiva', texto: '¿Qué te motiva a trabajar en Val-u?' },
        { id: 'ceo_objetivos', texto: '¿Cuáles son tus objetivos personales y profesionales de aquí a 3 años?' },
        { id: 'ceo_valores', texto: '¿Cuáles dirías que son los 3 valores más importantes para ti?' },
      ],
    },
    {
      id: 'resiliencia_aprendizaje',
      titulo: '2. Resiliencia y aprendizaje',
      descripcion: 'Evalúa madurez ante retos difíciles y capacidad de crecimiento continuo.',
      preguntas: [
        { id: 'ceo_dificil', texto: '¿Qué es lo más difícil que hayas tenido que hacer alguna vez?' },
        { id: 'ceo_aprendido', texto: '¿Qué cosas importantes has aprendido en los últimos años?' },
      ],
    },
    {
      id: 'cultura_remoto',
      titulo: '3. Ajuste cultural y trabajo remoto',
      descripcion: 'Evalúa autonomía, comunicación y encaje con la cultura de trabajo de Val-u.',
      preguntas: [
        { id: 'ceo_remoto', texto: '¿Qué opinas de los trabajos 100% remotos y sus diferencias respecto a los trabajos corporativos?' },
      ],
    },
  ]
}

export const CHECKLIST_ONBOARDING: { clave: string; texto: string }[] = [
  { clave: 'zoho_mail', texto: 'Crear cuenta corporativa de Zoho Mail (regla nombre@myval-u.com)' },
  { clave: 'slack', texto: 'Invitar a Slack (con verificación en 2 pasos / Google Authenticator)' },
  { clave: 'zoho_drive', texto: 'Dar acceso a carpetas correspondientes en Zoho Drive' },
  { clave: 'asana', texto: 'Crear usuario e invitar a proyectos en Asana' },
  { clave: 'presentacion', texto: 'Foto profesional cargada y presentación en #general de Slack' },
  { clave: 'bot_onboarding', texto: 'Activar bot de capacitación / onboarding y seguimiento semanal' },
]

export function redondearEstrellas(n: number): number {
  return Math.round(n * 100) / 100
}

export function calcularPromedioBloques(puntajes: Record<string, number>): number | null {
  const valores = Object.values(puntajes).filter((v) => Number.isInteger(v) && v >= 1 && v <= 5)
  if (valores.length === 0) return null
  return redondearEstrellas(valores.reduce((a, b) => a + b, 0) / valores.length)
}

export function calcularPromedioGlobal(
  evaluaciones: Partial<Record<FaseEntrevista, EvaluacionEntrevista>>,
): number | null {
  const promedios = (['th', 'tecnica', 'ceo'] as FaseEntrevista[])
    .map((f) => evaluaciones[f]?.promedio)
    .filter((v): v is number => typeof v === 'number' && v >= 1 && v <= 5)
  if (promedios.length === 0) return null
  return redondearEstrellas(promedios.reduce((a, b) => a + b, 0) / promedios.length)
}

export function formatoEstrellas(valor: number | null | undefined): string {
  return typeof valor === 'number' ? valor.toFixed(1) : '—'
}

const PESO_ESTADO: Record<EstadoPostulacion, number> = {
  contratada: 6,
  oferta: 5,
  entrevista_ceo: 4,
  entrevista_tecnica: 3,
  entrevista_th: 2,
  nueva: 1,
  descartada: 0,
}

// Ordena candidatos de mayor a menor calidad (estrellas); los descartados van al final.
export function ordenarPostulacionesPorCalidad(lista: Postulacion[]): Postulacion[] {
  return [...lista].sort((a, b) => {
    const descA = a.estado === 'descartada' ? 1 : 0
    const descB = b.estado === 'descartada' ? 1 : 0
    if (descA !== descB) return descA - descB
    const pA = a.puntajePromedio ?? -1
    const pB = b.puntajePromedio ?? -1
    if (pA !== pB) return pB - pA
    const eDiff = PESO_ESTADO[b.estado] - PESO_ESTADO[a.estado]
    if (eDiff !== 0) return eDiff
    return b.creadaEn.localeCompare(a.creadaEn)
  })
}

export function sugerirCorreoCorporativo(nombreCompleto: string, existentes: string[]): string {
  const limpiar = (s: string) =>
    s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '')
  const partes = nombreCompleto.trim().split(/\s+/).filter(Boolean)
  if (partes.length === 0) return ''
  const primero = limpiar(partes[0])
  const apellido = partes.length > 1 ? limpiar(partes[partes.length - 1]) : ''
  const usados = new Set(existentes.map((c) => c.trim().toLowerCase()))
  const opcion1 = `${primero}@myval-u.com`
  if (!usados.has(opcion1) || !apellido) return opcion1
  const opcion2 = `${primero.charAt(0)}${apellido}@myval-u.com`
  if (!usados.has(opcion2)) return opcion2
  return `${primero}.${apellido}@myval-u.com`
}

export const etiquetaDe = <T extends string>(lista: { valor: T; etiqueta: string }[], valor: string) =>
  lista.find((x) => x.valor === valor)?.etiqueta ?? valor

// Las preguntas que identifican a la persona no se pueden quitar.
export const PREGUNTAS_FIJAS = ['correo', 'nombre']

export function preguntasPorDefecto(): Pregunta[] {
  const comas = 'Escribe cada habilidad y sepárala con una coma.'
  return [
    { id: 'correo', etiqueta: 'Correo electrónico', tipo: 'correo', obligatoria: true },
    { id: 'nombre', etiqueta: 'Nombre completo', tipo: 'texto', obligatoria: true },
    { id: 'hab_tecnicas', etiqueta: 'Habilidades técnicas', tipo: 'etiquetas', obligatoria: true, ayuda: comas },
    { id: 'hab_interpersonales', etiqueta: 'Habilidades interpersonales', tipo: 'etiquetas', obligatoria: true, ayuda: comas },
    { id: 'telefono', etiqueta: 'Número de teléfono', tipo: 'telefono', obligatoria: true },
    {
      id: 'recomendado', tipo: 'si_no', obligatoria: true, textoSiSi: '¿Quién te recomendó?',
      etiqueta: '¿Te recomendó alguien de la empresa? (En caso afirmativo, indica quién)',
    },
    { id: 'ciudad', etiqueta: '¿En qué ciudad vives actualmente?', tipo: 'texto', obligatoria: true },
    { id: 'cv', etiqueta: 'CV', tipo: 'archivo', obligatoria: true, ayuda: 'PDF, Word, PowerPoint, OpenDocument o imagen, hasta 5 MB.' },
    { id: 'computadora', etiqueta: '¿Tienes computadora?', tipo: 'si_no', obligatoria: true },
    { id: 'tiene_telefono', etiqueta: '¿Tienes teléfono?', tipo: 'si_no', obligatoria: true },
    {
      id: 'specs_pc', etiqueta: 'Especificaciones de la computadora', tipo: 'imagen', obligatoria: true,
      ayuda: 'Sube una captura con el procesador, la memoria RAM y el sistema operativo.',
      aplicaA: ['equipo_interno'], visibleSi: { pregunta: 'computadora', respuesta: 'si' },
    },
    {
      id: 'internet', etiqueta: 'Servicio de Internet', tipo: 'opciones', obligatoria: true,
      opciones: ['Fibra aérea', 'Fibra óptica'],
    },
    {
      id: 'foto', tipo: 'imagen', obligatoria: false,
      etiqueta: 'Foto de perfil: por favor, agrega tu foto, ¡nos encantaría conocerte!',
    },
    {
      id: 'expectativa', tipo: 'salario', obligatoria: true,
      etiqueta: 'Expectativa salarial en USD (mensual o por hora de trabajo)',
    },
  ]
}

// Texto legible de una respuesta (para exportar o mostrar en una sola línea).
export function textoDeRespuesta(p: Pregunta, r: Respuestas): string {
  const valor = r[p.id] ?? ''
  if (!valor) return ''
  if (p.tipo === 'si_no') {
    const detalle = r[`${p.id}__texto`]
    return `${valor === 'si' ? 'Sí' : 'No'}${detalle ? ` — ${detalle}` : ''}`
  }
  if (p.tipo === 'salario') return `${valor} ${r[`${p.id}__periodo`] === 'hora' ? 'por hora' : 'mensual'}`
  return valor
}

// Mensaje estándar Fase 1 (con recordatorio de puntualidad de máx. 5 min del Manual, p. 2).
export function mensajeInvitacion(nombre: string, cargo: string, enlace: string): { asunto: string; cuerpo: string } {
  const primerNombre = nombre.trim().split(/\s+/)[0] || 'hola'
  return {
    asunto: `Entrevista inicial — ${cargo} en Val-u`,
    cuerpo: [
      `Estimado/a ${primerNombre},`,
      '',
      `Gracias por tu interés en conocer más sobre trabajar y formar parte del equipo de Val-u para el rol de ${cargo}.`,
      '',
      'Me gustaría hablar contigo sobre tu experiencia y tus objetivos profesionales en una primera videollamada de 15 a 20 minutos.',
      '',
      'Elige el día y la hora que mejor te funcionen en este enlace de Google Calendar:',
      enlace,
      '',
      'Por favor toma tus previsiones para conectarte puntualmente: por el volumen de postulantes no podemos esperar más de 5 minutos pasada la hora pautada.',
      '',
      'Si tienes alguna duda, responde a este correo.',
      '',
      'Atentamente,',
      'Equipo de Talento Humano — Val-u',
    ].join('\n'),
  }
}

// Fase 2: invitación a entrevista / prueba técnica con el Jefe Directo (Manual, pp. 8-9).
export function mensajeInvitacionTecnica(
  nombre: string,
  cargo: string,
  enlace: string,
  instrucciones: string,
): { asunto: string; cuerpo: string } {
  const primerNombre = nombre.trim().split(/\s+/)[0] || 'hola'
  return {
    asunto: `Segunda entrevista (técnica) — ${cargo} en Val-u`,
    cuerpo: [
      `Estimado/a ${primerNombre},`,
      '',
      'Gracias por tu interés y tiempo invertido hasta este momento. ¡Nos alegra informarte que avanzas a la segunda fase del proceso de reclutamiento!',
      '',
      `Esta entrevista técnica está orientada a evaluar tus competencias prácticas para el rol de ${cargo}.`,
      ...(instrucciones.trim() ? ['', 'Instrucciones y temas a preparar:', instrucciones.trim()] : []),
      ...(enlace.trim() ? ['', 'Agenda tu espacio en este enlace:', enlace.trim()] : []),
      '',
      'Te deseamos todo el éxito y quedamos a la orden para lo que necesites.',
      '',
      'Atentamente,',
      'Equipo de Talento Humano — Val-u',
    ].join('\n'),
  }
}

// Fase 3: invitación a entrevista final con la CEO (Manual, p. 11).
export function mensajeInvitacionCeo(
  nombre: string,
  cargo: string,
  enlace: string,
  nombreCeo = 'Dubraska Villalonga',
): { asunto: string; cuerpo: string } {
  const primerNombre = nombre.trim().split(/\s+/)[0] || 'hola'
  return {
    asunto: `Entrevista final con la CEO — ${cargo} en Val-u`,
    cuerpo: [
      `Estimado/a ${primerNombre},`,
      '',
      `Ahora que hemos tenido la oportunidad de conocerte mejor e identificar tus habilidades técnicas para el rol de ${cargo}, nos gustaría que conversaras con nuestra CEO, ${nombreCeo}.`,
      '',
      'Esta entrevista toma alrededor de 20 minutos y comprende la última fase del proceso de reclutamiento antes de realizar una oferta formal. El eje central será conocer tus motivaciones, objetivos y valores.',
      ...(enlace.trim() ? ['', 'Elige tu horario disponible en este enlace:', enlace.trim()] : []),
      '',
      'Quedo atenta a cualquier cosa que necesites. ¡Éxito!',
      '',
      'Atentamente,',
      'Equipo de Talento Humano — Val-u',
    ].join('\n'),
  }
}

// Correo de rechazo con feedback, reutilizable en cualquier fase (Manual, pp. 6-7, 9, 12).
export function mensajeRechazo(
  nombre: string,
  cargo: string,
  feedback: string,
): { asunto: string; cuerpo: string } {
  const primerNombre = nombre.trim().split(/\s+/)[0] || 'hola'
  return {
    asunto: `Actualización sobre tu postulación — ${cargo} en Val-u`,
    cuerpo: [
      `Estimado/a ${primerNombre},`,
      '',
      `Muchas gracias por tu interés en participar en este proceso de selección para el rol de ${cargo}, así como también por el esfuerzo y tiempo invertido.`,
      '',
      'Después de evaluar a los candidatos, hemos decidido que no seguiremos adelante con tu postulación para este rol.',
      ...(feedback.trim()
        ? ['', 'En breve, te compartimos las razones de la decisión y un feedback:', feedback.trim()]
        : []),
      '',
      'Sin embargo, Val-u es una empresa en crecimiento y tenemos nuevas oportunidades de forma recurrente. Así que te invitamos a aplicar a nuevas vacantes en el futuro.',
      '',
      'Atentamente,',
      'Equipo de Talento Humano — Val-u',
    ].join('\n'),
  }
}

// Fase 4A: invitación a reunión de oferta laboral (Manual, p. 12).
export function mensajeReunionOferta(
  nombre: string,
  cargo: string,
  enlace: string,
): { asunto: string; cuerpo: string } {
  const primerNombre = nombre.trim().split(/\s+/)[0] || 'hola'
  return {
    asunto: `Oferta laboral — Reunión para ${cargo} en Val-u`,
    cuerpo: [
      `Estimado/a ${primerNombre},`,
      '',
      `Estamos muy emocionados de que pronto formes parte de nuestro equipo en Val-u y de que puedas aportar valor a nuestra empresa en el rol de ${cargo}.`,
      '',
      'Nos gustaría agendar una reunión de máximo 20 minutos para presentarte la oferta laboral de forma oficial y conversar sobre los honorarios/remuneración, el horario, la modalidad, el onboarding y tu fecha de inicio.',
      ...(enlace.trim() ? ['', 'Agenda la reunión aquí:', enlace.trim()] : []),
      '',
      'Quedo atenta a cualquier cosa que necesites.',
      '',
      'Atentamente,',
      'Equipo de Talento Humano — Val-u',
    ].join('\n'),
  }
}

export interface DatosPropuestaLaboral {
  nombre: string
  cargo: string
  fechaLimite: string
  fechaInicio: string
  requerimiento: string
  horario: string
  modalidad: string
  pago: string
  incluirRsu: boolean
  cantidadRsu: string
}

// Fase 4B: correo formal de propuesta laboral (Manual, pp. 13-14).
export function mensajePropuestaLaboral(d: DatosPropuestaLaboral): { asunto: string; cuerpo: string } {
  const primerNombre = d.nombre.trim().split(/\s+/)[0] || 'hola'
  const rsu = d.incluirRsu
    ? [
        '',
        'Pago en participación en la empresa (Restricted Stock Units o RSU):',
        `- Restricted Stock Units asignadas: ${d.cantidadRsu || '10.000'} (del stock pool de 1.500.000 acciones / 15% sobre un total de 10.000.000).`,
        '- Entidad legal de las RSU: Ardens, Gigi & Asociados LLC (Florida, EEUU).',
        '- Tiempo de vesting: 4 años calendario a partir de tu fecha de inicio, con 1 year cliff (si la relación concluye antes del primer año no se acumulan acciones).',
        '- Las acciones se acumulan mensualmente de forma homogénea y no son transferibles.',
      ]
    : []
  return {
    asunto: `Propuesta laboral oficial — ${d.cargo} en Val-u`,
    cuerpo: [
      `Hola ${primerNombre}, espero estés bien.`,
      '',
      `Como conversamos previamente, te envío la propuesta laboral oficial para el rol de ${d.cargo} en Val-u.`,
      '',
      `Léela con calma y por favor responde este correo a más tardar el ${d.fechaLimite || '[indicar fecha y hora límite, máx. 24 h]'} con tu aceptación o rechazo.`,
      `En caso de aceptar, confírmanos si podrías incorporarte el ${d.fechaInicio || '[indicar fecha tentativa de inicio]'}.`,
      '',
      `Requerimiento: ${d.requerimiento || '[indicar dedicación / horas semanales]'}`,
      `Horario: ${d.horario || '[indicar horario de referencia, hora de Caracas]'}`,
      `Modalidad: ${d.modalidad || '[remoto / semipresencial / presencial]'}`,
      `Compensación: ${d.pago || '[indicar monto, moneda y forma de pago]'}`,
      ...rsu,
      '',
      'Cualquier duda que tengas, estamos a tu disposición.',
      '',
      'Un gran saludo, ¡te esperamos en Val-u!',
      'Equipo de Talento Humano — Val-u',
    ].join('\n'),
  }
}

export function esVisible(p: Pregunta, tipo: TipoFormulario, respuestas: Respuestas): boolean {
  if (p.aplicaA && !p.aplicaA.includes(tipo)) return false
  if (p.visibleSi && respuestas[p.visibleSi.pregunta] !== p.visibleSi.respuesta) return false
  return true
}

export const etiquetasDe = (texto: string): string[] =>
  texto.split(',').map((s) => s.trim()).filter(Boolean)

export const TIPOS_ARCHIVO: Record<'archivo' | 'imagen', string> = {
  archivo: 'application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/rtf,application/vnd.oasis.opendocument.text,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.oasis.opendocument.presentation,image/jpeg,image/png,image/webp',
  imagen: 'image/jpeg,image/png,image/webp',
}
export const MAXIMO_BYTES_ARCHIVO = 5 * 1024 * 1024

const REGEX_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const REGEX_TELEFONO = /^\+?[\d\s\-()]{7,20}$/

// Devuelve un mensaje de error por cada pregunta visible que no cumpla.
export function validarPostulacion(
  preguntas: Pregunta[], tipo: TipoFormulario, respuestas: Respuestas, archivos: Record<string, File>,
): Record<string, string> {
  const errores: Record<string, string> = {}
  for (const p of preguntas.filter((x) => esVisible(x, tipo, respuestas))) {
    const valor = (respuestas[p.id] ?? '').trim()
    const falta = () => { errores[p.id] = 'Esta pregunta es obligatoria.' }

    if (p.tipo === 'archivo' || p.tipo === 'imagen') {
      const f = archivos[p.id]
      if (!f) { if (p.obligatoria) falta(); continue }
      if (!TIPOS_ARCHIVO[p.tipo].split(',').includes(f.type)) {
        errores[p.id] = p.tipo === 'imagen' ? 'Sube una imagen JPG, PNG o WEBP.' : 'Sube un PDF, archivo Word, PowerPoint, OpenDocument o imagen JPG, PNG o WEBP.'
      } else if (f.size > MAXIMO_BYTES_ARCHIVO) {
        errores[p.id] = 'El archivo supera los 5 MB.'
      }
      continue
    }
    if (p.tipo === 'etiquetas') {
      if (etiquetasDe(valor).length === 0 && p.obligatoria) falta()
      continue
    }
    if (p.tipo === 'si_no') {
      if (valor !== 'si' && valor !== 'no') { if (p.obligatoria) falta(); continue }
      if (valor === 'si' && p.textoSiSi && p.obligatoria && !(respuestas[`${p.id}__texto`] ?? '').trim()) {
        errores[p.id] = 'Indica el detalle.'
      }
      continue
    }
    if (p.tipo === 'opciones') {
      if (!valor) { if (p.obligatoria) falta() } else if (!(p.opciones ?? []).includes(valor)) errores[p.id] = 'Elige una de las opciones.'
      continue
    }
    if (p.tipo === 'salario') {
      const periodo = respuestas[`${p.id}__periodo`] ?? ''
      if (!valor && !periodo) { if (p.obligatoria) falta(); continue }
      if (valor === '' || !Number.isFinite(Number(valor)) || Number(valor) < 0) errores[p.id] = 'Escribe un monto válido.'
      else if (periodo !== 'mensual' && periodo !== 'hora') errores[p.id] = 'Indica si el monto es mensual o por hora.'
      continue
    }
    if (!valor) { if (p.obligatoria) falta(); continue }
    if (p.tipo === 'correo' && !REGEX_CORREO.test(valor)) errores[p.id] = 'Escribe un correo válido.'
    else if (p.tipo === 'telefono' && !REGEX_TELEFONO.test(valor)) errores[p.id] = 'Escribe un teléfono válido (solo números, +, espacios o guiones).'
    else if (p.tipo === 'numero' && !(Number.isFinite(Number(valor)) && Number(valor) >= 0)) errores[p.id] = 'Escribe un número válido.'
    else if (p.tipo === 'texto_largo' && valor.length > 2000) errores[p.id] = 'Máximo 2000 caracteres.'
    else if (p.tipo !== 'texto_largo' && valor.length > 300) errores[p.id] = 'Máximo 300 caracteres.'
  }
  return errores
}

// Solo viajan las respuestas de preguntas visibles (nada de datos de campos ocultos).
export function respuestasVisibles(preguntas: Pregunta[], tipo: TipoFormulario, respuestas: Respuestas): Respuestas {
  const resultado: Respuestas = {}
  for (const p of preguntas.filter((x) => esVisible(x, tipo, respuestas))) {
    if (p.tipo === 'archivo' || p.tipo === 'imagen') continue
    const valor = (respuestas[p.id] ?? '').trim()
    if (!valor) continue
    resultado[p.id] = p.tipo === 'etiquetas' ? etiquetasDe(valor).join(', ') : valor
    const detalle = (respuestas[`${p.id}__texto`] ?? '').trim()
    if (p.tipo === 'si_no' && valor === 'si' && detalle) resultado[`${p.id}__texto`] = detalle
    const periodo = respuestas[`${p.id}__periodo`]
    if (p.tipo === 'salario' && (periodo === 'mensual' || periodo === 'hora')) resultado[`${p.id}__periodo`] = periodo
  }
  return resultado
}

export function slugDe(titulo: string): string {
  const base = titulo.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
  return `${base || 'formulario'}-${Math.random().toString(36).slice(2, 6)}`
}

export const urlPublica = (slug: string) => `${window.location.origin}/postular/${slug}`

export function enlaceValido(url: string): boolean {
  try { return new URL(url).protocol === 'https:' } catch { return false }
}
