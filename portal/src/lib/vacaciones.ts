import type { SolicitudVacaciones } from '../types'

// Política de vacaciones de Val-u:
// - 12 días hábiles pagos por período, no acumulables, desde los 6 meses de ingreso.
// - +2 días por cada año de antigüedad desde el inicio del segundo año, hasta 20 en total.
// - Feriados (no cuentan como días de vacaciones): jueves y viernes de Semana Santa,
//   24, 25 y 31 de diciembre y 1 de enero.
// - Aviso recomendado de 15 días hábiles; mínimo 10 (negociable: solo se marca, no se bloquea).
export const DIAS_BASE = 12
export const DIAS_EXTRA_POR_ANIO = 2
export const DIAS_MAXIMOS = 20
export const MESES_ESPERA = 6
export const ANTICIPACION_RECOMENDADA = 15
export const ANTICIPACION_MINIMA = 10

const DIA_MS = 86_400_000

// Todas las fechas viajan como texto AAAA-MM-DD y se operan en UTC para evitar corrimientos.
export const aFecha = (s: string): Date => {
  const [a, m, d] = s.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, d))
}
export const desdeFecha = (d: Date): string => d.toISOString().slice(0, 10)
export const sumarDias = (s: string, n: number): string => desdeFecha(new Date(aFecha(s).getTime() + n * DIA_MS))

export function hoyISO(hoy = new Date()): string {
  return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`
}

export function sumarMeses(s: string, meses: number): string {
  const [a, m, d] = s.split('-').map(Number)
  const total = (m - 1) + meses
  const anio = a + Math.floor(total / 12)
  const mes = ((total % 12) + 12) % 12
  const ultimo = new Date(Date.UTC(anio, mes + 1, 0)).getUTCDate()
  return desdeFecha(new Date(Date.UTC(anio, mes, Math.min(d, ultimo))))
}

// Domingo de Pascua (calendario gregoriano, algoritmo de Meeus/Jones/Butcher).
export function pascua(anio: number): string {
  const a = anio % 19
  const b = Math.floor(anio / 100)
  const c = anio % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const mes = Math.floor((h + l - 7 * m + 114) / 31)
  const dia = ((h + l - 7 * m + 114) % 31) + 1
  return desdeFecha(new Date(Date.UTC(anio, mes - 1, dia)))
}

const cacheFeriados = new Map<number, Set<string>>()

export function feriados(anio: number): Set<string> {
  let f = cacheFeriados.get(anio)
  if (!f) {
    const p = pascua(anio)
    f = new Set([sumarDias(p, -3), sumarDias(p, -2), `${anio}-12-24`, `${anio}-12-25`, `${anio}-12-31`, `${anio}-01-01`])
    cacheFeriados.set(anio, f)
  }
  return f
}

const esFinDeSemana = (s: string) => [0, 6].includes(aFecha(s).getUTCDay())
const esFeriado = (s: string) => feriados(Number(s.slice(0, 4))).has(s)
export const esHabil = (s: string) => !esFinDeSemana(s) && !esFeriado(s)

function recorrer(inicio: string, fin: string, fn: (dia: string) => void) {
  for (let f = inicio; f <= fin; f = sumarDias(f, 1)) fn(f)
}

export function contarHabiles(inicio: string, fin: string): number {
  let n = 0
  recorrer(inicio, fin, (d) => { if (esHabil(d)) n += 1 })
  return n
}

// Feriados que caen en día de semana dentro del rango (los que "se pierden" del conteo).
export function feriadosEnRango(inicio: string, fin: string): string[] {
  const lista: string[] = []
  recorrer(inicio, fin, (d) => { if (!esFinDeSemana(d) && esFeriado(d)) lista.push(d) })
  return lista
}

export const derechoDelPeriodo = (indice: number) =>
  Math.min(DIAS_BASE + DIAS_EXTRA_POR_ANIO * indice, DIAS_MAXIMOS)

export interface Periodo {
  indice: number
  inicio: string
  fin: string
  derecho: number
  elegibleDesde: string
}

// El "año de vacaciones" va de un aniversario de ingreso al siguiente.
export function periodoDe(ingreso: string, fecha: string): Periodo | null {
  if (!ingreso || fecha < ingreso) return null
  let indice = 0
  while (sumarMeses(ingreso, 12 * (indice + 1)) <= fecha) indice += 1
  const inicio = sumarMeses(ingreso, 12 * indice)
  return {
    indice,
    inicio,
    fin: sumarDias(sumarMeses(ingreso, 12 * (indice + 1)), -1),
    derecho: derechoDelPeriodo(indice),
    elegibleDesde: indice === 0 ? sumarMeses(ingreso, MESES_ESPERA) : inicio,
  }
}

export interface ResumenPeriodo extends Periodo {
  tomados: number
  pendientes: number
  disponibles: number
  venceEnDias: number
}

export function resumenDelPeriodo(p: Periodo, solicitudes: SolicitudVacaciones[], hoy: string): ResumenPeriodo {
  const delPeriodo = solicitudes.filter((s) => s.fechaInicio >= p.inicio && s.fechaInicio <= p.fin)
  const suma = (estado: SolicitudVacaciones['estado']) =>
    delPeriodo.filter((s) => s.estado === estado).reduce((t, s) => t + s.dias, 0)
  const tomados = suma('aprobada')
  const pendientes = suma('pendiente') + suma('contraoferta_pendiente')
  return {
    ...p,
    tomados,
    pendientes,
    disponibles: Math.max(p.derecho - tomados - pendientes, 0),
    venceEnDias: Math.round((aFecha(p.fin).getTime() - aFecha(hoy).getTime()) / DIA_MS),
  }
}

export interface Validacion {
  dias: number
  feriados: string[]
  errores: string[]
  avisos: string[]
  pocaAnticipacion: boolean
}

const fechaCorta = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}`

export function validarSolicitud(
  ingreso: string, inicio: string, fin: string, existentes: SolicitudVacaciones[], hoy: string,
): Validacion {
  const v: Validacion = { dias: 0, feriados: [], errores: [], avisos: [], pocaAnticipacion: false }
  if (!inicio || !fin) return v

  if (fin < inicio) { v.errores.push('La fecha final no puede ser anterior a la inicial.'); return v }
  if (inicio <= hoy) v.errores.push('La fecha de inicio debe ser posterior a hoy.')

  v.dias = contarHabiles(inicio, fin)
  v.feriados = feriadosEnRango(inicio, fin)
  if (v.dias === 0) v.errores.push('Las fechas elegidas no incluyen días hábiles.')

  const periodo = periodoDe(ingreso, inicio)
  if (!periodo) {
    v.errores.push('La fecha de inicio es anterior a tu ingreso a Val-u.')
  } else {
    if (inicio < periodo.elegibleDesde) {
      v.errores.push(`Podrás tomar vacaciones a partir del ${fechaCorta(periodo.elegibleDesde)} (6 meses de ingreso).`)
    }
    if (fin > periodo.fin) {
      v.errores.push(`Las vacaciones no pueden cruzar tu aniversario (${fechaCorta(sumarDias(periodo.fin, 1))}). Divide la solicitud en dos.`)
    }
    const resumen = resumenDelPeriodo(periodo, existentes, hoy)
    if (v.dias > resumen.disponibles) {
      v.errores.push(`Solo te quedan ${resumen.disponibles} días disponibles en ese período y pides ${v.dias}.`)
    }
  }

  const choca = existentes.some((s) =>
    (s.estado === 'pendiente' || s.estado === 'contraoferta_pendiente' || s.estado === 'aprobada') && (
      (s.fechaInicio <= fin && s.fechaFin >= inicio) ||
      (s.estado === 'contraoferta_pendiente' && Boolean(s.contraFechaInicio && s.contraFechaFin) &&
        s.contraFechaInicio <= fin && s.contraFechaFin >= inicio)
    ))
  if (choca) v.errores.push('Ya tienes una solicitud pendiente o aprobada que se cruza con estas fechas.')

  const anticipacion = contarHabiles(sumarDias(hoy, 1), sumarDias(inicio, -1))
  if (anticipacion < ANTICIPACION_MINIMA) {
    v.pocaAnticipacion = true
    v.avisos.push(`Avisas con ${anticipacion} días hábiles de anticipación (mínimo ${ANTICIPACION_MINIMA}). Tu supervisor decidirá si la acepta.`)
  } else if (anticipacion < ANTICIPACION_RECOMENDADA) {
    v.avisos.push(`Se recomienda avisar con ${ANTICIPACION_RECOMENDADA} días hábiles; avisas con ${anticipacion}.`)
  }
  return v
}
