export type Rol = 'empleado' | 'admin'
export type EstadoSolicitud = 'pendiente' | 'aprobada' | 'rechazada'

export interface Empleado {
  id: string
  rol: Rol
  activo: boolean
  nombres: string
  apellidos: string
  ci: string
  rif: string
  fechaNacimiento: string
  fechaIngreso: string
  correoPersonal: string
  correoCorporativo: string
  telefono: string
  pais: string
  ciudad: string
  cargo: string
  departamento: string
  perfilCompleto: boolean
  debeCambiarClave: boolean
  preferenciasCompletadas: boolean
  supervisorId: string
}

export type EstadoVacaciones = 'pendiente' | 'contraoferta_pendiente' | 'aprobada' | 'rechazada' | 'cancelada'

export interface SolicitudVacaciones {
  id: string
  empleadoId: string
  empleadoNombre: string
  fechaInicio: string
  fechaFin: string
  dias: number
  pocaAnticipacion: boolean
  nota: string
  estado: EstadoVacaciones
  motivoRechazo: string
  contraFechaInicio: string
  contraFechaFin: string
  contraDias: number | null
  creadaEn: string
}

export type TipoFormulario = 'equipo_interno' | 'profesor' | 'honorarios'
export type Modalidad = 'tiempo_completo' | 'medio_tiempo' | 'proyecto'
export type EstadoFormulario = 'borrador' | 'publicado' | 'cerrado'
export type EstadoPostulacion =
  | 'nueva'
  | 'entrevista_th'
  | 'entrevista_tecnica'
  | 'entrevista_ceo'
  | 'oferta'
  | 'contratada'
  | 'descartada'
export type FaseEntrevista = 'th' | 'tecnica' | 'ceo'
export type TipoCorreoReclutamiento =
  | 'invitacion_th'
  | 'invitacion_tecnica'
  | 'invitacion_ceo'
  | 'oferta_reunion'
  | 'oferta_propuesta'
  | 'rechazo'
export type TipoPregunta =
  | 'texto' | 'texto_largo' | 'correo' | 'telefono' | 'numero'
  | 'etiquetas' | 'si_no' | 'opciones' | 'archivo' | 'imagen'
  // Monto más su periodicidad (mensual o por hora), en una misma pregunta.
  | 'salario'

// Todas las respuestas viajan como texto: 'si' o 'no', etiquetas separadas por coma, etc.
export type Respuestas = Record<string, string>

export interface Pregunta {
  id: string
  etiqueta: string
  tipo: TipoPregunta
  obligatoria: boolean
  ayuda?: string
  opciones?: string[]
  // Para si_no: si responde Sí, se pide este detalle (se guarda en la clave "{id}__texto").
  textoSiSi?: string
  // Solo se muestra en formularios de estos tipos.
  aplicaA?: TipoFormulario[]
  // Solo se muestra si otra pregunta tiene esta respuesta.
  visibleSi?: { pregunta: string; respuesta: string }
}

export interface FormularioReclutamiento {
  id: string
  slug: string
  titulo: string
  cargo: string
  tipo: TipoFormulario
  modalidad: Modalidad
  estado: EstadoFormulario
  enlaceAgenda: string
  preguntas: Pregunta[]
  creadoEn: string
  totalPostulaciones: number
  // Configuración interna de entrevistas (nunca visible en el formulario público).
  supervisorId: string
  ceoId: string
  salarioReferencia: string
  preguntasTecnicas: string[]
}

export type BorradorFormulario = Pick<
  FormularioReclutamiento,
  'titulo' | 'cargo' | 'tipo' | 'modalidad' | 'enlaceAgenda' | 'preguntas'
  | 'supervisorId' | 'ceoId' | 'salarioReferencia' | 'preguntasTecnicas'
> & { id?: string }

export interface ArchivoPostulacion {
  nombre: string
  ver: string
  descarga: string
}

export interface EvaluacionEntrevista {
  fase: FaseEntrevista
  evaluadorId: string
  evaluadorNombre: string
  respuestas: Record<string, string>
  puntajes: Record<string, number>
  promedio: number
  avanza: boolean | null
  comentarios: string
  actualizadaEn: string
}

export interface BorradorEvaluacion {
  fase: FaseEntrevista
  respuestas: Record<string, string>
  puntajes: Record<string, number>
  avanza: boolean | null
  comentarios: string
  avanzarEstado?: boolean
}

export interface Postulacion {
  id: string
  formularioId: string
  nombre: string
  correo: string
  respuestas: Respuestas
  archivos: Record<string, ArchivoPostulacion>
  estado: EstadoPostulacion
  notas: string
  creadaEn: string
  // Cuándo se le envió la invitación a entrevista (vacío si aún no).
  invitadaEn: string
  entrevistadorTecnicoId: string
  entrevistadorCeoId: string
  puntajePromedio: number | null
  ofertaEnviadaEn: string
  motivoDescarte: string
  onboardingChecklist: Record<string, boolean>
  evaluaciones: Partial<Record<FaseEntrevista, EvaluacionEntrevista>>
  // Constancia de que aceptó la política de privacidad: cuándo y qué versión.
  aceptoPrivacidadEn: string
  versionPrivacidad: string
}

export interface PlantillaRubricaTecnica {
  id: string
  nombre: string
  area: string
  descripcion: string
  preguntas: string[]
  actualizadoEn: string
}

export type BorradorPlantillaTecnica = Pick<
  PlantillaRubricaTecnica,
  'nombre' | 'area' | 'descripcion' | 'preguntas'
> & { id?: string }

export interface EntrevistaAsignada {
  postulacion: Postulacion
  formulario: Pick<
    FormularioReclutamiento,
    'id' | 'titulo' | 'cargo' | 'tipo' | 'modalidad' | 'preguntas' | 'preguntasTecnicas' | 'salarioReferencia'
  >
  faseAsignada: 'tecnica' | 'ceo'
  yaEvaluada: boolean
}

export type EstadoPago = 'pendiente' | 'pagado'

export interface DocumentoPago {
  nombre: string
  ver: string
  descarga: string
}

// Un pago es un registro por persona y por mes. El período va como AAAA-MM-01.
export interface Pago {
  id: string
  empleadoId: string
  periodo: string
  montoBase: number
  bono: number
  conceptoBono: string
  total: number
  moneda: string
  fechaPago: string
  estado: EstadoPago
  factura: DocumentoPago | null
  retencion: DocumentoPago | null
  avisoEnviadoEn: string
}

export interface BorradorPago {
  empleadoId: string
  periodo: string
  montoBase: number
  bono: number
  conceptoBono: string
  moneda: string
  fechaPago: string
  estado: EstadoPago
}

// Lo que el administrador necesita para hacerle un pago a una persona.
export interface DatosParaPagar {
  empleado: Empleado
  financieros: Financieros
}

export interface MiembroEquipo {
  id: string
  nombre: string
  cargo: string
  telefono: string
  correo: string
}

export interface Financieros {
  pmBanco: string
  pmTelefono: string
  pmCi: string
  cuentaBanco: string
  cuentaNumero: string
  cuentaTipo: string
  otroMetodoPago: string
}

export interface Compensacion {
  tipo: 'por_hora' | 'mensual'
  monto: number
  moneda: string
  rsu: string
}

export interface Preferencias {
  razonTrabajar: string
  preferenciasLaborales: string[]
  aspectosValoras: string[]
  formasDeAyudarte: string[]
  dificultades: string[]
  aspectosQueMolestan: string[]
  sensibilidades: string[]
  rolesIdentifican: string[]
  aspectosAMejorar: string[]
  pelicula: string
  serie: string
  caricatura: string
  deporte: string
  equipo: string
  jugadorOPersonaje: string
  comida: string
  mascotas: string
  formaDeElogio: string
  felicitarCumpleanos: boolean | null
  alergiasODisgustos: string
  completada: boolean
}

export interface Solicitud {
  id: string
  empleadoId: string
  empleadoNombre: string
  campo: string
  valorAnterior: string
  valorNuevo: string
  estado: EstadoSolicitud
  motivoRechazo: string
  creadaEn: string
}

export interface FichaCompleta {
  empleado: Empleado
  financieros: Financieros
  preferencias: Preferencias
  cedulaUrl: string | null
  cedulaDescargaUrl: string | null
  rifUrl: string | null
  rifDescargaUrl: string | null
  fotoUrl: string | null
  fotoDescargaUrl: string | null
}

export interface FichaAdmin extends FichaCompleta {
  compensacion: Compensacion | null
}

export interface DatosAlta {
  nombres: string
  apellidos: string
  correoCorporativo: string
  cargo: string
  fechaIngreso: string
  rol: Rol
  supervisorId?: string
}

export interface DatosPrimerIngreso {
  ci: string
  rif: string
  fechaNacimiento: string
  correoPersonal: string
  telefono: string
  pais: string
  ciudad: string
  financieros: Financieros
  cedula: File | null
  fotoRif: File | null
  fotoPerfil: File | null
}
