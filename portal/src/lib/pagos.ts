import type { BorradorPago, Pago } from '../types'
import { MESES } from './utiles'

export const TIPOS_DOCUMENTO_PAGO = 'application/pdf,image/jpeg,image/png,image/webp'
export const MAXIMO_BYTES_PAGO = 5 * 1024 * 1024

// Los períodos viajan como AAAA-MM-01; el campo de mes del navegador usa AAAA-MM.
export const periodoDeMes = (mes: string) => `${mes}-01`
export const mesDePeriodo = (periodo: string) => periodo.slice(0, 7)

export function periodoActual(hoy = new Date()): string {
  return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-01`
}

export function mesAnterior(periodo: string): string {
  const [a, m] = periodo.split('-').map(Number)
  const d = new Date(Date.UTC(a, m - 2, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-01`
}

export function etiquetaPeriodo(periodo: string): string {
  const [a, m] = periodo.split('-').map(Number)
  const mes = MESES[m - 1] ?? ''
  return `${mes.charAt(0).toUpperCase()}${mes.slice(1)} ${a}`
}

export function formatoMonto(monto: number, moneda: string): string {
  try {
    // Formato venezolano (USD 4.600,50): con separador de miles y el código de la moneda, sin ambigüedad.
    return new Intl.NumberFormat('es-VE', { style: 'currency', currency: moneda || 'USD', currencyDisplay: 'code' }).format(monto)
  } catch {
    return `${monto.toFixed(2)} ${moneda}`
  }
}

export const PAGO_VACIO = (empleadoId: string, periodo: string): BorradorPago => ({
  empleadoId, periodo, montoBase: 0, bono: 0, conceptoBono: '', moneda: 'USD', fechaPago: '', estado: 'pendiente',
})

export const aBorrador = (p: Pago): BorradorPago => ({
  empleadoId: p.empleadoId, periodo: p.periodo, montoBase: p.montoBase, bono: p.bono,
  conceptoBono: p.conceptoBono, moneda: p.moneda, fechaPago: p.fechaPago, estado: p.estado,
})

// Devuelve el primer error del borrador (o '' si está bien).
export function errorDePago(b: BorradorPago): string {
  if (!Number.isFinite(b.montoBase) || b.montoBase < 0) return 'El monto base debe ser un número de 0 en adelante.'
  if (!Number.isFinite(b.bono) || b.bono < 0) return 'El bono debe ser un número de 0 en adelante.'
  if (b.bono > 0 && !b.conceptoBono.trim()) return 'Indica el concepto del bono.'
  if (!/^[A-Za-z]{3}$/.test(b.moneda.trim())) return 'La moneda se escribe con 3 letras (por ejemplo USD).'
  return ''
}

export function errorDeArchivoPago(f: File): string {
  if (!TIPOS_DOCUMENTO_PAGO.split(',').includes(f.type)) return 'Sube un PDF o una imagen JPG, PNG o WEBP.'
  if (f.size > MAXIMO_BYTES_PAGO) return 'El archivo supera los 5 MB.'
  return ''
}

// Mensaje estándar del aviso de pago. No lleva los documentos: remite al portal.
export function mensajeAvisoPago(
  nombre: string, periodo: string, conFactura: boolean, conRetencion: boolean, enlace: string,
): { asunto: string; cuerpo: string } {
  const primerNombre = nombre.trim().split(/\s+/)[0] || 'hola'
  const mes = etiquetaPeriodo(periodo)
  const documentos = [conFactura && 'tu factura', conRetencion && 'tu comprobante de retención']
    .filter(Boolean).join(' y ')
  return {
    asunto: `Tu pago de ${mes} en Val-u`,
    cuerpo: [
      `Hola ${primerNombre},`,
      '',
      `Tu pago de ${mes} ya está registrado.`,
      documentos ? `Ya puedes descargar ${documentos} entrando a Mis pagos:` : 'Puedes ver el detalle entrando a Mis pagos:',
      enlace,
      '',
      'Por seguridad, los documentos no se envían por correo: se descargan desde el portal con tu sesión.',
      'Si tienes alguna duda, responde a este correo.',
      '',
      'Equipo de Val-u',
    ].join('\n'),
  }
}
