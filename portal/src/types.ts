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
  perfilCompleto: boolean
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
