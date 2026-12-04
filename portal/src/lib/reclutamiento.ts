import type {
  EstadoFormulario, EstadoPostulacion, Modalidad, Pregunta, Respuestas, TipoFormulario, TipoPregunta,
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
  { valor: 'en_proceso', etiqueta: 'En proceso' },
  { valor: 'entrevista', etiqueta: 'Entrevista' },
  { valor: 'descartada', etiqueta: 'Descartada' },
  { valor: 'contratada', etiqueta: 'Contratada' },
]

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

// Mensaje estándar con el que se invita a una persona a agendar su entrevista.
export function mensajeInvitacion(nombre: string, cargo: string, enlace: string): { asunto: string; cuerpo: string } {
  const primerNombre = nombre.trim().split(/\s+/)[0] || 'hola'
  return {
    asunto: `Invitación a entrevista — ${cargo} en Val-u`,
    cuerpo: [
      `Hola ${primerNombre},`,
      '',
      `Gracias por postularte a ${cargo} en Val-u. Revisamos tu perfil y nos gustaría conocerte.`,
      '',
      'Elige el día y la hora que mejor te funcionen para la entrevista en este enlace:',
      enlace,
      '',
      'Si tienes alguna duda, responde a este correo.',
      '',
      '¡Te esperamos!',
      'Equipo de Val-u',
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
