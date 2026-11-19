import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { useAuth } from '../../auth'
import { IconoCopiar, IconoLapiz } from '../../components/Iconos'
import {
  PAGO_VACIO, TIPOS_DOCUMENTO_PAGO, aBorrador, errorDePago, etiquetaPeriodo, formatoMonto,
  mensajeAvisoPago, mesDePeriodo, periodoActual, periodoDeMes,
} from '../../lib/pagos'
import { descargarCsv, formatoFecha, nombreCompleto } from '../../lib/utiles'
import type { BorradorPago, DatosParaPagar, Empleado, EstadoPago, Pago } from '../../types'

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
  // Persona sobre la que se hizo clic (queda sombreada para no perderla de vista mientras se paga).
  const [seleccionada, setSeleccionada] = useState<string | null>(null)
  const [pagando, setPagando] = useState<Fila | null>(null)
  const [datosPago, setDatosPago] = useState<DatosParaPagar | null>(null)
  const [copiado, setCopiado] = useState('')

  const periodo = periodoDeMes(mes)

  const cargar = useCallback(async () => {
    try { setFilas(await api.pagosDelMes(periodo)) }
    catch (err) { setError(err instanceof Error ? err.message : 'No se pudieron cargar los pagos') }
  }, [api, periodo])

  useEffect(() => { setFilas(null); void cargar() }, [cargar])

  // Escape cierra la ventana que esté abierta.
  const hayVentana = Boolean(abierto || pagando)
  useEffect(() => {
    if (!hayVentana) return
    const alPulsar = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') { setAbierto(null); setPagando(null) }
    }
    window.addEventListener('keydown', alPulsar)
    return () => window.removeEventListener('keydown', alPulsar)
  }, [hayVentana])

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

  // Clic en una persona: se sombrea su fila y se abre la ventana con los datos para pagarle.
  const abrirPago = (f: Fila) => {
    setSeleccionada(f.empleado.id); setPagando(f); setDatosPago(null); setCopiado(''); setError(''); setAviso('')
    api.datosDePago(f.empleado.id).then(setDatosPago)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'No se pudieron cargar los datos de pago'))
  }

  const copiar = async (texto: string, clave: string) => {
    try {
      await navigator.clipboard.writeText(texto)
      setCopiado(clave)
      setTimeout(() => setCopiado((actual) => (actual === clave ? '' : actual)), 1500)
    } catch {
      setError('No se pudo copiar automáticamente: selecciona el texto y cópialo.')
    }
  }

  const marcarPagado = async (p: Pago) => {
    setError(''); setOcupado(true)
    try {
      await api.guardarPago({ ...aBorrador(p), estado: 'pagado' }, null, null)
      setPagando(null)
      setAviso('Pago marcado como pagado.')
      await cargar()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo marcar el pago')
    } finally {
      setOcupado(false)
    }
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
      <p className="ayuda">Haz clic en una persona para ver los datos con los que pagarle: su fila queda sombreada mientras trabajas.</p>
      <div className="tarjeta tabla-envoltura">
        <table>
          <thead>
            <tr><th>Persona</th><th>Monto base</th><th>Bono</th><th>Total</th><th>Estado</th><th>Factura</th><th>Retención</th><th>Aviso</th><th></th></tr>
          </thead>
          <tbody>
            {filas.map((f) => {
              const p = f.pago
              return (
                <tr key={f.empleado.id} tabIndex={0}
                  className={`clicable${seleccionada === f.empleado.id ? ' fila-seleccionada' : ''}`}
                  onClick={() => abrirPago(f)}
                  onKeyDown={(ev) => { if (ev.key === 'Enter' && ev.target === ev.currentTarget) abrirPago(f) }}>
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
                        ? <button className="chico secundario" disabled={ocupado} onClick={(ev) => { ev.stopPropagation(); avisarUno(p) }}>Enviar aviso</button>
                        : '—'}
                  </td>
                  <td>
                    <button type="button" className="boton-icono" onClick={(ev) => { ev.stopPropagation(); abrir(f) }}
                      aria-label={`${p ? 'Editar' : 'Registrar'} el pago de ${nombreCompleto(f.empleado)}`}
                      title={p ? 'Editar pago' : 'Registrar pago'}><IconoLapiz /></button>
                  </td>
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

      {pagando && (() => {
        const p = pagando.pago
        const f = datosPago?.financieros
        const dato = (etiqueta: string, valor: string | undefined, clave: string, copia = valor) =>
          valor ? (
            <div className="dato-pago" key={clave}>
              <div>
                <div className="etiqueta">{etiqueta}</div>
                <div className="valor">{valor}</div>
              </div>
              <button type="button" className="boton-icono" aria-label={`Copiar ${etiqueta}`}
                title={copiado === clave ? 'Copiado' : 'Copiar'} onClick={() => void copiar(copia ?? valor, clave)}>
                {copiado === clave ? '✓' : <IconoCopiar />}
              </button>
            </div>
          ) : null
        const hayPagoMovil = Boolean(f && (f.pmBanco || f.pmTelefono || f.pmCi))
        const hayCuenta = Boolean(f && (f.cuentaBanco || f.cuentaNumero || f.cuentaTipo))
        return (
          <div className="fondo-modal" role="dialog" aria-modal="true" aria-labelledby="titulo-pagar">
            <div className="modal" style={{ maxWidth: 520 }}>
              <h2 id="titulo-pagar">Pagar a {nombreCompleto(pagando.empleado)}</h2>

              {p ? (
                <div className="nota-amarilla" style={{ marginBottom: 12 }}>
                  <strong>Monto a pagar: {formatoMonto(p.total, p.moneda)}</strong> · {etiquetaPeriodo(periodo)}
                  {p.bono > 0 && <> (incluye bono de {formatoMonto(p.bono, p.moneda)})</>}
                  <div style={{ marginTop: 4 }}>
                    <span className={`estado ${p.estado === 'pagado' ? 'activo' : 'pendiente'}`}>{p.estado === 'pagado' ? 'Pagado' : 'Pendiente'}</span>
                  </div>
                </div>
              ) : (
                <p className="nota-amarilla">Aún no hay un pago registrado para {etiquetaPeriodo(periodo)}.</p>
              )}

              {!datosPago && !error && <p className="suave">Cargando datos de pago…</p>}
              {datosPago && (
                <>
                  {p && dato('Monto', formatoMonto(p.total, p.moneda), 'monto', p.total.toFixed(2))}
                  {dato('Cédula (CI)', datosPago.empleado.ci, 'ci')}
                  {dato('Teléfono', datosPago.empleado.telefono, 'telefono')}
                  {hayPagoMovil && <h3 style={{ marginTop: 14 }}>Pago móvil</h3>}
                  {dato('Banco', f?.pmBanco, 'pmBanco')}
                  {dato('Teléfono del pago móvil', f?.pmTelefono, 'pmTelefono')}
                  {dato('CI del titular', f?.pmCi, 'pmCi')}
                  {hayCuenta && <h3 style={{ marginTop: 14 }}>Cuenta bancaria</h3>}
                  {dato('Banco', f?.cuentaBanco, 'cuentaBanco')}
                  {dato('Número de cuenta', f?.cuentaNumero, 'cuentaNumero')}
                  {dato('Tipo de cuenta', f?.cuentaTipo, 'cuentaTipo')}
                  {f?.otroMetodoPago && <h3 style={{ marginTop: 14 }}>Otro método de pago</h3>}
                  {dato('Método', f?.otroMetodoPago, 'otro')}
                  {!hayPagoMovil && !hayCuenta && !f?.otroMetodoPago && (
                    <p className="error">Esta persona aún no tiene datos de pago registrados.</p>
                  )}
                </>
              )}

              {error && <p className="error" role="alert">{error}</p>}
              <div className="acciones" style={{ marginTop: 16 }}>
                {p && p.estado === 'pendiente' && (
                  <button disabled={ocupado} onClick={() => void marcarPagado(p)}>Marcar como pagado</button>
                )}
                <button className="secundario" onClick={() => { const f2 = pagando; setPagando(null); abrir(f2) }}>
                  {p ? 'Editar pago' : 'Registrar pago'}
                </button>
                <button className="secundario" onClick={() => setPagando(null)}>Cerrar</button>
              </div>
            </div>
          </div>
        )
      })()}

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
