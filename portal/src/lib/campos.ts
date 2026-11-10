import type { Empleado, Financieros, Preferencias } from '../types'

export type Grupo = 'empleado' | 'financiero'

export interface CampoSolicitable {
  clave: string
  etiqueta: string
  grupo: Grupo
}

// Datos que el empleado no edita directamente: los cambia mediante solicitud.
export const CAMPOS_SOLICITABLES: CampoSolicitable[] = [
  { clave: 'nombres', etiqueta: 'Nombres', grupo: 'empleado' },
  { clave: 'apellidos', etiqueta: 'Apellidos', grupo: 'empleado' },
  { clave: 'ci', etiqueta: 'CI', grupo: 'empleado' },
  { clave: 'rif', etiqueta: 'RIF', grupo: 'empleado' },
  { clave: 'fechaNacimiento', etiqueta: 'Fecha de nacimiento', grupo: 'empleado' },
  { clave: 'correoPersonal', etiqueta: 'Correo personal', grupo: 'empleado' },
  { clave: 'telefono', etiqueta: 'Teléfono', grupo: 'empleado' },
  { clave: 'pais', etiqueta: 'País', grupo: 'empleado' },
  { clave: 'ciudad', etiqueta: 'Ciudad', grupo: 'empleado' },
  { clave: 'pmBanco', etiqueta: 'Pago móvil: banco', grupo: 'financiero' },
  { clave: 'pmTelefono', etiqueta: 'Pago móvil: teléfono', grupo: 'financiero' },
  { clave: 'pmCi', etiqueta: 'Pago móvil: CI', grupo: 'financiero' },
  { clave: 'cuentaBanco', etiqueta: 'Cuenta: banco', grupo: 'financiero' },
  { clave: 'cuentaNumero', etiqueta: 'Cuenta: número', grupo: 'financiero' },
  { clave: 'cuentaTipo', etiqueta: 'Cuenta: tipo', grupo: 'financiero' },
  { clave: 'otroMetodoPago', etiqueta: 'Otro método de pago', grupo: 'financiero' },
]

export function etiquetaCampo(clave: string): string {
  return CAMPOS_SOLICITABLES.find((c) => c.clave === clave)?.etiqueta ?? clave
}

export function grupoDeCampo(clave: string): Grupo {
  return CAMPOS_SOLICITABLES.find((c) => c.clave === clave)?.grupo ?? 'empleado'
}

export function valorActual(
  clave: string,
  empleado: Empleado,
  financieros: Financieros,
): string {
  const origen = (grupoDeCampo(clave) === 'empleado' ? empleado : financieros) as unknown as Record<string, unknown>
  return String(origen[clave] ?? '')
}

export const FINANCIEROS_VACIOS: Financieros = {
  pmBanco: '', pmTelefono: '', pmCi: '', cuentaBanco: '',
  cuentaNumero: '', cuentaTipo: '', otroMetodoPago: '',
}

export const PREFERENCIAS_VACIAS: Preferencias = {
  razonTrabajar: '', preferenciasLaborales: [], aspectosValoras: [],
  formasDeAyudarte: [], dificultades: [], aspectosQueMolestan: [],
  sensibilidades: [], rolesIdentifican: [], aspectosAMejorar: [],
  pelicula: '', serie: '', caricatura: '', deporte: '', equipo: '',
  jugadorOPersonaje: '', comida: '', mascotas: '', formaDeElogio: '',
  felicitarCumpleanos: null, alergiasODisgustos: '', completada: false,
}

export interface PreguntaLista {
  clave: keyof Preferencias
  texto: string
  minimo: number
  sugerencias: string[]
}

// Preguntas en viñetas del cuestionario (numeración original de Val-u).
export const PREGUNTAS_LISTA: PreguntaLista[] = [
  {
    clave: 'preferenciasLaborales', minimo: 3,
    texto: 'Preferencias laborales: aspectos importantes o deseables en tu día a día',
    sugerencias: ['Autonomía', 'Horario flexible', 'Trabajo remoto', 'Metas claras', 'Trabajo en equipo', 'Retos nuevos'],
  },
  {
    clave: 'aspectosValoras', minimo: 4,
    texto: 'Aspectos que más valoras en un ambiente laboral',
    sugerencias: ['Respeto', 'Confianza', 'Comunicación clara', 'Reconocimiento', 'Honestidad', 'Equilibrio vida-trabajo'],
  },
  {
    clave: 'formasDeAyudarte', minimo: 4,
    texto: 'Formas en las que alguien te puede ayudar a desempeñarte mejor',
    sugerencias: ['Instrucciones claras', 'Feedback constante', 'Darme tiempo', 'Compartir ejemplos', 'Escucharme', 'Apoyo con herramientas'],
  },
  {
    clave: 'dificultades', minimo: 4,
    texto: 'Aspectos, temas o actividades que se te dificultan',
    sugerencias: ['Hablar en público', 'Gestionar el tiempo', 'Tareas repetitivas', 'Delegar', 'Decir que no', 'Trabajo con números'],
  },
  {
    clave: 'aspectosQueMolestan', minimo: 4,
    texto: 'Aspectos tuyos que suelen molestar a los demás en el trabajo',
    sugerencias: ['Soy muy directo', 'Interrumpo', 'Soy perfeccionista', 'Hablo mucho', 'Me cuesta responder rápido', 'Soy impaciente'],
  },
  {
    clave: 'sensibilidades', minimo: 4,
    texto: 'Aspectos sobre los que eres sensible o susceptible (p. ej. el feedback o la crítica)',
    sugerencias: ['Críticas en público', 'Cambios de último momento', 'Falta de reconocimiento', 'Ruido', 'Presión excesiva', 'Ser ignorado'],
  },
  {
    clave: 'rolesIdentifican', minimo: 5,
    texto: 'Roles que te identifican (p. ej. deportista, fitness)',
    sugerencias: ['Deportista', 'Padre o madre', 'Lector', 'Gamer', 'Viajero', 'Cocinero', 'Músico'],
  },
  {
    clave: 'aspectosAMejorar', minimo: 4,
    texto: 'Aspectos en los que te gustaría mejorar en el ambiente laboral',
    sugerencias: ['Comunicación', 'Liderazgo', 'Inglés', 'Organización', 'Hablar en público', 'Manejo de herramientas'],
  },
]

export const PREGUNTAS_TEXTO: { clave: keyof Preferencias; texto: string }[] = [
  { clave: 'pelicula', texto: 'Película favorita' },
  { clave: 'serie', texto: 'Serie favorita' },
  { clave: 'caricatura', texto: 'Serie animada o caricatura favorita' },
  { clave: 'deporte', texto: 'Deporte favorito' },
  { clave: 'equipo', texto: 'Equipo deportivo favorito' },
  { clave: 'jugadorOPersonaje', texto: 'Jugador deportivo o personaje inspirador favorito' },
  { clave: 'comida', texto: 'Comida favorita' },
  { clave: 'mascotas', texto: 'Mascotas (qué son y cómo se llaman)' },
  { clave: 'formaDeElogio', texto: 'Cómo te gusta ser elogiado o premiado por tu desempeño' },
  { clave: 'alergiasODisgustos', texto: '¿Eres alérgico a algún alimento o te disgusta? Menciónalo' },
]

export function preferenciasCompletas(p: Preferencias): boolean {
  const listasOk = PREGUNTAS_LISTA.every(
    (q) => (p[q.clave] as string[]).length >= q.minimo,
  )
  return listasOk && p.razonTrabajar.trim() !== '' && p.felicitarCumpleanos !== null
}
