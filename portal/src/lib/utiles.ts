import type { Empleado } from '../types'

export const TIPOS_IMAGEN = /^image\/(jpeg|png|webp)$/
export const MAXIMO_BYTES_IMAGEN = 5 * 1024 * 1024

// Valida una imagen elegida por el usuario; devuelve el mensaje de error o ''.
export function errorDeImagen(f: File): string {
  if (!TIPOS_IMAGEN.test(f.type)) return 'La imagen debe ser JPG, PNG o WEBP.'
  if (f.size > MAXIMO_BYTES_IMAGEN) return 'La imagen supera los 5 MB.'
  return ''
}

// Reduce la foto de perfil a un cuadrado de hasta 600 px (JPG) para que pese poco.
export async function reducirFotoPerfil(archivo: File, lado = 600): Promise<File> {
  const bitmap = await createImageBitmap(archivo)
  const corte = Math.min(bitmap.width, bitmap.height)
  const destino = Math.min(lado, corte)
  const lienzo = document.createElement('canvas')
  lienzo.width = destino
  lienzo.height = destino
  lienzo.getContext('2d')!.drawImage(
    bitmap, (bitmap.width - corte) / 2, (bitmap.height - corte) / 2, corte, corte, 0, 0, destino, destino,
  )
  bitmap.close()
  const blob = await new Promise<Blob | null>((r) => lienzo.toBlob(r, 'image/jpeg', 0.85))
  if (!blob) throw new Error('No se pudo procesar la imagen')
  return new File([blob], 'perfil.jpg', { type: 'image/jpeg' })
}

export const nombreCompleto = (e: Pick<Empleado, 'nombres' | 'apellidos'>) =>
  `${e.nombres} ${e.apellidos}`.trim()

export const iniciales = (e: Pick<Empleado, 'nombres' | 'apellidos'>) =>
  `${e.nombres.charAt(0)}${e.apellidos.charAt(0)}`.toUpperCase()

// Las fechas llegan como AAAA-MM-DD; se leen sin zona horaria para no correr un día.
function partes(fecha: string): [number, number, number] | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(fecha)
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null
}

export function formatoFecha(fecha: string): string {
  const p = partes(fecha)
  return p ? `${String(p[2]).padStart(2, '0')}/${String(p[1]).padStart(2, '0')}/${p[0]}` : ''
}

export function antiguedad(ingreso: string, hoy = new Date()): string {
  const p = partes(ingreso)
  if (!p) return ''
  let meses = (hoy.getFullYear() - p[0]) * 12 + (hoy.getMonth() + 1 - p[1])
  if (hoy.getDate() < p[2]) meses -= 1
  meses = Math.max(meses, 0)
  const años = Math.floor(meses / 12)
  const resto = meses % 12
  if (años === 0) return `${resto} ${resto === 1 ? 'mes' : 'meses'}`
  return `${años} ${años === 1 ? 'año' : 'años'}${resto ? ` y ${resto} ${resto === 1 ? 'mes' : 'meses'}` : ''}`
}

export function mesDeNacimiento(fecha: string): number | null {
  const p = partes(fecha)
  return p ? p[1] : null
}

export function diaDeNacimiento(fecha: string): number {
  return partes(fecha)?.[2] ?? 0
}

export const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
]

// CSV con BOM y separador ";" para que Excel lo abra bien en español.
// Neutraliza prefijos de fórmulas (=, +, -, @, tab, CR) para prevenir inyección CSV.
export function descargarCsv(nombre: string, filas: string[][]) {
  const celda = (valor: string) => {
    const v = String(valor ?? '')
    let i = 0
    while (i < v.length && v.charCodeAt(i) <= 32) i += 1
    const seguro = /^[=+\-@\t\r]/.test(v) || /^[=+\-@]/.test(v.slice(i)) ? `'${v}` : v
    return `"${seguro.replace(/"/g, '""')}"`
  }
  const texto = '﻿' + filas.map((f) => f.map(celda).join(';')).join('\r\n')
  const url = URL.createObjectURL(new Blob([texto], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  a.click()
  URL.revokeObjectURL(url)
}
