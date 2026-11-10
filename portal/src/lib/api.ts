import type {
  Compensacion, DatosAlta, DatosPrimerIngreso, Empleado, FichaAdmin,
  FichaCompleta, Preferencias, Solicitud,
} from '../types'

export type CambiosEmpleado = Partial<
  Pick<Empleado, 'nombres' | 'apellidos' | 'cargo' | 'fechaIngreso' | 'pais' | 'ciudad' | 'telefono' | 'rol'>
>

export interface Api {
  modo: 'demo' | 'supabase'
  sesion(): Promise<Empleado | null>
  iniciarSesion(correo: string, clave: string): Promise<Empleado>
  cerrarSesion(): Promise<void>
  recuperarClave(correo: string): Promise<void>
  cambiarClave(nueva: string): Promise<void>

  miFicha(): Promise<FichaCompleta>
  completarPrimerIngreso(datos: DatosPrimerIngreso): Promise<void>
  actualizarCedula(archivo: File): Promise<void>
  actualizarRif(archivo: File): Promise<void>
  actualizarFotoPerfil(archivo: File): Promise<void>
  guardarPreferencias(p: Preferencias): Promise<void>
  crearSolicitud(campo: string, valorNuevo: string): Promise<void>
  misSolicitudes(): Promise<Solicitud[]>

  // Solo administrador
  listarEmpleados(): Promise<Empleado[]>
  ficha(id: string): Promise<FichaAdmin>
  guardarCompensacion(id: string, c: Compensacion): Promise<void>
  editarEmpleado(id: string, cambios: CambiosEmpleado): Promise<void>
  cambiarActivo(id: string, activo: boolean): Promise<void>
  solicitudesPendientes(): Promise<Solicitud[]>
  resolverSolicitud(id: string, aprobar: boolean, motivo: string): Promise<void>
  altaEmpleado(datos: DatosAlta): Promise<void>
  todasPreferencias(): Promise<{ empleado: Empleado; preferencias: Preferencias }[]>
}

const hayServidor = Boolean(
  import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY,
)

// Sin variables de entorno de Supabase, la app corre en modo demostración
// con datos ficticios guardados en el navegador.
export async function crearApi(): Promise<Api> {
  if (hayServidor) {
    const { crearSupabaseApi } = await import('./supabaseApi')
    return crearSupabaseApi()
  }
  const { crearDemoApi } = await import('./demoApi')
  return crearDemoApi()
}
