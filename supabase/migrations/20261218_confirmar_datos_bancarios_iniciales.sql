-- Permite confirmar o corregir datos bancarios únicamente durante la encuesta inicial
-- (antes de que preferencias.completada pase a true). Después solo se cambian por solicitud.
create or replace function confirmar_datos_bancarios_iniciales(
  p_cuenta_banco text,
  p_cuenta_numero text,
  p_cuenta_tipo text,
  p_otro_metodo_pago text
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_banco text := nullif(trim(coalesce(p_cuenta_banco, '')), '');
  v_numero text := nullif(regexp_replace(coalesce(p_cuenta_numero, ''), '\D', '', 'g'), '');
  v_tipo text := nullif(trim(coalesce(p_cuenta_tipo, '')), '');
  v_otro text := nullif(trim(coalesce(p_otro_metodo_pago, '')), '');
  v_previo datos_financieros;
  v_cambio boolean := false;
begin
  if not exists (select 1 from empleados where id = auth.uid() and activo) then
    raise exception 'Tu acceso está desactivado';
  end if;
  if exists (select 1 from preferencias where empleado_id = auth.uid() and completada) then
    raise exception 'Tu encuesta inicial ya fue completada; usa una solicitud de cambio para editar tus datos bancarios';
  end if;

  if v_banco is not null or v_numero is not null then
    if v_banco is null or v_numero is null or length(v_numero) < 20 then
      raise exception 'Indica el banco y un número de cuenta de al menos 20 dígitos';
    end if;
  elsif v_otro is null then
    raise exception 'Indica tu cuenta bancaria principal (banco y mínimo 20 dígitos) o un método de pago alternativo';
  end if;

  select * into v_previo from datos_financieros where empleado_id = auth.uid();

  v_cambio :=
    coalesce(v_previo.cuenta_banco, '') <> coalesce(v_banco, '') or
    coalesce(v_previo.cuenta_numero, '') <> coalesce(v_numero, '') or
    coalesce(v_previo.cuenta_tipo, '') <> coalesce(v_tipo, '') or
    coalesce(v_previo.otro_metodo_pago, '') <> coalesce(v_otro, '');

  insert into datos_financieros (empleado_id, cuenta_banco, cuenta_numero, cuenta_tipo, otro_metodo_pago, actualizado_en)
  values (auth.uid(), v_banco, v_numero, v_tipo, v_otro, now())
  on conflict (empleado_id) do update set
    cuenta_banco = excluded.cuenta_banco,
    cuenta_numero = excluded.cuenta_numero,
    cuenta_tipo = excluded.cuenta_tipo,
    otro_metodo_pago = excluded.otro_metodo_pago,
    actualizado_en = now();

  if v_cambio then
    insert into avisos_pendientes (tipo, empleado_id)
    values ('datos_bancarios_actualizados_inicial', auth.uid());
    insert into auditoria (usuario_id, accion, tabla, registro_id)
    values (auth.uid(), 'datos_bancarios_actualizados_inicial', 'datos_financieros', auth.uid());
  else
    insert into auditoria (usuario_id, accion, tabla, registro_id)
    values (auth.uid(), 'datos_bancarios_confirmados_inicial', 'datos_financieros', auth.uid());
  end if;
end $$;

revoke execute on function confirmar_datos_bancarios_iniciales(text, text, text, text) from public, anon;
grant execute on function confirmar_datos_bancarios_iniciales(text, text, text, text) to authenticated;
