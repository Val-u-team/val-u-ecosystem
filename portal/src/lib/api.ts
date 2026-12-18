import type {
  BorradorEvaluacion, BorradorFormulario, BorradorPago, BorradorPlantillaTecnica, Compensacion, DatosParaPagar, Pago, DatosAlta,
  DatosPrimerIngreso, Empleado, EntrevistaAsignada, EstadoFormulario, EstadoPostulacion, FichaAdmin,
  FichaCompleta, Financieros, FormularioReclutamiento, MiembroEquipo, PlantillaRubricaTecnica, Postulacion, Preferencias, Respuestas,
  Solicitud, SolicitudVacaciones, TipoCorreoReclutamiento,
} from '../types'

export type CambiosEmpleado = Partial<
  Pick<Empleado, 'nombres' | 'apellidos' | 'cargo' | 'departamento' | 'fechaIngreso' | 'pais' | 'ciudad' | 'telefono' | 'rol' | 'supervisorId'>
>

export interface Api {
  modo: 'demo' | 'supabase'
  sesion(): Promise<Empleado | null>
  onCambioSesion?(cb: (evento: 'recovery' | 'signed_in' | 'signed_out') => void): () => void
  iniciarSesion(correo: string, clave: string): Promise<Empleado>
  cerrarSesion(): Promise<void>
  recuperarClave(correo: string): Promise<void>
  cambiarClave(nueva: string): Promise<void>
  enviarBienvenidaPrimerAcceso(): Promise<void>

  miFicha(): Promise<FichaCompleta>
  completarPrimerIngreso(datos: DatosPrimerIngreso): Promise<void>
  actualizarCedula(archivo: File): Promise<void>
  actualizarRif(archivo: File): Promise<void>
  actualizarFotoPerfil(archivo: File): Promise<void>
  confirmarDatosBancariosIniciales(f: Pick<Financieros, 'cuentaBanco' | 'cuentaNumero' | 'cuentaTipo' | 'otroMetodoPago'>): Promise<void>
  guardarPreferencias(p: Preferencias): Promise<void>
  crearSolicitud(campo: string, valorNuevo: string): Promise<void>
  misSolicitudes(): Promise<Solicitud[]>

  // Vacaciones
  misVacaciones(): Promise<SolicitudVacaciones[]>
  solicitarVacaciones(inicio: string, fin: string, dias: number, pocaAnticipacion: boolean, nota: string): Promise<void>
  cancelarVacaciones(id: string): Promise<void>
  miEquipo(): Promise<MiembroEquipo[]>
  vacacionesDelEquipo(): Promise<SolicitudVacaciones[]>
  resolverVacaciones(id: string, aprobar: boolean, motivo: string, contraoferta?: { inicio: string; fin: string; dias: number }): Promise<void>
  responderContraofertaVacaciones(id: string, aceptar: boolean): Promise<void>

  // Reclutamiento: parte pública (sin iniciar sesión)
  formularioPublico(slug: string): Promise<FormularioReclutamiento | null>
  enviarPostulacion(
    slug: string, respuestas: Respuestas, archivos: Record<string, File>, versionPrivacidad: string,
  ): Promise<void>

  // Reclutamiento: administración
  listarFormularios(): Promise<FormularioReclutamiento[]>
  obtenerFormulario(id: string): Promise<FormularioReclutamiento>
  guardarFormulario(f: BorradorFormulario): Promise<string>
  cambiarEstadoFormulario(id: string, estado: EstadoFormulario): Promise<void>
  listarPostulaciones(formularioId: string): Promise<Postulacion[]>
  actualizarPostulacion(id: string, estado: EstadoPostulacion, notas: string): Promise<void>
  // Envía al candidato el enlace de Google Calendar del formulario para que elija día y hora.
  invitarEntrevista(postulacionId: string): Promise<void>
  asignarEntrevistadores(postulacionId: string, tecnicoId: string, ceoId: string): Promise<void>
  guardarEvaluacion(postulacionId: string, evaluacion: BorradorEvaluacion): Promise<void>
  enviarCorreoReclutamiento(
    postulacionId: string,
    tipo: TipoCorreoReclutamiento,
    asunto: string,
    cuerpo: string,
    motivoDescarte?: string,
  ): Promise<void>
  registrarCorreoReclutamiento(postulacionId: string, tipo: TipoCorreoReclutamiento, motivoDescarte?: string): Promise<void>
  actualizarOnboarding(postulacionId: string, checklist: Record<string, boolean>): Promise<void>
  // Entrevistas asignadas al usuario actual (Jefe Directo Fase 2 o CEO Fase 3).
  misEntrevistasAsignadas(): Promise<EntrevistaAsignada[]>
  // Plantillas reutilizables de preguntas técnicas para entrevistas Fase 2.
  listarPlantillasTecnicas(): Promise<PlantillaRubricaTecnica[]>
  guardarPlantillaTecnica(p: BorradorPlantillaTecnica): Promise<PlantillaRubricaTecnica>
  eliminarPlantillaTecnica(id: string): Promise<void>

  // Pagos: cada persona ve los suyos (solo los ya pagados)
  misPagos(): Promise<Pago[]>

  // Pagos: administración
  pagosDelMes(periodo: string): Promise<{ empleado: Empleado; pago: Pago | null }[]>
  datosDePago(empleadoId: string): Promise<DatosParaPagar>
  guardarPago(borrador: BorradorPago, factura: File | null, retencion: File | null): Promise<void>
  prepararMesDePagos(periodo: string): Promise<number>
  enviarAvisoPago(id: string): Promise<void>

  // Solo administrador
  listarEmpleados(): Promise<Empleado[]>
  ficha(id: string): Promise<FichaAdmin>
  guardarCompensacion(id: string, c: Compensacion): Promise<void>
  editarEmpleado(id: string, cambios: CambiosEmpleado): Promise<void>
  asignarResponsableDepartamento(departamento: string, supervisorId: string): Promise<number>
  cambiarActivo(id: string, activo: boolean): Promise<void>
  solicitudesPendientes(): Promise<Solicitud[]>
  resolverSolicitud(id: string, aprobar: boolean, motivo: string): Promise<void>
  altaEmpleado(datos: DatosAlta): Promise<void>
  todasPreferencias(): Promise<{ empleado: Empleado; preferencias: Preferencias }[]>
}

const hayServidor = Boolean(
  import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY,
)

// Con las variables de Supabase, la app usa el servidor real. Sin ellas, la demostración (datos
// ficticios en el navegador) solo se permite en desarrollo o si se pidió a propósito con
// VITE_MODO_DEMO=1 (`npm run build:demo`). En cualquier otro caso la app se niega a arrancar:
// así un olvido de configuración en producción nunca deja cuentas de demostración abiertas.
export async function crearApi(): Promise<Api> {
  if (hayServidor) {
    const { crearSupabaseApi } = await import('./supabaseApi')
    return crearSupabaseApi()
  }
  if (import.meta.env.DEV || import.meta.env.VITE_MODO_DEMO === '1') {
    const { crearDemoApi } = await import('./demoApi')
    return crearDemoApi()
  }
  throw new Error('Falta configurar la conexión con el servidor (VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY).')
}
