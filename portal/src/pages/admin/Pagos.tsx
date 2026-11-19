import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { useAuth } from '../../auth'
import {
  PAGO_VACIO, TIPOS_DOCUMENTO_PAGO, aBorrador, errorDePago, etiquetaPeriodo, formatoMonto,
  mensajeAvisoPago, mesDePeriodo, periodoActual, periodoDeMes,
} from '../../lib/pagos'
import { descargarCsv, formatoFecha, nombreCompleto } from '../../lib/utiles'
import type { BorradorPago, Empleado, EstadoPago, Pago } from '../../types'

interface Fila { empleado: Empleado; pago: Pago | null }

const aTexto = (n: number) => (n === 0 ? '' : String(n))
const aNumero = (t: string) => Number(t.trim().replace(',', '.') || 0)

export default function Pagos() {
  const { api } = useAuth()
  const [mes, setMes] = useState(mesDePeriodo(periodoActual()))
  const [filas, setFilas] = useState<Fila[] | null>(null)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [abierto, setAbierto] = useState<Fila | null>(null)
  const [borrador, setBorrador] = useState<BorradorPago | null>(null)
  const [montoTexto, setMontoTexto] = useState('')
  const [bonoTexto, setBonoTexto] = useState('')
  const [factura, setFactura] = useState<File | null>(null)
  const [retencion, setRetencion] = useState<File | null>(null)

  const periodo = periodoDeMes(mes)

  const cargar = useCallback(async () => {
    try { setFilas(await api.pagosDelMes(periodo)) }
    catch (err) { setError(err instanceof Error ? err.message : 'No se pudieron cargar los pagos') }
  }, [api, periodo])

  useEffect(() => { setFilas(null); void cargar() }, [cargar])

  // Escape cierra la ventana de edición.
  useEffect(() => {
    if (!abierto) return
    const alPulsar = (ev: KeyboardEvent) => { if (ev.key === 'Escape') setAbierto(null) }
    window.addEventListener('keydown', alPulsar)
    return () => window.removeEventListener('keydown', alPulsar)
  }, [abierto])

  const resumen = useMemo(() => {
    const pagados = (filas ?? []).filter((f) => f.pago?.estado === 'pagado')
    const porMoneda = (campo: 'total' | 'bono') => {
      const suma = new Map<string, number>()
      for (const f of pagados) suma.set(f.pago!.moneda, (suma.get(f.pago!.moneda) ?? 0) + f.pago![campo])
      return [...suma].map(([m, n]) => formatoMonto(n, m)).join(' + ') || formatoMonto(0, 'USD')
    }
    const sinRegistro = (filas ?? []).filter((f) => !f.pago).length
    const pendientes = (filas ?? []).filter((f) => f.pago?.estado === 'pendiente').length
    const sinDocumentos = pagados.filter((f) => !f.pago!.factura || !f.pago!.retencion).length
    const sinAviso = pagados.filter((f) => !f.pago!.avisoEnviadoEn)
    return { pagado: porMoneda('total'), bonos: porMoneda('bono'), sinRegistro, pendientes, sinDocumentos, sinAviso }
  }, [filas])

  if (!filas) return error ? <p className="error">{error}</p> : <p className="suave">Cargando…</p>

  const ejecutar = async (tarea: () => Promise<string>) => {
    setError(''); setAviso(''); setOcupado(true)
    try { setAviso(await tarea()); await cargar() }
    catch (err) { setError(err instanceof Error ? err.message : 'No se pudo completar la acción') }
    finally { setOcupado(false) }
  }

  const nota = api.modo === 'demo' ? ' En la demostración no se envía correo real.' : ''

  const abrir = (f: Fila) => {
    const b = f.pago ? aBorrador(f.pago) : PAGO_VACIO(f.empleado.id, periodo)
    setAbierto(f); setBorrador(b); setMontoTexto(aTexto(b.montoBase)); setBonoTexto(aTexto(b.bono))
    setFactura(null); setRetencion(null); setError(''); setAviso('')
  }

  const guardar = async (ev: FormEvent) => {
    ev.preventDefault()
    if (!borrador) return
    const final = { ...borrador, montoBase: aNumero(montoTexto), bono: aNumero(bonoTexto) }
    const problema = errorDePago(final)
    if (problema) return setError(problema)
    setError(''); setOcupado(true)
    try {
      await api.guardarPago(final, factura, retencion)
      setAbierto(null)
      setAviso('Pago guardado.')
      await cargar()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el pago')
    } finally {
      setOcupado(false)
    }
  }

  const preparar = () => void ejecutar(async () => {
    const creados = await api.prepararMesDePagos(periodo)
    return creados === 0
      ? 'Todas las personas ya tienen un registro este mes.'
      : `Se crearon ${creados} pagos pendientes con el monto del mes anterior. Revisa los montos y agrega los bonos.`
  })

  const avisarUno = (p: Pago) => void ejecutar(async () => {
    await api.enviarAvisoPago(p.id)
    return `Aviso registrado.${nota}`
  })

  const avisarTodos = () => void ejecutar(async () => {
    for (const f of resumen.sinAviso) await api.enviarAvisoPago(f.pago!.id)
    return `Avisos registrados para ${resumen.sinAviso.length} ${resumen.sinAviso.length === 1 ? 'persona' : 'personas'}.${nota}`
  })

  const exportar = () => {
    descargarCsv(`pagos-${mes}.csv`, [
      ['Empleado', 'Correo corporativo', 'Período', 'Monto base', 'Bono', 'Concepto del bono', 'Total', 'Moneda', 'Estado', 'Fecha de pago', 'Factura', 'Comprobante de retención', 'Aviso'],
      ...filas.map(({ empleado: e, pago: p }) => [
        nombreCompleto(e), e.correoCorporativo, etiquetaPeriodo(periodo),
        p ? String(p.montoBase) : '', p ? String(p.bono) : '', p?.conceptoBono ?? '', p ? String(p.total) : '',
        p?.moneda ?? '', p ? p.estado : 'sin registro', p?.fechaPago ?? '', p?.factura?.nombre ?? '',
        p?.retencion?.nombre ?? '', p?.avisoEnviadoEn ? formatoFecha(p.avisoEnviadoEn) : '',
      ]),
    ])
  }

  const muestra = mensajeAvisoPago('Nombre', periodo, true, true, `${window.location.origin}/mis-pagos`)
  const mensajeAbierto = abierto?.pago
    ? mensajeAvisoPago(abierto.empleado.nombres, periodo, Boolean(abierto.pago.factura), Boolean(abierto.pago.retencion), `${window.location.origin}/mis-pagos`)
    : null

  return (
    <>
      <div className="cabecera-pagina">
        <h1>Pagos</h1>
        <div className="acciones">
          <button className="secundario" onClick={exportar}>Exportar a Excel (CSV)</button>
          <button className="acento" disabled={ocupado} onClick={preparar}>Preparar mes</button>
        </div>
      </div>

      <div className="tarjeta rejilla-2">
        <div className="campo" style={{ marginBottom: 0 }}>
          <label htmlFor="mes">Mes</label>
          <input id="mes" type="month" value={mes} onChange={(e) => e.target.value && setMes(e.target.value)} />
        </div>
      </div>

      {error && !abierto && <p className="error" role="alert">{error}</p>}
      {aviso && <p className="exito" role="status">{aviso}</p>}

      <div className="rejilla">
        <div className="tarjeta"><div className="cifra">{resumen.pagado}</div><div className="suave">pagado en {etiquetaPeriodo(periodo)}</div></div>
        <div className="tarjeta"><div className="cifra">{resumen.bonos}</div><div className="suave">en bonos</div></div>
        <div className="tarjeta">
          <div className="cifra">{resumen.pendientes + resumen.sinRegistro}</div>
          <div className="suave">por pagar ({resumen.sinRegistro} sin registro, {resumen.pendientes} pendientes)</div>
        </div>
        <div className="tarjeta"><div className="cifra">{resumen.sinDocumentos}</div><div className="suave">pagados sin factura o retención</div></div>
      </div>

      <div className="cabecera-pagina">
        <h2 style={{ margin: 0 }}>Detalle por persona</h2>
        {resumen.sinAviso.length > 0 && (
          <button disabled={ocupado} onClick={avisarTodos}>Avisar a {resumen.sinAviso.length} {resumen.sinAviso.length === 1 ? 'persona' : 'personas'}</button>
        )}
      </div>
      <div className="tarjeta tabla-envoltura">
        <table>
          <thead>
            <tr><th>Persona</th><th>Monto base</th><th>Bono</th><th>Total</th><th>Estado</th><th>Factura</th><th>Retención</th><th>Aviso</th><th></th></tr>
          </thead>
          <tbody>
            {filas.map((f) => {
              const p = f.pago
              return (
                <tr key={f.empleado.id}>
                  <td><strong>{nombreCompleto(f.empleado)}</strong></td>
                  <td style={{ whiteSpace: 'nowrap' }}>{p ? formatoMonto(p.montoBase, p.moneda) : '—'}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{p && p.bono > 0 ? formatoMonto(p.bono, p.moneda) : '—'}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{p ? <strong>{formatoMonto(p.total, p.moneda)}</strong> : '—'}</td>
                  <td>
                    {!p ? <span className="estado baja">Sin registro</span>
                      : <span className={`estado ${p.estado === 'pagado' ? 'activo' : 'pendiente'}`}>{p.estado === 'pagado' ? 'Pagado' : 'Pendiente'}</span>}
                  </td>
                  <td>{p?.factura ? '✓' : '—'}</td>
                  <td>{p?.retencion ? '✓' : '—'}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {p?.avisoEnviadoEn
                      ? <span className="suave">{formatoFecha(p.avisoEnviadoEn)}</span>
                      : p?.estado === 'pagado'
                        ? <button className="chico secundario" disabled={ocupado} onClick={() => avisarUno(p)}>Enviar aviso</button>
                        : '—'}
                  </td>
                  <td><button className="chico secundario" onClick={() => abrir(f)}>{p ? 'Editar' : 'Registrar'}</button></td>
                </tr>
              )
            })}
            {filas.length === 0 && <tr><td colSpan={9} className="suave">No hay empleados activos.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="tarjeta">
        <h2>Mensaje estándar del aviso</h2>
        <p className="ayuda">Se envía al correo corporativo. No lleva archivos: la persona descarga sus documentos desde Mis pagos.</p>
        <p style={{ fontWeight: 700, marginBottom: 6 }}>Asunto: {muestra.asunto}</p>
        <pre className="mensaje-modelo">{muestra.cuerpo}</pre>
      </div>

      {abierto && borrador && (
        <div className="fondo-modal" role="dialog" aria-modal="true" aria-labelledby="titulo-pago">
          <form className="modal" style={{ maxWidth: 520 }} onSubmit={guardar}>
            <h2 id="titulo-pago">{nombreCompleto(abierto.empleado)} · {etiquetaPeriodo(periodo)}</h2>
            <div className="rejilla-2">
              <div className="campo">
                <label htmlFor="monto">Monto base</label>
                <input id="monto" inputMode="decimal" value={montoTexto} onChange={(e) => setMontoTexto(e.target.value)} />
              </div>
              <div className="campo">
                <label htmlFor="moneda">Moneda</label>
                <input id="moneda" maxLength={3} value={borrador.moneda} onChange={(e) => setBorrador({ ...borrador, moneda: e.target.value.toUpperCase() })} />
              </div>
              <div className="campo">
                <label htmlFor="bono">Bono (opcional)</label>
                <input id="bono" inputMode="decimal" value={bonoTexto} onChange={(e) => setBonoTexto(e.target.value)} />
              </div>
              <div className="campo">
                <label htmlFor="concepto">Concepto del bono</label>
                <input id="concepto" disabled={aNumero(bonoTexto) <= 0} value={borrador.conceptoBono}
                  onChange={(e) => setBorrador({ ...borrador, conceptoBono: e.target.value })} />
              </div>
              <div className="campo">
                <label htmlFor="estado">Estado</label>
                <select id="estado" value={borrador.estado} onChange={(e) => setBorrador({ ...borrador, estado: e.target.value as EstadoPago })}>
                  <option value="pendiente">Pendiente</option>
                  <option value="pagado">Pagado</option>
                </select>
              </div>
              <div className="campo">
                <label htmlFor="fecha">Fecha de pago</label>
                <input id="fecha" type="date" value={borrador.fechaPago} onChange={(e) => setBorrador({ ...borrador, fechaPago: e.target.value })} />
              </div>
            </div>
            <p className="ayuda">Total: {formatoMonto(aNumero(montoTexto) + aNumero(bonoTexto), borrador.moneda || 'USD')}. La persona solo ve el pago cuando está en estado Pagado.</p>

            <div className="campo">
              <label htmlFor="factura">Factura (PDF o imagen)</label>
              <input id="factura" type="file" accept={TIPOS_DOCUMENTO_PAGO} onChange={(e) => setFactura(e.target.files?.[0] ?? null)} />
              {abierto.pago?.factura && <div className="ayuda">Actual: {abierto.pago.factura.nombre}. Si subes otra, la reemplaza.</div>}
            </div>
            <div className="campo">
              <label htmlFor="retencion">Comprobante de retención (PDF o imagen)</label>
              <input id="retencion" type="file" accept={TIPOS_DOCUMENTO_PAGO} onChange={(e) => setRetencion(e.target.files?.[0] ?? null)} />
              {abierto.pago?.retencion && <div className="ayuda">Actual: {abierto.pago.retencion.nombre}. Si subes otro, lo reemplaza.</div>}
            </div>

            {mensajeAbierto && abierto.pago?.estado === 'pagado' && (
              <p className="ayuda">
                Aviso por correo:{' '}
                <a href={`mailto:${abierto.empleado.correoCorporativo}?subject=${encodeURIComponent(mensajeAbierto.asunto)}&body=${encodeURIComponent(mensajeAbierto.cuerpo)}`}>
                  escribirle desde mi correo
                </a>
              </p>
            )}

            {error && <p className="error" role="alert">{error}</p>}
            <div className="acciones">
              <button type="submit" disabled={ocupado}>Guardar</button>
              <button type="button" className="secundario" onClick={() => setAbierto(null)}>Cancelar</button>
            </div>
          </form>
        </div>
      )}
    </>
  )
}
