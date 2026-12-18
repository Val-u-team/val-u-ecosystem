-- Ecosystem Val-u: Blindaje de seguridad para producción (auditoría security-audit)
-- Cierra los 12 hallazgos raíz de base de datos, RLS, RPCs y Storage antes de migrar a producción.

-- 1. Columnas y restricciones de integridad adicionales ------------------------------------------

alter table empleados
  add column if not exists datos_bancarios_confirmados_en timestamptz;

-- Ruta estricta en documentos: carpeta propia (empleado_id), tipo coincidente e imagen segura.
do $$
begin
  if exists (
    select 1 from pg_constraint where conname = 'documentos_ruta_formato_valido'
  ) then
    alter table documentos drop constraint documentos_ruta_formato_valido;
  end if;
  alter table documentos
    add constraint documentos_ruta_formato_valido
    check (
      ruta ~ '^[0-9a-f-]{36}/(cedula|rif|foto_perfil)-[0-9]+\.(jpe?g|png|webp)$'
      and starts_with(ruta, empleado_id::text || '/' || tipo || '-')
    ) not valid;
end $$;

-- Correo único válido en postulaciones (previene inyección SMTP multi-destinatario).
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'postulaciones_correo_unico_valido'
  ) then
    alter table postulaciones
      add constraint postulaciones_correo_unico_valido
      check (
        correo ~ '^[^\s,;<>()"''@]+@[^\s,;<>()"''@]+\.[^\s,;<>()"''@]{2,}$'
        and correo !~ '[\r\n]'
      ) not valid;
  end if;
end $$;

-- 2. Helper central de empleado activo -----------------------------------------------------------

create or replace function es_empleado_activo() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from empleados where id = auth.uid() and activo
  )
$$;

-- 3. Cálculo servidor-side de días hábiles Val-u (acotado contra DoS y con search_path fijo) ----

create or replace function pascua_valu(p_anio integer) returns date
language plpgsql immutable set search_path = public as $$
declare
  a integer := p_anio % 19;
  b integer := p_anio / 100;
  c integer := p_anio % 100;
  d integer := b / 4;
  e integer := b % 4;
  f integer := (b + 8) / 25;
  g integer := (b - f + 1) / 3;
  h integer := (19 * a + b - d - g + 15) % 30;
  i integer := c / 4;
  k integer := c % 4;
  l integer := (32 + 2 * e + 2 * i - h - k) % 7;
  m integer := (a + 11 * h + 22 * l) / 451;
  mes integer := (h + l - 7 * m + 114) / 31;
  dia integer := ((h + l - 7 * m + 114) % 31) + 1;
begin
  return make_date(p_anio, mes, dia);
end $$;

create or replace function dias_habiles_valu(p_inicio date, p_fin date) returns integer
language sql immutable set search_path = public as $$
  select case
    when p_inicio is null or p_fin is null or p_fin < p_inicio then 0
    when (p_fin - p_inicio) > 120 then null
    else (
      select count(*)::integer
        from generate_series(p_inicio, p_fin, interval '1 day') as gs(dia)
       where extract(isodow from gs.dia) < 6
         and gs.dia::date not in (
           make_date(extract(year from gs.dia)::integer, 1, 1),
           make_date(extract(year from gs.dia)::integer, 12, 24),
           make_date(extract(year from gs.dia)::integer, 12, 25),
           make_date(extract(year from gs.dia)::integer, 12, 31),
           pascua_valu(extract(year from gs.dia)::integer) - 3,
           pascua_valu(extract(year from gs.dia)::integer) - 2
         )
    )
  end
$$;

-- 4. Vacaciones: validación completa en el servidor, rangos acotados y bloqueo anti-solapes -----

create or replace function preparar_vacaciones() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_emp empleados;
  v_indice integer := 0;
  v_periodo_inicio date;
  v_periodo_fin date;
  v_elegible_desde date;
  v_derecho integer;
  v_usados integer;
  v_anticipacion integer;
begin
  -- Bloqueo sobre el empleado para serializar inserciones concurrentes y verificar que sigue activo.
  select * into v_emp from empleados where id = new.empleado_id and activo for update;
  if not found then
    raise exception 'Tu acceso está desactivado';
  end if;

  new.empleado_nombre := v_emp.nombres || ' ' || v_emp.apellidos;
  new.estado := 'pendiente';
  new.motivo_rechazo := null;
  new.contra_fecha_inicio := null;
  new.contra_fecha_fin := null;
  new.contra_dias := null;
  new.resuelta_por := null;
  new.resuelta_en := null;
  new.creada_en := now();

  if new.fecha_inicio <= current_date then
    raise exception 'La fecha de inicio debe ser posterior a hoy';
  end if;
  if new.fecha_fin < new.fecha_inicio then
    raise exception 'La fecha final no puede ser anterior a la inicial';
  end if;
  if new.fecha_inicio > (current_date + interval '2 years')::date then
    raise exception 'No puedes solicitar vacaciones con más de 2 años de anticipación';
  end if;
  if (new.fecha_fin - new.fecha_inicio) > 60 then
    raise exception 'El rango de fechas elegido es demasiado amplio';
  end if;

  new.dias := dias_habiles_valu(new.fecha_inicio, new.fecha_fin);
  if new.dias is null or new.dias < 1 or new.dias > 20 then
    raise exception 'Las fechas elegidas deben incluir entre 1 y 20 días hábiles';
  end if;

  if new.fecha_inicio < v_emp.fecha_ingreso then
    raise exception 'La fecha de inicio es anterior a tu ingreso a Val-u';
  end if;

  while (v_emp.fecha_ingreso + make_interval(months => 12 * (v_indice + 1)))::date <= new.fecha_inicio loop
    v_indice := v_indice + 1;
  end loop;
  v_periodo_inicio := (v_emp.fecha_ingreso + make_interval(months => 12 * v_indice))::date;
  v_periodo_fin := ((v_emp.fecha_ingreso + make_interval(months => 12 * (v_indice + 1)))::date - 1);
  v_elegible_desde := case when v_indice = 0 then (v_emp.fecha_ingreso + interval '6 months')::date else v_periodo_inicio end;
  v_derecho := least(12 + 2 * v_indice, 20);

  if new.fecha_inicio < v_elegible_desde then
    raise exception 'Podrás tomar vacaciones a partir de los 6 meses de ingreso';
  end if;
  if new.fecha_fin > v_periodo_fin then
    raise exception 'Las vacaciones no pueden cruzar tu aniversario de ingreso; divide la solicitud en dos';
  end if;

  select coalesce(sum(dias), 0)::integer into v_usados
    from vacaciones_solicitudes
   where empleado_id = new.empleado_id
     and estado in ('aprobada', 'pendiente', 'contraoferta_pendiente')
     and fecha_inicio between v_periodo_inicio and v_periodo_fin;

  if new.dias > greatest(v_derecho - v_usados, 0) then
    raise exception 'No tienes suficientes días disponibles en este período';
  end if;

  if exists (
    select 1 from vacaciones_solicitudes v
     where v.empleado_id = new.empleado_id and v.estado in ('pendiente', 'contraoferta_pendiente', 'aprobada')
       and (
         (v.fecha_inicio <= new.fecha_fin and v.fecha_fin >= new.fecha_inicio)
         or (v.estado = 'contraoferta_pendiente' and v.contra_fecha_inicio <= new.fecha_fin and v.contra_fecha_fin >= new.fecha_inicio)
       )
  ) then
    raise exception 'Ya tienes una solicitud que se cruza con estas fechas';
  end if;

  v_anticipacion := dias_habiles_valu(current_date + 1, least(new.fecha_inicio - 1, current_date + 45));
  new.poca_anticipacion := (v_anticipacion < 10);

  insert into avisos_pendientes (tipo, empleado_id, referencia_id)
  values ('vacaciones_solicitada', new.empleado_id, new.id);
  return new;
end $$;

create or replace function cancelar_vacaciones(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not es_empleado_activo() then
    raise exception 'Tu acceso está desactivado';
  end if;
  update vacaciones_solicitudes set estado = 'cancelada', resuelta_en = now()
   where id = p_id and empleado_id = auth.uid() and estado = 'pendiente';
  if not found then raise exception 'Solo puedes cancelar solicitudes pendientes'; end if;
end $$;

create or replace function resolver_vacaciones(
  p_id uuid, p_aprobar boolean, p_motivo text,
  p_contra_inicio date default null, p_contra_fin date default null, p_contra_dias integer default null
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v vacaciones_solicitudes;
  v_emp empleados;
  v_contra_habiles integer;
  v_indice integer := 0;
  v_periodo_inicio date;
  v_periodo_fin date;
  v_elegible_desde date;
  v_derecho integer;
  v_usados integer;
begin
  if not es_empleado_activo() then
    raise exception 'Tu acceso está desactivado';
  end if;
  -- Verifica autorización antes de adquirir FOR UPDATE sobre la solicitud.
  select * into v
    from vacaciones_solicitudes
   where id = p_id
     and estado = 'pendiente'
     and empleado_id <> auth.uid()
     and (es_admin() or es_supervisor_de(empleado_id))
     for update;
  if not found then
    raise exception 'Solicitud no disponible o sin permisos';
  end if;

  if p_contra_inicio is not null or p_contra_fin is not null or p_contra_dias is not null then
    if p_contra_inicio is null or p_contra_fin is null
       or p_contra_inicio <= current_date or p_contra_fin < p_contra_inicio then
      raise exception 'Revisa las fechas de la contraoferta';
    end if;
    if p_contra_inicio > (current_date + interval '2 years')::date or (p_contra_fin - p_contra_inicio) > 60 then
      raise exception 'Las fechas de la contraoferta están fuera del rango permitido';
    end if;

    v_contra_habiles := dias_habiles_valu(p_contra_inicio, p_contra_fin);
    if v_contra_habiles is null or v_contra_habiles < 1 or v_contra_habiles > 20 then
      raise exception 'La contraoferta debe incluir entre 1 y 20 días hábiles';
    end if;

    select * into v_emp from empleados where id = v.empleado_id for update;
    if p_contra_inicio < v_emp.fecha_ingreso then
      raise exception 'Las fechas de la contraoferta son anteriores al ingreso del empleado';
    end if;
    while (v_emp.fecha_ingreso + make_interval(months => 12 * (v_indice + 1)))::date <= p_contra_inicio loop
      v_indice := v_indice + 1;
    end loop;
    v_periodo_inicio := (v_emp.fecha_ingreso + make_interval(months => 12 * v_indice))::date;
    v_periodo_fin := ((v_emp.fecha_ingreso + make_interval(months => 12 * (v_indice + 1)))::date - 1);
    v_elegible_desde := case when v_indice = 0 then (v_emp.fecha_ingreso + interval '6 months')::date else v_periodo_inicio end;
    v_derecho := least(12 + 2 * v_indice, 20);

    if p_contra_inicio < v_elegible_desde or p_contra_fin > v_periodo_fin then
      raise exception 'Las fechas de la contraoferta están fuera del período habilitado del empleado';
    end if;

    select coalesce(sum(dias), 0)::integer into v_usados
      from vacaciones_solicitudes
     where empleado_id = v.empleado_id
       and id <> p_id
       and estado in ('aprobada', 'pendiente', 'contraoferta_pendiente')
       and fecha_inicio between v_periodo_inicio and v_periodo_fin;

    if v_contra_habiles > greatest(v_derecho - v_usados, 0) then
      raise exception 'La contraoferta supera los días disponibles del empleado en ese período';
    end if;

    if exists (
      select 1 from vacaciones_solicitudes x where x.empleado_id = v.empleado_id and x.id <> p_id
        and x.estado in ('pendiente', 'contraoferta_pendiente', 'aprobada')
        and (
          (x.fecha_inicio <= p_contra_fin and x.fecha_fin >= p_contra_inicio)
          or (x.estado = 'contraoferta_pendiente' and x.contra_fecha_inicio <= p_contra_fin and x.contra_fecha_fin >= p_contra_inicio)
        )
    ) then raise exception 'La contraoferta se cruza con otra solicitud vigente'; end if;

    update vacaciones_solicitudes
       set estado = 'contraoferta_pendiente', contra_fecha_inicio = p_contra_inicio,
           contra_fecha_fin = p_contra_fin, contra_dias = v_contra_habiles,
           resuelta_por = auth.uid(), resuelta_en = now()
     where id = p_id;
    insert into avisos_pendientes (tipo, empleado_id, referencia_id)
    values ('vacaciones_resuelta', v.empleado_id, p_id);
    insert into auditoria (usuario_id, accion, tabla, registro_id)
    values (auth.uid(), 'vacaciones_contraoferta', 'vacaciones_solicitudes', p_id);
    return;
  end if;

  if not p_aprobar and coalesce(trim(p_motivo), '') = '' then
    raise exception 'Indica el motivo del rechazo';
  end if;

  update vacaciones_solicitudes
     set estado = case when p_aprobar then 'aprobada' else 'rechazada' end,
         motivo_rechazo = case when p_aprobar then null else p_motivo end,
         resuelta_por = auth.uid(), resuelta_en = now()
   where id = p_id;

  insert into avisos_pendientes (tipo, empleado_id, referencia_id)
  values ('vacaciones_resuelta', v.empleado_id, p_id);
  insert into auditoria (usuario_id, accion, tabla, registro_id)
  values (auth.uid(), case when p_aprobar then 'vacaciones_aprobadas' else 'vacaciones_rechazadas' end,
          'vacaciones_solicitudes', p_id);
end $$;

-- 5. Preferencias y datos bancarios iniciales (inmutabilidad de completada) ----------------------

create or replace function avisar_edicion_preferencias() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.completada then
    -- Una vez completada la encuesta inicial, nunca puede volver a false.
    new.completada := true;
    insert into avisos_pendientes (tipo, empleado_id)
    values ('preferencias_editadas', new.empleado_id);
    insert into auditoria (usuario_id, accion, tabla, registro_id)
    values (auth.uid(), 'preferencias_editadas', 'preferencias', new.empleado_id);
  end if;
  new.actualizado_en = now();
  return new;
end $$;

create or replace function confirmar_datos_bancarios_iniciales(
  p_cuenta_banco text,
  p_cuenta_numero text,
  p_cuenta_tipo text,
  p_otro_metodo_pago text
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_emp empleados;
  v_banco text := nullif(trim(coalesce(p_cuenta_banco, '')), '');
  v_numero text := nullif(regexp_replace(coalesce(p_cuenta_numero, ''), '\D', '', 'g'), '');
  v_tipo text := nullif(trim(coalesce(p_cuenta_tipo, '')), '');
  v_otro text := nullif(trim(coalesce(p_otro_metodo_pago, '')), '');
  v_previo datos_financieros;
  v_cambio boolean := false;
begin
  select * into v_emp from empleados where id = auth.uid() and activo for update;
  if not found then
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

  if v_emp.datos_bancarios_confirmados_en is not null then
    if v_cambio then
      raise exception 'Tus datos bancarios iniciales ya fueron confirmados; usa una solicitud de cambio para editarlos';
    end if;
    return;
  end if;

  insert into datos_financieros (empleado_id, cuenta_banco, cuenta_numero, cuenta_tipo, otro_metodo_pago, actualizado_en)
  values (auth.uid(), v_banco, v_numero, v_tipo, v_otro, now())
  on conflict (empleado_id) do update set
    cuenta_banco = excluded.cuenta_banco,
    cuenta_numero = excluded.cuenta_numero,
    cuenta_tipo = excluded.cuenta_tipo,
    otro_metodo_pago = excluded.otro_metodo_pago,
    actualizado_en = now();

  update empleados
     set datos_bancarios_confirmados_en = now()
   where id = auth.uid();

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

-- 6. Solicitudes de cambio, auditoría y sincronización real de cambio de contraseña --------------

create or replace function preparar_solicitud_cambio() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  destino jsonb;
  v_actual text;
  mapa constant jsonb := '{
    "nombres": ["empleados","nombres"], "apellidos": ["empleados","apellidos"],
    "ci": ["empleados","ci"], "rif": ["empleados","rif"], "fechaNacimiento": ["empleados","fecha_nacimiento"],
    "correoPersonal": ["empleados","correo_personal"], "telefono": ["empleados","telefono"],
    "pais": ["empleados","pais"], "ciudad": ["empleados","ciudad"],
    "pmBanco": ["datos_financieros","pm_banco"], "pmTelefono": ["datos_financieros","pm_telefono"],
    "pmCi": ["datos_financieros","pm_ci"], "cuentaBanco": ["datos_financieros","cuenta_banco"],
    "cuentaNumero": ["datos_financieros","cuenta_numero"], "cuentaTipo": ["datos_financieros","cuenta_tipo"],
    "otroMetodoPago": ["datos_financieros","otro_metodo_pago"]
  }';
begin
  if not es_empleado_activo() then
    raise exception 'Tu acceso está desactivado';
  end if;
  destino := mapa -> new.campo;
  if destino is null then
    raise exception 'Campo no permitido';
  end if;
  new.valor_nuevo := trim(coalesce(new.valor_nuevo, ''));
  if new.valor_nuevo = '' or length(new.valor_nuevo) > 500 then
    raise exception 'Indica un valor nuevo válido';
  end if;

  execute format('select %I::text from %I where %I = $1',
    destino ->> 1, destino ->> 0,
    case when destino ->> 0 = 'empleados' then 'id' else 'empleado_id' end)
    into v_actual using new.empleado_id;

  new.valor_anterior := v_actual;
  new.estado := 'pendiente'::estado_solicitud;
  new.motivo_rechazo := null;
  new.resuelta_por := null;
  new.resuelta_en := null;
  new.creada_en := now();
  return new;
end $$;

drop trigger if exists trg_preparar_solicitud_cambio on solicitudes_cambio;
create trigger trg_preparar_solicitud_cambio
  before insert on solicitudes_cambio
  for each row execute function preparar_solicitud_cambio();

create or replace function preparar_auditoria() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.creada_en := now();
  return new;
end $$;

drop trigger if exists trg_preparar_auditoria on auditoria;
create trigger trg_preparar_auditoria
  before insert on auditoria
  for each row execute function preparar_auditoria();

-- Limpia debe_cambiar_clave únicamente cuando auth.users.encrypted_password cambia de verdad.
-- Impide que un usuario evada el cambio obligatorio de clave temporal invocando un RPC directo.
create or replace function public.sincronizar_cambio_clave_auth() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.encrypted_password is distinct from old.encrypted_password then
    update public.empleados
       set debe_cambiar_clave = false
     where id = new.id and activo and debe_cambiar_clave;
    if found then
      insert into public.auditoria (usuario_id, accion, tabla, registro_id)
      values (new.id, 'clave_cambiada', 'empleados', new.id);
    end if;
  end if;
  return new;
end $$;

drop trigger if exists trg_sincronizar_cambio_clave_auth on auth.users;
create trigger trg_sincronizar_cambio_clave_auth
  after update of encrypted_password on auth.users
  for each row execute function public.sincronizar_cambio_clave_auth();

-- 7. Reclutamiento: visibilidad estricta por fase, RPCs sin fuga de campos y JSONB validado ------

create or replace function es_entrevistador_de_postulacion(p_postulacion_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select es_empleado_activo()
     and exists (
       select 1 from postulaciones
        where id = p_postulacion_id
          and (
            (entrevistador_tecnico_id = auth.uid() and estado in ('entrevista_tecnica', 'entrevista_ceo', 'oferta'))
            or (entrevistador_ceo_id = auth.uid() and estado in ('entrevista_ceo', 'oferta'))
          )
     )
$$;

create or replace function es_entrevistador_de_formulario(p_formulario_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select es_empleado_activo()
     and exists (
       select 1 from postulaciones p
        where p.formulario_id = p_formulario_id
          and (
            (p.entrevistador_tecnico_id = auth.uid() and p.estado in ('entrevista_tecnica', 'entrevista_ceo', 'oferta'))
            or (p.entrevistador_ceo_id = auth.uid() and p.estado in ('entrevista_ceo', 'oferta'))
          )
     )
$$;

-- RPC pública para cargar un formulario publicado sin exponer enlace_agenda ni creado_por.
create or replace function formulario_publico_por_slug(p_slug text)
returns table (
  id uuid,
  slug text,
  titulo text,
  cargo text,
  tipo text,
  modalidad text,
  estado text,
  preguntas jsonb,
  creado_en timestamptz
)
language sql stable security definer set search_path = public as $$
  select f.id, f.slug, f.titulo, f.cargo, f.tipo, f.modalidad, f.estado, f.preguntas, f.creado_en
    from formularios_reclutamiento f
   where f.slug = p_slug and f.estado = 'publicado'
   limit 1
$$;

-- RPC para entrevistadores asignados: entrega únicamente preguntas y preguntas técnicas (nunca salario_referencia ni enlace_agenda).
create or replace function formularios_para_entrevistador(p_ids uuid[])
returns table (
  id uuid,
  titulo text,
  cargo text,
  tipo text,
  modalidad text,
  preguntas jsonb,
  preguntas_tecnicas jsonb
)
language sql stable security definer set search_path = public as $$
  select f.id, f.titulo, f.cargo, f.tipo, f.modalidad, f.preguntas, coalesce(c.preguntas_tecnicas, '[]'::jsonb)
    from formularios_reclutamiento f
    left join formularios_reclutamiento_config c on c.formulario_id = f.id
   where f.id = any(p_ids)
     and (es_admin() or es_entrevistador_de_formulario(f.id))
$$;

create or replace function preparar_postulacion() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  cfg formularios_reclutamiento_config;
begin
  select * into cfg from formularios_reclutamiento_config where formulario_id = new.formulario_id;
  new.nombre := trim(coalesce(new.nombre, ''));
  new.correo := trim(coalesce(new.correo, ''));
  if new.correo !~ '^[^\s,;<>()"''@]+@[^\s,;<>()"''@]+\.[^\s,;<>()"''@]{2,}$' or new.correo ~ '[\r\n]' then
    raise exception 'Indica un correo electrónico válido';
  end if;

  if new.respuestas is null or jsonb_typeof(new.respuestas) <> 'object'
     or exists (select 1 from jsonb_each(new.respuestas) where jsonb_typeof(value) <> 'string') then
    raise exception 'Formato de respuestas no válido';
  end if;

  if new.archivos is null or jsonb_typeof(new.archivos) <> 'object'
     or exists (
       select 1 from jsonb_each(new.archivos)
        where jsonb_typeof(value) <> 'object'
           or jsonb_typeof(value -> 'ruta') <> 'string'
           or jsonb_typeof(value -> 'nombre') <> 'string'
           or (value ->> 'ruta') not like (new.id::text || '/%')
           or (value ->> 'ruta') like '%..%'
     ) then
    raise exception 'Formato de archivos adjuntos no válido';
  end if;

  new.estado := 'nueva';
  new.notas := null;
  new.invitada_en := null;
  new.entrevistador_tecnico_id := cfg.supervisor_id;
  new.entrevistador_ceo_id := cfg.ceo_id;
  new.puntaje_promedio := null;
  new.oferta_enviada_en := null;
  new.motivo_descarte := null;
  new.onboarding_checklist := '{}'::jsonb;
  new.creada_en := now();
  if coalesce(trim(new.version_privacidad), '') = '' then
    raise exception 'Debes aceptar la política de privacidad';
  end if;
  new.acepto_privacidad_en := now();
  insert into avisos_pendientes (tipo, referencia_id) values ('postulacion_nueva', new.id);
  return new;
end $$;

create or replace function guardar_evaluacion_postulacion(
  p_postulacion_id uuid,
  p_fase text,
  p_respuestas jsonb,
  p_puntajes jsonb,
  p_avanza boolean default null,
  p_comentarios text default null,
  p_avanzar_estado boolean default true
) returns void
language plpgsql security definer set search_path = public as $$
declare
  p postulaciones;
  ev_nombre text;
  v_promedio numeric(3,2);
  v_global numeric(3,2);
  v_nuevo_estado text;
  v_claves_validas text[];
begin
  if p_fase not in ('th', 'tecnica', 'ceo') then
    raise exception 'Fase de entrevista no válida';
  end if;
  select nombres || ' ' || apellidos into ev_nombre from empleados where id = auth.uid() and activo;
  if not found then raise exception 'Tu acceso está desactivado'; end if;

  select * into p from postulaciones where id = p_postulacion_id for update;
  if not found then raise exception 'Postulación no encontrada'; end if;

  if p_fase = 'th' and not es_admin() then
    raise exception 'Solo administradores pueden registrar la entrevista de Talento Humano';
  end if;
  if p_fase = 'tecnica' and not (es_admin() or p.entrevistador_tecnico_id = auth.uid()) then
    raise exception 'No estás asignado a la entrevista técnica de esta persona';
  end if;
  if p_fase = 'ceo' and not (es_admin() or p.entrevistador_ceo_id = auth.uid()) then
    raise exception 'No estás asignado a la entrevista final de esta persona';
  end if;
  if not es_admin() then
    if p.estado in ('descartada', 'contratada') then
      raise exception 'Esta postulación ya está cerrada';
    end if;
    if p_fase = 'tecnica' and p.estado <> 'entrevista_tecnica' then
      raise exception 'Esta postulación ya no se encuentra en fase técnica';
    end if;
    if p_fase = 'ceo' and p.estado <> 'entrevista_ceo' then
      raise exception 'Esta postulación ya no se encuentra en fase final';
    end if;
  end if;

  if p_respuestas is not null and (
    jsonb_typeof(p_respuestas) <> 'object'
    or exists (select 1 from jsonb_each(p_respuestas) where jsonb_typeof(value) <> 'string')
  ) then
    raise exception 'Formato de respuestas de entrevista no válido';
  end if;

  v_claves_validas := case p_fase
    when 'th' then array['basicas', 'cv', 'soft_skills', 'operativas']
    when 'tecnica' then array['dominio_tecnico', 'resolucion_practica', 'comunicacion_equipo']
    else array['motivacion_valores', 'resiliencia_aprendizaje', 'cultura_remoto']
  end;

  if p_puntajes is null or jsonb_typeof(p_puntajes) <> 'object' then
    raise exception 'Indica al menos una calificación de 1 a 5 estrellas';
  end if;
  if exists (
    select 1 from jsonb_each_text(p_puntajes)
     where value !~ '^[1-5]$'
        or not (key = any(v_claves_validas))
  ) then
    raise exception 'Cada calificación debe corresponder a un bloque válido con 1 a 5 estrellas';
  end if;
  select round(avg(value::numeric), 2) into v_promedio from jsonb_each_text(p_puntajes);
  if v_promedio is null then
    raise exception 'Indica al menos una calificación de 1 a 5 estrellas';
  end if;

  insert into postulacion_evaluaciones (
    postulacion_id, fase, evaluador_id, evaluador_nombre, respuestas, puntajes, promedio, avanza, comentarios, actualizada_en
  ) values (
    p_postulacion_id, p_fase, auth.uid(), ev_nombre,
    coalesce(p_respuestas, '{}'::jsonb), p_puntajes, v_promedio, p_avanza, nullif(trim(coalesce(p_comentarios, '')), ''), now()
  )
  on conflict (postulacion_id, fase) do update set
    evaluador_id = excluded.evaluador_id,
    evaluador_nombre = excluded.evaluador_nombre,
    respuestas = excluded.respuestas,
    puntajes = excluded.puntajes,
    promedio = excluded.promedio,
    avanza = excluded.avanza,
    comentarios = excluded.comentarios,
    actualizada_en = now();

  select round(avg(promedio), 2) into v_global
    from postulacion_evaluaciones
   where postulacion_id = p_postulacion_id;

  v_nuevo_estado := p.estado;
  if p_avanzar_estado and p.estado not in ('contratada', 'descartada') then
    if p_avanza is false then
      v_nuevo_estado := 'descartada';
    elsif p_fase = 'th' then
      v_nuevo_estado := case when p_avanza is true then 'entrevista_tecnica' else 'entrevista_th' end;
    elsif p_fase = 'tecnica' then
      v_nuevo_estado := case when p_avanza is true then 'entrevista_ceo' else 'entrevista_tecnica' end;
    elsif p_fase = 'ceo' then
      v_nuevo_estado := case when p_avanza is true then 'oferta' else 'entrevista_ceo' end;
    end if;
  end if;

  update postulaciones
     set puntaje_promedio = v_global,
         estado = v_nuevo_estado
   where id = p_postulacion_id;

  if v_nuevo_estado = 'entrevista_tecnica' and p.estado <> 'entrevista_tecnica' and p.entrevistador_tecnico_id is not null then
    insert into avisos_pendientes (tipo, empleado_id, referencia_id)
    values ('entrevista_asignada_tecnica', p.entrevistador_tecnico_id, p_postulacion_id);
  elsif v_nuevo_estado = 'entrevista_ceo' and p.estado <> 'entrevista_ceo' and p.entrevistador_ceo_id is not null then
    insert into avisos_pendientes (tipo, empleado_id, referencia_id)
    values ('entrevista_asignada_ceo', p.entrevistador_ceo_id, p_postulacion_id);
  end if;

  insert into auditoria (usuario_id, accion, tabla, registro_id, detalle)
  values (auth.uid(), 'postulacion_evaluada_' || p_fase, 'postulaciones', p_postulacion_id,
          jsonb_build_object('fase', p_fase, 'promedio', v_promedio, 'global', v_global, 'avanza', p_avanza));
end $$;

-- 8. Políticas RLS endurecidas (activo obligatorio + sin fuga de columnas sensibles) -------------

drop policy if exists emp_ver on empleados;
create policy emp_ver on empleados for select to authenticated
  using ((id = auth.uid() and es_empleado_activo()) or es_admin());

drop policy if exists fin_ver on datos_financieros;
create policy fin_ver on datos_financieros for select to authenticated
  using ((empleado_id = auth.uid() and es_empleado_activo()) or es_admin());

drop policy if exists fin_crear on datos_financieros;
create policy fin_crear on datos_financieros for insert to authenticated
  with check (empleado_id = auth.uid() and es_empleado_activo());

drop policy if exists pref_ver on preferencias;
create policy pref_ver on preferencias for select to authenticated
  using ((empleado_id = auth.uid() and es_empleado_activo()) or es_admin());

drop policy if exists pref_crear on preferencias;
create policy pref_crear on preferencias for insert to authenticated
  with check (empleado_id = auth.uid() and es_empleado_activo());

drop policy if exists pref_editar on preferencias;
create policy pref_editar on preferencias for update to authenticated
  using (empleado_id = auth.uid() and es_empleado_activo())
  with check (empleado_id = auth.uid() and es_empleado_activo());

drop policy if exists doc_ver on documentos;
create policy doc_ver on documentos for select to authenticated
  using ((empleado_id = auth.uid() and es_empleado_activo()) or es_admin());

drop policy if exists doc_crear on documentos;
create policy doc_crear on documentos for insert to authenticated
  with check (
    empleado_id = auth.uid()
    and es_empleado_activo()
    and starts_with(ruta, auth.uid()::text || '/' || tipo || '-')
  );

drop policy if exists sol_ver on solicitudes_cambio;
create policy sol_ver on solicitudes_cambio for select to authenticated
  using ((empleado_id = auth.uid() and es_empleado_activo()) or es_admin());

drop policy if exists sol_crear on solicitudes_cambio;
create policy sol_crear on solicitudes_cambio for insert to authenticated
  with check (empleado_id = auth.uid() and es_empleado_activo() and estado = 'pendiente');

drop policy if exists vac_ver on vacaciones_solicitudes;
create policy vac_ver on vacaciones_solicitudes for select to authenticated
  using ((empleado_id = auth.uid() and es_empleado_activo()) or es_admin() or es_supervisor_de(empleado_id));

drop policy if exists vac_crear on vacaciones_solicitudes;
create policy vac_crear on vacaciones_solicitudes for insert to authenticated
  with check (empleado_id = auth.uid() and es_empleado_activo());

drop policy if exists pagos_propios on pagos;
create policy pagos_propios on pagos for select to authenticated
  using (empleado_id = auth.uid() and es_empleado_activo() and estado = 'pagado');

drop policy if exists pt_ver on plantillas_rubrica_tecnica;
create policy pt_ver on plantillas_rubrica_tecnica for select to authenticated
  using (es_empleado_activo());

-- Reclutamiento: los formularios y su configuración interna nunca se exponen directamente a no-admins;
-- el público usa formulario_publico_por_slug() y entrevistadores usan formularios_para_entrevistador().
drop policy if exists form_ver_autenticado on formularios_reclutamiento;
drop policy if exists form_cfg_entrevistador on formularios_reclutamiento_config;

drop policy if exists eval_ver on postulacion_evaluaciones;
create policy eval_ver on postulacion_evaluaciones for select to authenticated
  using (
    es_admin()
    or exists (
      select 1 from postulaciones p
       where p.id = postulacion_id
         and es_empleado_activo()
         and (
           (p.entrevistador_ceo_id = auth.uid() and p.estado in ('entrevista_ceo', 'oferta'))
           or (p.entrevistador_tecnico_id = auth.uid() and p.estado in ('entrevista_tecnica', 'entrevista_ceo', 'oferta') and fase in ('th', 'tecnica'))
         )
    )
  );

drop policy if exists aud_admin_ins on auditoria;
create policy aud_admin_ins on auditoria for insert to authenticated
  with check (es_admin() and usuario_id = auth.uid());

-- 9. Privilegios de columnas y funciones ---------------------------------------------------------

revoke select on formularios_reclutamiento from anon;
grant select (id, slug, titulo, cargo, tipo, modalidad, estado, preguntas, creado_en)
  on formularios_reclutamiento to anon;

-- marcar_clave_cambiada() se revoca también a authenticated: ahora solo el trigger de auth.users
-- limpia debe_cambiar_clave cuando encrypted_password realmente cambia.
do $$
begin
  if exists (select 1 from pg_proc where proname = 'marcar_clave_cambiada' and pronamespace = 'public'::regnamespace) then
    revoke execute on function marcar_clave_cambiada() from public, anon, authenticated;
  end if;
end $$;

revoke execute on function
  es_empleado_activo(),
  pascua_valu(integer),
  dias_habiles_valu(date, date),
  cancelar_vacaciones(uuid),
  resolver_vacaciones(uuid, boolean, text, date, date, integer),
  es_entrevistador_de_postulacion(uuid),
  es_entrevistador_de_formulario(uuid),
  formularios_para_entrevistador(uuid[]),
  invitar_a_entrevista(uuid),
  guardar_evaluacion_postulacion(uuid, text, jsonb, jsonb, boolean, text, boolean),
  registrar_correo_reclutamiento(uuid, text, text)
from public, anon;

grant execute on function
  es_empleado_activo(),
  pascua_valu(integer),
  dias_habiles_valu(date, date),
  cancelar_vacaciones(uuid),
  resolver_vacaciones(uuid, boolean, text, date, date, integer),
  es_entrevistador_de_postulacion(uuid),
  es_entrevistador_de_formulario(uuid),
  formularios_para_entrevistador(uuid[]),
  invitar_a_entrevista(uuid),
  guardar_evaluacion_postulacion(uuid, text, jsonb, jsonb, boolean, text, boolean),
  registrar_correo_reclutamiento(uuid, text, text)
to authenticated;

revoke execute on function formulario_publico_por_slug(text) from public;
grant execute on function formulario_publico_por_slug(text) to anon, authenticated;

grant execute on all functions in schema public to service_role;

-- 10. Storage: exigir empleado activo y limitar bucket "documentos" a imágenes <= 5 MB -----------

update storage.buckets
   set public = false,
       file_size_limit = 5242880,
       allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
 where id = 'documentos';

drop policy if exists doc_obj_ver on storage.objects;
create policy doc_obj_ver on storage.objects for select to authenticated
  using (
    bucket_id = 'documentos'
    and (
      es_admin()
      or ((storage.foldername(name))[1] = auth.uid()::text and es_empleado_activo())
    )
  );

drop policy if exists doc_obj_subir on storage.objects;
create policy doc_obj_subir on storage.objects for insert to authenticated
  with check (
    bucket_id = 'documentos'
    and (storage.foldername(name))[1] = auth.uid()::text
    and es_empleado_activo()
  );

drop policy if exists pagos_obj_propios on storage.objects;
create policy pagos_obj_propios on storage.objects for select to authenticated
  using (
    bucket_id = 'pagos'
    and es_empleado_activo()
    and (storage.foldername(name))[1] = auth.uid()::text
    and exists (
      select 1 from pagos p
       where p.empleado_id = auth.uid()
         and p.estado = 'pagado'
         and name in (p.factura_ruta, p.retencion_ruta)
    )
  );
