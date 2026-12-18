-- Aplicar una sola vez en proyectos Supabase ya instalados.
-- Agrega el flujo completo de reclutamiento (Fases 1 a 5 del Manual de Val-u):
-- configuración interna por vacante, evaluaciones por fase con estrellas y correos predeterminados.
begin;

create table if not exists formularios_reclutamiento_config (
  formulario_id      uuid primary key references formularios_reclutamiento on delete cascade,
  supervisor_id      uuid references empleados(id),
  ceo_id             uuid references empleados(id),
  salario_referencia text check (salario_referencia is null or length(salario_referencia) <= 300),
  preguntas_tecnicas jsonb not null default '[]' check (octet_length(preguntas_tecnicas::text) <= 5000),
  actualizado_en     timestamptz not null default now()
);

-- Mapea estados previos ('en_proceso', 'entrevista') al nuevo embudo por fases.
alter table postulaciones drop constraint if exists postulaciones_estado_check;
update postulaciones
   set estado = 'entrevista_th'
 where estado in ('en_proceso', 'entrevista');
alter table postulaciones
  add constraint postulaciones_estado_check
  check (estado in ('nueva', 'entrevista_th', 'entrevista_tecnica', 'entrevista_ceo', 'oferta', 'contratada', 'descartada'));

alter table postulaciones
  add column if not exists entrevistador_tecnico_id uuid references empleados(id),
  add column if not exists entrevistador_ceo_id     uuid references empleados(id),
  add column if not exists puntaje_promedio         numeric(3,2) check (puntaje_promedio is null or puntaje_promedio between 1 and 5),
  add column if not exists oferta_enviada_en        timestamptz,
  add column if not exists motivo_descarte          text check (motivo_descarte is null or length(motivo_descarte) <= 1000),
  add column if not exists onboarding_checklist     jsonb not null default '{}' check (octet_length(onboarding_checklist::text) <= 2000);

create table if not exists postulacion_evaluaciones (
  id               uuid primary key default gen_random_uuid(),
  postulacion_id   uuid not null references postulaciones on delete cascade,
  fase             text not null check (fase in ('th', 'tecnica', 'ceo')),
  evaluador_id     uuid references empleados(id),
  evaluador_nombre text not null default '',
  respuestas       jsonb not null default '{}' check (octet_length(respuestas::text) <= 20000),
  puntajes         jsonb not null default '{}' check (octet_length(puntajes::text) <= 2000),
  promedio         numeric(3,2) not null check (promedio between 1 and 5),
  avanza           boolean,
  comentarios      text check (comentarios is null or length(comentarios) <= 2000),
  actualizada_en   timestamptz not null default now(),
  unique (postulacion_id, fase)
);

create index if not exists idx_postulaciones_puntaje     on postulaciones (formulario_id, puntaje_promedio desc nulls last, creada_en desc);
create index if not exists idx_postulaciones_ent_tecnico on postulaciones (entrevistador_tecnico_id) where entrevistador_tecnico_id is not null;
create index if not exists idx_postulaciones_ent_ceo     on postulaciones (entrevistador_ceo_id) where entrevistador_ceo_id is not null;
create index if not exists idx_post_eval_postulacion     on postulacion_evaluaciones (postulacion_id);
create index if not exists idx_post_eval_evaluador       on postulacion_evaluaciones (evaluador_id);

create or replace function es_entrevistador_de_postulacion(p_postulacion_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from empleados where id = auth.uid() and activo)
     and exists (
       select 1 from postulaciones
        where id = p_postulacion_id
          and (entrevistador_tecnico_id = auth.uid() or entrevistador_ceo_id = auth.uid())
     )
$$;

create or replace function es_entrevistador_de_formulario(p_formulario_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from empleados where id = auth.uid() and activo)
     and (
       exists (
         select 1 from formularios_reclutamiento_config c
          where c.formulario_id = p_formulario_id
            and (c.supervisor_id = auth.uid() or c.ceo_id = auth.uid())
       )
       or exists (
         select 1 from postulaciones p
          where p.formulario_id = p_formulario_id
            and (p.entrevistador_tecnico_id = auth.uid() or p.entrevistador_ceo_id = auth.uid())
       )
     )
$$;

create or replace function preparar_postulacion() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  cfg formularios_reclutamiento_config;
begin
  select * into cfg from formularios_reclutamiento_config where formulario_id = new.formulario_id;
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

create or replace function invitar_a_entrevista(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  p postulaciones;
  enlace text;
begin
  if not es_admin() then raise exception 'Solo administradores'; end if;
  select * into p from postulaciones where id = p_id for update;
  if not found then raise exception 'Postulación no encontrada'; end if;
  select enlace_agenda into enlace from formularios_reclutamiento where id = p.formulario_id;
  if enlace is null then raise exception 'Este formulario no tiene enlace de agenda'; end if;

  update postulaciones
     set invitada_en = now(),
         estado = case when estado = 'nueva' then 'entrevista_th' else estado end
   where id = p_id;

  insert into avisos_pendientes (tipo, referencia_id) values ('postulacion_invitacion', p_id);
  insert into auditoria (usuario_id, accion, tabla, registro_id)
  values (auth.uid(), 'postulacion_invitada', 'postulaciones', p_id);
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
    if p_fase = 'tecnica' and p.estado not in ('entrevista_tecnica', 'entrevista_ceo', 'oferta') then
      raise exception 'Esta postulación aún no está en fase técnica';
    end if;
    if p_fase = 'ceo' and p.estado not in ('entrevista_ceo', 'oferta') then
      raise exception 'Esta postulación aún no está en fase final';
    end if;
  end if;

  if p_puntajes is null or jsonb_typeof(p_puntajes) <> 'object' then
    raise exception 'Indica al menos una calificación de 1 a 5 estrellas';
  end if;
  if exists (select 1 from jsonb_each_text(p_puntajes) where value !~ '^[1-5]$') then
    raise exception 'Cada calificación debe ser un número entero entre 1 y 5 estrellas';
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

create or replace function registrar_correo_reclutamiento(
  p_postulacion_id uuid,
  p_tipo text,
  p_motivo_descarte text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare
  p postulaciones;
begin
  if not es_admin() then raise exception 'Solo administradores'; end if;
  if p_tipo not in ('invitacion_th', 'invitacion_tecnica', 'invitacion_ceo', 'oferta_reunion', 'oferta_propuesta', 'rechazo') then
    raise exception 'Tipo de correo no válido';
  end if;
  select * into p from postulaciones where id = p_postulacion_id for update;
  if not found then raise exception 'Postulación no encontrada'; end if;

  if p_tipo = 'invitacion_th' then
    update postulaciones set invitada_en = now(), estado = case when estado = 'nueva' then 'entrevista_th' else estado end where id = p_postulacion_id;
  elsif p_tipo = 'invitacion_tecnica' then
    update postulaciones set estado = case when estado in ('nueva', 'entrevista_th') then 'entrevista_tecnica' else estado end where id = p_postulacion_id;
  elsif p_tipo = 'invitacion_ceo' then
    update postulaciones set estado = case when estado in ('nueva', 'entrevista_th', 'entrevista_tecnica') then 'entrevista_ceo' else estado end where id = p_postulacion_id;
  elsif p_tipo in ('oferta_reunion', 'oferta_propuesta') then
    update postulaciones set oferta_enviada_en = now(), estado = case when estado <> 'contratada' then 'oferta' else estado end where id = p_postulacion_id;
  elsif p_tipo = 'rechazo' then
    update postulaciones set estado = 'descartada', motivo_descarte = nullif(trim(coalesce(p_motivo_descarte, '')), '') where id = p_postulacion_id;
  end if;

  insert into avisos_pendientes (tipo, referencia_id) values ('postulacion_' || p_tipo, p_postulacion_id);
  insert into auditoria (usuario_id, accion, tabla, registro_id, detalle)
  values (auth.uid(), 'postulacion_correo_' || p_tipo, 'postulaciones', p_postulacion_id, jsonb_build_object('tipo', p_tipo));
end $$;

alter table formularios_reclutamiento_config enable row level security;
alter table postulacion_evaluaciones enable row level security;

drop policy if exists form_ver on formularios_reclutamiento;
create policy form_ver on formularios_reclutamiento for select to anon, authenticated
  using (estado = 'publicado' or es_admin() or es_entrevistador_de_formulario(id));

drop policy if exists form_cfg_admin on formularios_reclutamiento_config;
create policy form_cfg_admin on formularios_reclutamiento_config for all to authenticated
  using (es_admin()) with check (es_admin());

drop policy if exists form_cfg_entrevistador on formularios_reclutamiento_config;
create policy form_cfg_entrevistador on formularios_reclutamiento_config for select to authenticated
  using (es_entrevistador_de_formulario(formulario_id));

drop policy if exists post_entrevistador on postulaciones;
create policy post_entrevistador on postulaciones for select to authenticated
  using (es_entrevistador_de_postulacion(id));

drop policy if exists eval_ver on postulacion_evaluaciones;
create policy eval_ver on postulacion_evaluaciones for select to authenticated
  using (es_admin() or es_entrevistador_de_postulacion(postulacion_id));

commit;
