import type { Api, CambiosEmpleado } from './api'
import {
  CAMPOS_SOLICITABLES, FINANCIEROS_VACIOS, PREGUNTAS_LISTA, PREFERENCIAS_VACIAS,
  grupoDeCampo, valorActual,
} from './campos'
import type {
  Compensacion, DatosAlta, DatosPrimerIngreso, Empleado, FichaAdmin,
  FichaCompleta, Financieros, Preferencias, Solicitud,
} from '../types'

interface Registro {
  empleado: Empleado
  financieros: Financieros
  preferencias: Preferencias
  compensacion: Compensacion | null
}

interface Estado {
  registros: Registro[]
  solicitudes: Solicitud[]
}

const CLAVE_ESTADO = 'valu-demo-estado'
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

async function guardarArchivo(id: string, tipo: 'cedula' | 'rif' | 'foto', f: File) {
  archivos.set(`${id}:${tipo}`, await leerComoUrl(f))
  try { localStorage.setItem(CLAVE_ARCHIVOS, JSON.stringify([...archivos])) } catch { /* sin espacio: queda solo en memoria */ }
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
    ciudad: completo ? ciudad : '', cargo, perfilCompleto: completo,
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
      ? { ...FINANCIEROS_VACIOS, pmBanco: 'Banco Demo', pmTelefono: e.telefono, pmCi: e.ci }
      : { ...FINANCIEROS_VACIOS },
    preferencias: e.perfilCompleto ? preferenciasDemo(i + 1) : { ...PREFERENCIAS_VACIAS },
    compensacion: e.perfilCompleto
      ? { tipo: i % 2 ? 'mensual' : 'por_hora', monto: 12 + i * 3, moneda: 'USD', rsu: '' }
      : null,
  }))
  return { registros, solicitudes: [] }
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
    async cambiarClave() { await pausa() },

    async miFicha() {
      await pausa()
      return fichaDe(buscar(leer(), usuarioId()))
    },

    async completarPrimerIngreso(d: DatosPrimerIngreso) {
      const e = leer()
      const r = buscar(e, usuarioId())
      if (r.empleado.perfilCompleto) throw new Error('El perfil ya fue completado')
      Object.assign(r.empleado, {
        ci: d.ci, rif: d.rif, fechaNacimiento: d.fechaNacimiento, correoPersonal: d.correoPersonal,
        telefono: d.telefono, pais: d.pais, ciudad: d.ciudad, perfilCompleto: true,
      })
      r.financieros = d.financieros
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

    async guardarPreferencias(p) {
      const e = leer()
      buscar(e, usuarioId()).preferencias = p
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
      Object.assign(buscar(e, id).empleado, cambios)
      guardar(e)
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
          cargo: d.cargo, perfilCompleto: false,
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
