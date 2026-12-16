-- Aplicar una sola vez en proyectos Supabase ya instalados.
begin;

-- Los datos de pago nuevos validan una cuenta bancaria de al menos 20 dígitos.
alter table datos_financieros
  add constraint datos_financieros_cuenta_numero_check
  check (cuenta_numero is null or cuenta_numero ~ '^[0-9]{20,}$') not valid;

-- Se conserva el historial y se añade el estado de respuesta a contraoferta.
alter table vacaciones_solicitudes
  drop constraint if exists vacaciones_solicitudes_estado_check;
alter table vacaciones_solicitudes
  add constraint vacaciones_solicitudes_estado_check
  check (estado in ('pendiente', 'contraoferta_pendiente', 'aprobada', 'rechazada', 'cancelada'));
alter table vacaciones_solicitudes
  add column if not exists contra_fecha_inicio date,
  add column if not exists contra_fecha_fin date,
  add column if not exists contra_dias integer check (contra_dias is null or contra_dias between 1 and 20);

-- Actualiza el texto de las preguntas estándar de formularios ya guardados.
update formularios_reclutamiento f
   set preguntas = (
     select jsonb_agg(
       case
         when p ->> 'id' = 'cv' then jsonb_set(
           jsonb_set(p, '{etiqueta}', '"CV"'::jsonb),
           '{ayuda}', '"PDF, Word, PowerPoint, OpenDocument o imagen, hasta 5 MB."'::jsonb
         )
         when p ->> 'id' = 'expectativa' then jsonb_set(
           p, '{etiqueta}', '"Expectativa salarial en USD (mensual o por hora de trabajo)"'::jsonb
         )
         else p
       end order by posicion
     )
       from jsonb_array_elements(f.preguntas) with ordinality as q(p, posicion)
   )
 where exists (
   select 1 from jsonb_array_elements(f.preguntas) as q(p)
    where p ->> 'id' in ('cv', 'expectativa')
 );

create or replace function preparar_vacaciones() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select nombres || ' ' || apellidos into new.empleado_nombre from empleados where id = new.empleado_id;
  new.estado := 'pendiente';
  new.motivo_rechazo := null;
  new.contra_fecha_inicio := null;
  new.contra_fecha_fin := null;
  new.contra_dias := null;
  new.resuelta_por := null;
  new.resuelta_en := null;
  if new.fecha_inicio <= current_date then raise exception 'La fecha de inicio debe ser posterior a hoy'; end if;
  if exists (
    select 1 from vacaciones_solicitudes v
     where v.empleado_id = new.empleado_id and v.estado in ('pendiente', 'contraoferta_pendiente', 'aprobada')
       and (
         (v.fecha_inicio <= new.fecha_fin and v.fecha_fin >= new.fecha_inicio)
         or (v.estado = 'contraoferta_pendiente' and v.contra_fecha_inicio <= new.fecha_fin and v.contra_fecha_fin >= new.fecha_inicio)
       )
  ) then raise exception 'Ya tienes una solicitud que se cruza con estas fechas'; end if;
  insert into avisos_pendientes (tipo, empleado_id, referencia_id)
  values ('vacaciones_solicitada', new.empleado_id, new.id);
  return new;
end $$;

drop function if exists resolver_vacaciones(uuid, boolean, text);
create function resolver_vacaciones(
  p_id uuid, p_aprobar boolean, p_motivo text,
  p_contra_inicio date default null, p_contra_fin date default null, p_contra_dias integer default null
) returns void
language plpgsql security definer set search_path = public as $$
declare v vacaciones_solicitudes;
begin
  select * into v from vacaciones_solicitudes where id = p_id and estado = 'pendiente' for update;
  if not found then raise exception 'Solicitud no disponible'; end if;
  if v.empleado_id = auth.uid() then raise exception 'No puedes resolver tu propia solicitud'; end if;
  if not (es_admin() or es_supervisor_de(v.empleado_id)) then raise exception 'No eres supervisor de esta persona'; end if;

  if p_contra_inicio is not null or p_contra_fin is not null or p_contra_dias is not null then
    if p_contra_inicio is null or p_contra_fin is null or p_contra_dias is null
       or p_contra_inicio <= current_date or p_contra_fin < p_contra_inicio or p_contra_dias not between 1 and 20 then
      raise exception 'Revisa las fechas y los días de la contraoferta';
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
           contra_fecha_fin = p_contra_fin, contra_dias = p_contra_dias,
           resuelta_por = auth.uid(), resuelta_en = now()
     where id = p_id;
    insert into avisos_pendientes (tipo, empleado_id, referencia_id) values ('vacaciones_resuelta', v.empleado_id, p_id);
    insert into auditoria (usuario_id, accion, tabla, registro_id)
    values (auth.uid(), 'vacaciones_contraoferta', 'vacaciones_solicitudes', p_id);
    return;
  end if;

  if not p_aprobar and coalesce(trim(p_motivo), '') = '' then raise exception 'Indica el motivo del rechazo'; end if;
  update vacaciones_solicitudes
     set estado = case when p_aprobar then 'aprobada' else 'rechazada' end,
         motivo_rechazo = case when p_aprobar then null else p_motivo end,
         resuelta_por = auth.uid(), resuelta_en = now()
   where id = p_id;
  insert into avisos_pendientes (tipo, empleado_id, referencia_id) values ('vacaciones_resuelta', v.empleado_id, p_id);
  insert into auditoria (usuario_id, accion, tabla, registro_id)
  values (auth.uid(), case when p_aprobar then 'vacaciones_aprobadas' else 'vacaciones_rechazadas' end,
          'vacaciones_solicitudes', p_id);
end $$;

create or replace function responder_contraoferta_vacaciones(p_id uuid, p_aceptar boolean) returns void
language plpgsql security definer set search_path = public as $$
declare v vacaciones_solicitudes;
begin
  if not exists (select 1 from empleados where id = auth.uid() and activo) then
    raise exception 'Tu acceso está desactivado';
  end if;
  select * into v from vacaciones_solicitudes
   where id = p_id and empleado_id = auth.uid() and estado = 'contraoferta_pendiente' for update;
  if not found then raise exception 'Contraoferta no disponible'; end if;
  if p_aceptar and v.contra_fecha_inicio <= current_date then raise exception 'Las fechas de la contraoferta ya pasaron'; end if;
  if p_aceptar and exists (
    select 1 from vacaciones_solicitudes x
     where x.empleado_id = v.empleado_id and x.id <> p_id
       and x.estado in ('pendiente', 'contraoferta_pendiente', 'aprobada')
       and (
         (x.fecha_inicio <= v.contra_fecha_fin and x.fecha_fin >= v.contra_fecha_inicio)
         or (x.estado = 'contraoferta_pendiente' and x.contra_fecha_inicio <= v.contra_fecha_fin and x.contra_fecha_fin >= v.contra_fecha_inicio)
       )
  ) then raise exception 'Las fechas de la contraoferta se cruzan con otra solicitud vigente'; end if;
  update vacaciones_solicitudes
     set estado = case when p_aceptar then 'aprobada' else 'rechazada' end,
         fecha_inicio = case when p_aceptar then v.contra_fecha_inicio else fecha_inicio end,
         fecha_fin = case when p_aceptar then v.contra_fecha_fin else fecha_fin end,
         dias = case when p_aceptar then v.contra_dias else dias end,
         motivo_rechazo = case when p_aceptar then null else 'Contraoferta rechazada por el empleado' end,
         resuelta_en = now()
   where id = p_id;
  insert into avisos_pendientes (tipo, empleado_id, referencia_id) values ('vacaciones_resuelta', v.empleado_id, p_id);
  insert into auditoria (usuario_id, accion, tabla, registro_id)
  values (auth.uid(), case when p_aceptar then 'vacaciones_contraoferta_aceptada' else 'vacaciones_contraoferta_rechazada' end,
          'vacaciones_solicitudes', p_id);
end $$;

-- Actualiza los MIME permitidos en el bucket privado de CV.
update storage.buckets
   set allowed_mime_types = array[
     'application/pdf', 'application/msword',
     'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
     'application/rtf', 'application/vnd.oasis.opendocument.text',
     'application/vnd.ms-powerpoint',
     'application/vnd.openxmlformats-officedocument.presentationml.presentation',
     'application/vnd.oasis.opendocument.presentation',
     'image/jpeg', 'image/png', 'image/webp'
   ]
 where id = 'postulaciones';

commit;
