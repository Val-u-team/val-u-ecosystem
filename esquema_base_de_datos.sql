-- Directorio de Empleados de Val-u: esquema propuesto (PostgreSQL / Supabase)
-- BORRADOR para aprobación. Aún no se ha aplicado en ningún servidor.

create type rol_usuario as enum ('empleado', 'admin');
create type estado_solicitud as enum ('pendiente', 'aprobada', 'rechazada');

-- 1. Perfil. El id es el mismo del usuario de inicio de sesión (auth.users).
-- El administrador crea el registro en el alta; el empleado completa el resto
-- una sola vez con completar_perfil().
create table empleados (
  id                 uuid primary key references auth.users on delete restrict,
  rol                rol_usuario not null default 'empleado',
  activo             boolean not null default true,        -- baja lógica: nunca se borran datos
  recibe_avisos      boolean not null default false,       -- avisos por correo al admin (solo adrian por ahora)
  nombres            text not null,
  apellidos          text not null,
  ci                 text unique,
  rif                text,
  fecha_nacimiento   date,
  fecha_ingreso      date not null,
  correo_personal    text,
  correo_corporativo text not null unique,
  telefono           text,
  pais               text,
  ciudad             text,
  cargo              text not null,
  departamento       text,
  perfil_completo      boolean not null default false,
  debe_cambiar_clave   boolean not null default false,
  bienvenida_enviada_en timestamptz,
  supervisor_id        uuid references empleados(id),        -- quien aprueba sus vacaciones
  creado_en          timestamptz not null default now()
);

-- 2. Datos de pago. La cuenta bancaria es el dato principal; el otro método es opcional.
create table datos_financieros (
  empleado_id        uuid primary key references empleados on delete restrict,
  pm_banco           text,
  pm_telefono        text,
  pm_ci              text,
  cuenta_banco       text,
  cuenta_numero      text check (cuenta_numero is null or cuenta_numero ~ '^[0-9]{20,}$'),
  cuenta_tipo        text,
  otro_metodo_pago   text,
  actualizado_en     timestamptz not null default now()
);

-- 3. Compensación: SOLO administradores (ni lectura ni escritura para el empleado).
create table compensacion (
  empleado_id        uuid primary key references empleados on delete restrict,
  tipo               text not null check (tipo in ('por_hora', 'mensual')),
  monto              numeric(12,2) not null,
  moneda             text not null default 'USD',
  rsu                text,
  actualizado_en     timestamptz not null default now()
);

-- 4. Preferencias laborales y personales (las responde y edita el empleado).
create table preferencias (
  empleado_id               uuid primary key references empleados on delete restrict,
  razon_trabajar            text,
  preferencias_laborales    text[] not null default '{}',  -- mínimo 3
  aspectos_valoras          text[] not null default '{}',  -- mínimo 4
  formas_de_ayudarte        text[] not null default '{}',  -- mínimo 4
  dificultades              text[] not null default '{}',  -- mínimo 4
  aspectos_que_molestan     text[] not null default '{}',  -- mínimo 4
  sensibilidades            text[] not null default '{}',  -- mínimo 4
  roles_identifican         text[] not null default '{}',  -- mínimo 5
  aspectos_a_mejorar        text[] not null default '{}',  -- mínimo 4
  pelicula                  text,
  serie                     text,
  caricatura                text,
  deporte                   text,
  equipo                    text,
  jugador_o_personaje       text,
  comida                    text,
  mascotas                  text,
  forma_de_elogio           text,
  felicitar_cumpleanos      boolean,
  alergias_o_disgustos      text,
  completada                boolean not null default false,
  actualizado_en            timestamptz not null default now(),
  constraint minimos_al_completar check (
    not completada or (
      cardinality(preferencias_laborales) >= 3 and
      cardinality(aspectos_valoras)       >= 4 and
      cardinality(formas_de_ayudarte)     >= 4 and
      cardinality(dificultades)           >= 4 and
      cardinality(aspectos_que_molestan)  >= 4 and
      cardinality(sensibilidades)         >= 4 and
      cardinality(roles_identifican)      >= 5 and
      cardinality(aspectos_a_mejorar)     >= 4
    )
  )
);

-- 5. Cédula, RIF y foto de perfil: los archivos viven en el bucket privado "documentos".
-- Cada subida es una fila nueva; la app muestra la más reciente de cada tipo.
create table documentos (
  id           uuid primary key default gen_random_uuid(),
  empleado_id  uuid not null references empleados on delete restrict,
  tipo         text not null check (tipo in ('cedula', 'rif', 'foto_perfil')),
  ruta         text not null,               -- {empleado_id}/cedula-1730000000000.jpg
  subido_en    timestamptz not null default now()
);

-- 6. Solicitudes de cambio (datos básicos, financieros y cédula).
create table solicitudes_cambio (
  id               uuid primary key default gen_random_uuid(),
  empleado_id      uuid not null references empleados on delete restrict,
  campo            text not null,
  valor_anterior   text,
  valor_nuevo      text not null,
  estado           estado_solicitud not null default 'pendiente',
  motivo_rechazo   text,
  resuelta_por     uuid references empleados,
  creada_en        timestamptz not null default now(),
  resuelta_en      timestamptz
);

-- 7. Auditoría: quién hizo qué y cuándo (altas, bajas, ediciones, aprobaciones).
create table auditoria (
  id           bigint generated always as identity primary key,
  usuario_id   uuid,
  accion       text not null,
  tabla        text,
  registro_id  uuid,
  detalle      jsonb,
  creada_en    timestamptz not null default now()
);

-- 8. Cola de avisos por correo (la envía una función del servidor).
create table avisos_pendientes (
  id           bigint generated always as identity primary key,
  tipo         text not null,               -- 'preferencias_editadas', 'solicitud_nueva', ...
  empleado_id  uuid references empleados,
  referencia_id uuid,                       -- solicitud o registro al que se refiere el aviso
  enviado      boolean not null default false,
  creado_en    timestamptz not null default now()
);

-- 9. Vacaciones. La política (12 días desde los 6 meses, +2 por año hasta 20, feriados,
-- aviso de 10 a 15 días hábiles) se calcula en la app; aquí se guardan las solicitudes
-- y se aplican los límites básicos. PENDIENTE: replicar el cálculo de saldo en el servidor.
create table vacaciones_solicitudes (
  id                 uuid primary key default gen_random_uuid(),
  empleado_id        uuid not null references empleados on delete restrict,
  empleado_nombre    text not null default '',           -- copia del nombre, la llena un trigger
  fecha_inicio       date not null,
  fecha_fin          date not null,
  dias               integer not null check (dias between 1 and 20),
  poca_anticipacion  boolean not null default false,
  nota               text,
  estado             text not null default 'pendiente'
                       check (estado in ('pendiente', 'contraoferta_pendiente', 'aprobada', 'rechazada', 'cancelada')),
  motivo_rechazo     text,
  contra_fecha_inicio date,
  contra_fecha_fin    date,
  contra_dias         integer check (contra_dias is null or contra_dias between 1 and 20),
  resuelta_por       uuid references empleados,
  creada_en          timestamptz not null default now(),
  resuelta_en        timestamptz,
  check (fecha_fin >= fecha_inicio)
);

-- 10. Reclutamiento. El formulario público lo llena gente sin cuenta (rol "anon"):
-- solo puede LEER formularios publicados y ENVIAR postulaciones; nunca leer las de otros.
-- Las preguntas viven en un JSON (id, etiqueta, tipo, obligatoria, opciones...).
create table formularios_reclutamiento (
  id             uuid primary key default gen_random_uuid(),
  slug           text not null unique,                   -- va en el enlace público
  titulo         text not null,
  cargo          text not null,
  tipo           text not null check (tipo in ('equipo_interno', 'profesor', 'honorarios')),
  modalidad      text not null check (modalidad in ('tiempo_completo', 'medio_tiempo', 'proyecto')),
  estado         text not null default 'borrador' check (estado in ('borrador', 'publicado', 'cerrado')),
  enlace_agenda  text check (enlace_agenda is null or enlace_agenda like 'https://%'),  -- Google Calendar
  preguntas      jsonb not null default '[]',
  creado_por     uuid references empleados,
  creado_en      timestamptz not null default now()
);

-- Configuración interna de la vacante (nunca legible por "anon"):
-- supervisor técnico, CEO, salario de referencia para Fase 1 y preguntas técnicas de Fase 2.
create table formularios_reclutamiento_config (
  formulario_id      uuid primary key references formularios_reclutamiento on delete cascade,
  supervisor_id      uuid references empleados(id),
  ceo_id             uuid references empleados(id),
  salario_referencia text check (salario_referencia is null or length(salario_referencia) <= 300),
  preguntas_tecnicas jsonb not null default '[]' check (octet_length(preguntas_tecnicas::text) <= 5000),
  actualizado_en     timestamptz not null default now()
);

-- Plantillas reutilizables de preguntas técnicas (Ventas, User Success, Diseño, etc.).
create table plantillas_rubrica_tecnica (
  id             uuid primary key default gen_random_uuid(),
  nombre         text not null,
  area           text,
  descripcion    text,
  preguntas      jsonb not null default '[]'::jsonb,
  creado_por     uuid references empleados(id),
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create table postulaciones (
  id                       uuid primary key,                       -- lo genera la página pública para nombrar los archivos
  formulario_id            uuid not null references formularios_reclutamiento on delete restrict,
  nombre                   text not null default '' check (length(nombre) <= 200),
  correo                   text not null default '' check (length(correo) <= 200),
  respuestas               jsonb not null default '{}' check (octet_length(respuestas::text) <= 20000),
  archivos                 jsonb not null default '{}' check (octet_length(archivos::text) <= 5000),  -- pregunta -> {ruta, nombre}
  estado                   text not null default 'nueva'
                             check (estado in ('nueva', 'entrevista_th', 'entrevista_tecnica', 'entrevista_ceo', 'oferta', 'contratada', 'descartada')),
  notas                    text,
  invitada_en              timestamptz,                            -- cuándo se le envió la invitación a entrevista
  entrevistador_tecnico_id uuid references empleados(id),          -- jefe directo asignado a Fase 2
  entrevistador_ceo_id     uuid references empleados(id),          -- CEO asignada a Fase 3
  puntaje_promedio         numeric(3,2) check (puntaje_promedio is null or puntaje_promedio between 1 and 5),
  oferta_enviada_en        timestamptz,                            -- cuándo se registró el envío de Fase 4
  motivo_descarte          text check (motivo_descarte is null or length(motivo_descarte) <= 1000),
  onboarding_checklist     jsonb not null default '{}' check (octet_length(onboarding_checklist::text) <= 2000),
  -- Constancia del consentimiento: la hora la pone el servidor; la versión la manda la página.
  acepto_privacidad_en     timestamptz,
  version_privacidad       text check (version_privacidad is null or length(version_privacidad) <= 50),
  creada_en                timestamptz not null default now()
);

-- Evaluaciones por fase del Manual de Reclutamiento (Fase 1 TH, Fase 2 Técnica, Fase 3 CEO).
create table postulacion_evaluaciones (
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

-- 11. Pagos: un registro por persona y por mes (el período es el primer día del mes).
-- La factura y el comprobante de retención viven en el bucket privado "pagos"; aquí solo van las rutas.
create table pagos (
  id                uuid primary key default gen_random_uuid(),
  empleado_id       uuid not null references empleados on delete restrict,
  periodo           date not null check (periodo = date_trunc('month', periodo)::date),
  monto_base        numeric(12,2) not null default 0 check (monto_base >= 0),
  bono              numeric(12,2) not null default 0 check (bono >= 0),
  concepto_bono     text check (concepto_bono is null or length(concepto_bono) <= 200),
  total             numeric(12,2) generated always as (monto_base + bono) stored,
  moneda            text not null default 'USD' check (moneda ~ '^[A-Z]{3}$'),
  estado            text not null default 'pendiente' check (estado in ('pendiente', 'pagado')),
  fecha_pago        date,
  factura_ruta      text,
  factura_nombre    text,
  retencion_ruta    text,
  retencion_nombre  text,
  aviso_enviado_en  timestamptz,
  creado_por        uuid references empleados,
  creado_en         timestamptz not null default now(),
  actualizado_en    timestamptz not null default now(),
  unique (empleado_id, periodo),
  check (bono = 0 or concepto_bono is not null)
);

-- Índices. Postgres indexa las claves primarias y únicas, pero NO las claves foráneas:
-- estos cubren las búsquedas que hace la app (por empleado, por formulario, por estado).
create index idx_empleados_supervisor      on empleados (supervisor_id);
create index idx_documentos_empleado       on documentos (empleado_id, tipo, subido_en desc);
create index idx_solicitudes_empleado      on solicitudes_cambio (empleado_id, estado);
create index idx_solicitudes_estado        on solicitudes_cambio (estado, creada_en);
create index idx_vacaciones_empleado       on vacaciones_solicitudes (empleado_id, fecha_inicio);
create index idx_vacaciones_estado         on vacaciones_solicitudes (estado, fecha_inicio);
create index idx_formularios_estado        on formularios_reclutamiento (estado);
create index idx_postulaciones_formulario  on postulaciones (formulario_id, creada_en desc);
create index idx_postulaciones_puntaje     on postulaciones (formulario_id, puntaje_promedio desc nulls last, creada_en desc);
create index idx_postulaciones_ent_tecnico on postulaciones (entrevistador_tecnico_id) where entrevistador_tecnico_id is not null;
create index idx_postulaciones_ent_ceo     on postulaciones (entrevistador_ceo_id) where entrevistador_ceo_id is not null;
create index idx_post_eval_postulacion     on postulacion_evaluaciones (postulacion_id);
create index idx_post_eval_evaluador       on postulacion_evaluaciones (evaluador_id);
create index idx_avisos_sin_enviar         on avisos_pendientes (creado_en) where not enviado;
create index idx_auditoria_registro        on auditoria (registro_id, creada_en desc);
create index idx_pagos_periodo             on pagos (periodo, empleado_id);

-- Funciones de apoyo -----------------------------------------------------

create function es_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from empleados where id = auth.uid() and rol = 'admin' and activo
  )
$$;

-- ¿La persona autenticada es el supervisor (activo) de este empleado?
create function es_supervisor_de(p_empleado uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from empleados where id = auth.uid() and activo)
     and exists (select 1 from empleados where id = p_empleado and supervisor_id = auth.uid())
$$;

-- Datos mínimos de las personas que supervisa quien llama: nombre, cargo, teléfono y correo corporativo.
-- No expone el resto de la ficha (CI, RIF, datos de pago, salario).
create function mi_equipo()
returns table (id uuid, nombres text, apellidos text, cargo text, telefono text, correo_corporativo text)
language sql stable security definer set search_path = public as $$
  select e.id, e.nombres, e.apellidos, e.cargo, e.telefono, e.correo_corporativo
    from empleados e
   where e.supervisor_id = auth.uid() and e.activo
     and exists (select 1 from empleados yo where yo.id = auth.uid() and yo.activo)
$$;

-- Antes de guardar una solicitud de vacaciones: nombre, estado inicial, fecha futura,
-- sin cruces con otras solicitudes vigentes, y aviso para el supervisor.
create function preparar_vacaciones() returns trigger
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
  if new.fecha_inicio <= current_date then
    raise exception 'La fecha de inicio debe ser posterior a hoy';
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
  insert into avisos_pendientes (tipo, empleado_id, referencia_id)
  values ('vacaciones_solicitada', new.empleado_id, new.id);
  return new;
end $$;

create trigger trg_preparar_vacaciones
  before insert on vacaciones_solicitudes
  for each row execute function preparar_vacaciones();

create function cancelar_vacaciones(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update vacaciones_solicitudes set estado = 'cancelada', resuelta_en = now()
   where id = p_id and empleado_id = auth.uid() and estado = 'pendiente';
  if not found then raise exception 'Solo puedes cancelar solicitudes pendientes'; end if;
end $$;

-- Aprueba o rechaza: el supervisor de la persona o un administrador, nunca la propia solicitud.
create function resolver_vacaciones(
  p_id uuid, p_aprobar boolean, p_motivo text,
  p_contra_inicio date default null, p_contra_fin date default null, p_contra_dias integer default null
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v vacaciones_solicitudes;
begin
  select * into v from vacaciones_solicitudes where id = p_id and estado = 'pendiente' for update;
  if not found then raise exception 'Solicitud no disponible'; end if;
  if v.empleado_id = auth.uid() then raise exception 'No puedes resolver tu propia solicitud'; end if;
  if not (es_admin() or es_supervisor_de(v.empleado_id)) then
    raise exception 'No eres supervisor de esta persona';
  end if;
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

create function responder_contraoferta_vacaciones(p_id uuid, p_aceptar boolean) returns void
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
  insert into avisos_pendientes (tipo, empleado_id, referencia_id)
  values ('vacaciones_resuelta', v.empleado_id, p_id);
  insert into auditoria (usuario_id, accion, tabla, registro_id)
  values (auth.uid(), case when p_aceptar then 'vacaciones_contraoferta_aceptada' else 'vacaciones_contraoferta_rechazada' end,
          'vacaciones_solicitudes', p_id);
end $$;

-- ¿El formulario existe y está publicado? (lo usa la política de envío de postulaciones)
create function formulario_publicado(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from formularios_reclutamiento where id = p_id and estado = 'publicado')
$$;

-- ¿La persona autenticada (activa) está asignada como entrevistadora de esta postulación?
create function es_entrevistador_de_postulacion(p_postulacion_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from empleados where id = auth.uid() and activo)
     and exists (
       select 1 from postulaciones
        where id = p_postulacion_id
          and (entrevistador_tecnico_id = auth.uid() or entrevistador_ceo_id = auth.uid())
     )
$$;

create function es_entrevistador_de_formulario(p_formulario_id uuid) returns boolean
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

-- Al recibir una postulación: se fuerzan los valores iniciales (quien envía no decide el estado ni
-- los entrevistadores) y se encola el aviso para el administrador.
create function preparar_postulacion() returns trigger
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
  -- Sin aceptar la política de privacidad no se guarda la postulación (aunque se salten la página).
  if coalesce(trim(new.version_privacidad), '') = '' then
    raise exception 'Debes aceptar la política de privacidad';
  end if;
  new.acepto_privacidad_en := now();
  insert into avisos_pendientes (tipo, referencia_id) values ('postulacion_nueva', new.id);
  return new;
end $$;

create trigger trg_preparar_postulacion
  before insert on postulaciones
  for each row execute function preparar_postulacion();

-- Invita a una persona a entrevista: marca la fecha, pasa la postulación a "entrevista_th" y encola
-- el correo que lleva el enlace de agenda del formulario (el envío real depende del servicio de correo).
create function invitar_a_entrevista(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  p postulaciones;
  enlace text;
begin
  if not es_admin() then raise exception 'Solo administradores'; end if;
  select * into p from postulaciones where id = p_id for update;
  if not found then raise exception 'Postulación no encontrada'; end if;
  select enlace_agenda into enlace from formularios_reclutamiento where id = p.formulario_id;
  if enlace is null then
    raise exception 'Este formulario no tiene enlace de agenda';
  end if;

  update postulaciones
     set invitada_en = now(),
         estado = case when estado = 'nueva' then 'entrevista_th' else estado end
   where id = p_id;

  insert into avisos_pendientes (tipo, referencia_id) values ('postulacion_invitacion', p_id);
  insert into auditoria (usuario_id, accion, tabla, registro_id)
  values (auth.uid(), 'postulacion_invitada', 'postulaciones', p_id);
end $$;

-- Guarda o actualiza la evaluación de una fase (TH, Técnica o CEO), calcula el promedio en el servidor,
-- actualiza el ranking del candidato y, si avanza, encola el aviso al siguiente entrevistador.
create function guardar_evaluacion_postulacion(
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
  if exists (
    select 1 from jsonb_each_text(p_puntajes)
     where value !~ '^[1-5]$'
  ) then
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

-- Registra el envío de un correo predeterminado del proceso (invitaciones Fase 2/3, oferta Fase 4 o rechazo).
create function registrar_correo_reclutamiento(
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

-- Pagos: valores automáticos y registro de auditoría. Cada alta o cambio de un pago (montos, estado,
-- documentos) queda en "auditoria" con quién lo hizo.
create function preparar_pago() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.actualizado_en := now();
  if tg_op = 'INSERT' then new.creado_por := coalesce(new.creado_por, auth.uid()); end if;
  if new.estado = 'pagado' and new.fecha_pago is null then new.fecha_pago := current_date; end if;
  return new;
end $$;

create trigger trg_preparar_pago
  before insert or update on pagos
  for each row execute function preparar_pago();

create function auditar_pago() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into auditoria (usuario_id, accion, tabla, registro_id, detalle)
  values (auth.uid(), case tg_op when 'INSERT' then 'pago_creado' else 'pago_editado' end, 'pagos', new.id,
          jsonb_build_object('empleado_id', new.empleado_id, 'periodo', new.periodo,
                             'total', new.total, 'estado', new.estado));
  return new;
end $$;

create trigger trg_auditar_pago
  after insert or update on pagos
  for each row execute function auditar_pago();

-- "Preparar mes": crea un pago pendiente por cada persona activa que aún no lo tenga, con el monto del
-- mes anterior o, si no hay, el de su compensación mensual. Devuelve cuántos creó.
create function preparar_pagos_mes(p_periodo date) returns integer
language plpgsql security definer set search_path = public as $$
declare
  creados integer;
begin
  if not es_admin() then raise exception 'Solo administradores'; end if;
  if p_periodo <> date_trunc('month', p_periodo)::date then
    raise exception 'El período debe ser el primer día del mes';
  end if;
  insert into pagos (empleado_id, periodo, monto_base, moneda, creado_por)
  select e.id, p_periodo,
         coalesce(ant.monto_base, case when c.tipo = 'mensual' then c.monto else 0 end, 0),
         coalesce(ant.moneda, c.moneda, 'USD'), auth.uid()
    from empleados e
    left join pagos ant on ant.empleado_id = e.id and ant.periodo = (p_periodo - interval '1 month')::date
    left join compensacion c on c.empleado_id = e.id
   where e.activo
     and not exists (select 1 from pagos x where x.empleado_id = e.id and x.periodo = p_periodo);
  get diagnostics creados = row_count;
  return creados;
end $$;

-- Registra el aviso de pago (el correo estándar al correo corporativo, con enlace a "Mis pagos").
-- El envío real depende del servicio de correo.
create function avisar_pago(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  p pagos;
begin
  if not es_admin() then raise exception 'Solo administradores'; end if;
  select * into p from pagos where id = p_id for update;
  if not found then raise exception 'Pago no encontrado'; end if;
  if p.estado <> 'pagado' then raise exception 'Solo se avisa de pagos ya marcados como pagados'; end if;
  update pagos set aviso_enviado_en = now() where id = p_id;
  insert into avisos_pendientes (tipo, empleado_id, referencia_id) values ('pago_disponible', p.empleado_id, p_id);
end $$;

-- Primer inicio de sesión: el empleado completa sus datos una sola vez.
-- Lo hace una función porque RLS no puede limitar columnas (así nadie
-- podría cambiarse el rol, el cargo ni el estado).
create function completar_perfil(
  p_ci text, p_rif text, p_fecha_nacimiento date, p_correo_personal text,
  p_telefono text, p_pais text, p_ciudad text
) returns void
language plpgsql security definer set search_path = public as $$
begin
  update empleados
     set ci = p_ci, rif = p_rif, fecha_nacimiento = p_fecha_nacimiento,
         correo_personal = p_correo_personal, telefono = p_telefono,
         pais = p_pais, ciudad = p_ciudad, perfil_completo = true
   where id = auth.uid() and activo and not perfil_completo;
  if not found then
    raise exception 'El perfil ya fue completado; use una solicitud de cambio';
  end if;
  insert into auditoria (usuario_id, accion, tabla, registro_id)
  values (auth.uid(), 'perfil_completado', 'empleados', auth.uid());
end $$;

-- Tras cambiar la contraseña temporal (o al recuperarla), libera el bloqueo de primer acceso.
create function marcar_clave_cambiada() returns void
language plpgsql security definer set search_path = public as $$
begin
  update empleados
     set debe_cambiar_clave = false
   where id = auth.uid() and activo;
  if not found then
    raise exception 'Tu acceso está desactivado';
  end if;
  insert into auditoria (usuario_id, accion, tabla, registro_id)
  values (auth.uid(), 'clave_cambiada', 'empleados', auth.uid());
end $$;

-- Permite confirmar o corregir datos bancarios únicamente durante la encuesta inicial
-- (antes de que preferencias.completada pase a true). Después solo se cambian por solicitud.
create function confirmar_datos_bancarios_iniciales(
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

-- Permite a las administradoras (Cindy / Dubraska) reasignar en un clic al responsable de un departamento.
create function asignar_responsable_departamento(p_departamento text, p_supervisor_id uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare
  actualizados integer;
begin
  if not es_admin() then raise exception 'Solo administradores'; end if;
  if coalesce(trim(p_departamento), '') = '' then raise exception 'Indica un departamento válido'; end if;
  if p_supervisor_id is not null and not exists (select 1 from empleados where id = p_supervisor_id and activo) then
    raise exception 'El responsable elegido no está activo';
  end if;
  update empleados
     set supervisor_id = p_supervisor_id
   where activo
     and departamento = trim(p_departamento)
     and (p_supervisor_id is null or id <> p_supervisor_id);
  get diagnostics actualizados = row_count;
  insert into auditoria (usuario_id, accion, tabla, detalle)
  values (auth.uid(), 'departamento_responsable_actualizado', 'empleados',
          jsonb_build_object('departamento', trim(p_departamento), 'supervisor_id', p_supervisor_id, 'actualizados', actualizados));
  return actualizados;
end $$;

-- Si editan preferencias ya respondidas, se encola un aviso para el admin.
create function avisar_edicion_preferencias() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.completada then
    insert into avisos_pendientes (tipo, empleado_id)
    values ('preferencias_editadas', new.empleado_id);
    insert into auditoria (usuario_id, accion, tabla, registro_id)
    values (auth.uid(), 'preferencias_editadas', 'preferencias', new.empleado_id);
  end if;
  new.actualizado_en = now();
  return new;
end $$;

-- Aprobar o rechazar una solicitud de cambio, en una sola transacción.
-- El campo se valida contra una lista cerrada (nunca se arma SQL con texto libre).
create function resolver_solicitud(p_id uuid, p_aprobar boolean, p_motivo text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  s solicitudes_cambio;
  destino jsonb;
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
  if not es_admin() then raise exception 'Solo administradores'; end if;
  select * into s from solicitudes_cambio where id = p_id and estado = 'pendiente' for update;
  if not found then raise exception 'Solicitud no disponible'; end if;

  if p_aprobar then
    destino := mapa -> s.campo;
    if destino is null then raise exception 'Campo no permitido'; end if;
    execute format('update %I set %I = %L where %I = %L',
      destino ->> 0, destino ->> 1, s.valor_nuevo,
      case when destino ->> 0 = 'empleados' then 'id' else 'empleado_id' end,
      s.empleado_id);
  end if;

  update solicitudes_cambio
     set estado = case when p_aprobar then 'aprobada'::estado_solicitud else 'rechazada'::estado_solicitud end,
         motivo_rechazo = case when p_aprobar then null else p_motivo end,
         resuelta_por = auth.uid(), resuelta_en = now()
   where id = p_id;

  insert into auditoria (usuario_id, accion, tabla, registro_id, detalle)
  values (auth.uid(), case when p_aprobar then 'solicitud_aprobada' else 'solicitud_rechazada' end,
          'solicitudes_cambio', p_id, jsonb_build_object('campo', s.campo));
end $$;

create trigger trg_preferencias_editadas
  before update on preferencias
  for each row execute function avisar_edicion_preferencias();

-- Seguridad por fila (RLS) ------------------------------------------------

alter table empleados          enable row level security;
alter table datos_financieros  enable row level security;
alter table compensacion       enable row level security;
alter table preferencias       enable row level security;
alter table documentos         enable row level security;
alter table solicitudes_cambio enable row level security;
alter table auditoria          enable row level security;
alter table avisos_pendientes  enable row level security;
alter table vacaciones_solicitudes enable row level security;
alter table formularios_reclutamiento enable row level security;
alter table formularios_reclutamiento_config enable row level security;
alter table plantillas_rubrica_tecnica enable row level security;
alter table postulaciones enable row level security;
alter table postulacion_evaluaciones enable row level security;
alter table pagos enable row level security;

-- Empleados: ver el propio perfil o todos si es admin. Editar: solo admin
-- (el empleado usa completar_perfil o solicitudes de cambio).
create policy emp_ver   on empleados for select using (id = auth.uid() or es_admin());
create policy emp_admin on empleados for all    using (es_admin()) with check (es_admin());

-- Datos financieros: el empleado ve y crea los suyos; cambiarlos es del admin.
create policy fin_ver     on datos_financieros for select using (empleado_id = auth.uid() or es_admin());
create policy fin_crear   on datos_financieros for insert with check (empleado_id = auth.uid());
create policy fin_admin   on datos_financieros for all    using (es_admin()) with check (es_admin());

-- Compensación: solo admin.
create policy comp_admin on compensacion for all using (es_admin()) with check (es_admin());

-- Preferencias: el empleado lee y edita las suyas; el admin solo lee.
create policy pref_ver    on preferencias for select using (empleado_id = auth.uid() or es_admin());
create policy pref_crear  on preferencias for insert with check (empleado_id = auth.uid());
create policy pref_editar on preferencias for update using (empleado_id = auth.uid())
                                                    with check (empleado_id = auth.uid());

-- Documentos: el empleado sube su cédula y su foto (cada subida es una fila nueva);
-- solo el admin puede modificar o borrar filas.
create policy doc_ver    on documentos for select using (empleado_id = auth.uid() or es_admin());
create policy doc_crear  on documentos for insert with check (empleado_id = auth.uid());
create policy doc_admin  on documentos for all    using (es_admin()) with check (es_admin());

-- Solicitudes: el empleado crea y ve las suyas; el admin las resuelve.
create policy sol_ver    on solicitudes_cambio for select using (empleado_id = auth.uid() or es_admin());
create policy sol_crear  on solicitudes_cambio for insert with check (empleado_id = auth.uid() and estado = 'pendiente');
create policy sol_admin  on solicitudes_cambio for update using (es_admin()) with check (es_admin());

-- Vacaciones: cada persona ve las suyas; el supervisor, las de su equipo; el admin, todas.
-- Crear: solo las propias. Aprobar, rechazar y cancelar: solo mediante las funciones.
create policy vac_ver   on vacaciones_solicitudes for select
  using (empleado_id = auth.uid() or es_admin() or es_supervisor_de(empleado_id));
create policy vac_crear on vacaciones_solicitudes for insert
  with check (empleado_id = auth.uid());

-- Reclutamiento: cualquiera puede ver formularios PUBLICADOS y enviar una postulación a uno
-- publicado; el administrador gestiona todo. Entrevistadores asignados solo ven sus postulaciones.
create policy form_ver_publico on formularios_reclutamiento for select to anon
  using (estado = 'publicado');
create policy form_ver_autenticado on formularios_reclutamiento for select to authenticated
  using (estado = 'publicado' or es_admin() or es_entrevistador_de_formulario(id));
create policy form_admin   on formularios_reclutamiento for all to authenticated
  using (es_admin()) with check (es_admin());
create policy form_cfg_admin on formularios_reclutamiento_config for all to authenticated
  using (es_admin()) with check (es_admin());
create policy form_cfg_entrevistador on formularios_reclutamiento_config for select to authenticated
  using (es_entrevistador_de_formulario(formulario_id));
create policy post_enviar  on postulaciones for insert to anon, authenticated
  with check (formulario_publicado(formulario_id));
create policy post_entrevistador on postulaciones for select to authenticated
  using (es_entrevistador_de_postulacion(id));
create policy post_admin   on postulaciones for all to authenticated
  using (es_admin()) with check (es_admin());
create policy eval_ver     on postulacion_evaluaciones for select to authenticated
  using (es_admin() or es_entrevistador_de_postulacion(postulacion_id));
create policy pt_ver       on plantillas_rubrica_tecnica for select to authenticated
  using (exists (select 1 from empleados e where e.id = auth.uid() and e.activo));
create policy pt_admin     on plantillas_rubrica_tecnica for all to authenticated
  using (es_admin()) with check (es_admin());

-- Pagos: cada persona ve SOLO sus pagos ya marcados como pagados (los borradores y pendientes no);
-- el administrador gestiona todo.
create policy pagos_propios on pagos for select
  using (empleado_id = auth.uid() and estado = 'pagado');
create policy pagos_admin   on pagos for all
  using (es_admin()) with check (es_admin());

-- Auditoría y avisos: lectura para admin; inserción directa de auditoría permitida solo a admin.
create policy aud_ver       on auditoria         for select to authenticated using (es_admin());
create policy aud_admin_ins on auditoria         for insert to authenticated with check (es_admin());
create policy avi_ver       on avisos_pendientes for select to authenticated using (es_admin());

-- Permisos de tablas para la API de datos de Supabase (mínimo privilegio; siempre filtrados por RLS).
revoke truncate on all tables in schema public from anon, authenticated;

grant usage on schema public to anon, authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

grant select on formularios_reclutamiento to anon;
grant insert on postulaciones to anon;

grant select, insert, update, delete on
  empleados,
  datos_financieros,
  compensacion,
  documentos,
  formularios_reclutamiento,
  formularios_reclutamiento_config,
  plantillas_rubrica_tecnica,
  postulaciones,
  pagos
to authenticated;

grant select, insert, update on
  preferencias,
  solicitudes_cambio
to authenticated;

grant select, insert on
  vacaciones_solicitudes,
  auditoria
to authenticated;

grant select on
  postulacion_evaluaciones,
  avisos_pendientes
to authenticated;

-- Endurecimiento de privilegios: el rol anónimo (anon) nunca debe poder invocar funciones RPC
-- internas; solo necesita formulario_publicado() para la política de envío de postulaciones.
revoke execute on function
  es_admin(),
  es_supervisor_de(uuid),
  mi_equipo(),
  cancelar_vacaciones(uuid),
  resolver_vacaciones(uuid, boolean, text, date, date, integer),
  responder_contraoferta_vacaciones(uuid, boolean),
  es_entrevistador_de_postulacion(uuid),
  es_entrevistador_de_formulario(uuid),
  invitar_a_entrevista(uuid),
  guardar_evaluacion_postulacion(uuid, text, jsonb, jsonb, boolean, text, boolean),
  registrar_correo_reclutamiento(uuid, text, text),
  preparar_pagos_mes(date),
  avisar_pago(uuid),
  completar_perfil(text, text, date, text, text, text, text),
  marcar_clave_cambiada(),
  confirmar_datos_bancarios_iniciales(text, text, text, text),
  asignar_responsable_departamento(text, uuid),
  resolver_solicitud(uuid, boolean, text)
from public, anon;

grant execute on function
  es_admin(),
  es_supervisor_de(uuid),
  mi_equipo(),
  cancelar_vacaciones(uuid),
  resolver_vacaciones(uuid, boolean, text, date, date, integer),
  responder_contraoferta_vacaciones(uuid, boolean),
  es_entrevistador_de_postulacion(uuid),
  es_entrevistador_de_formulario(uuid),
  invitar_a_entrevista(uuid),
  guardar_evaluacion_postulacion(uuid, text, jsonb, jsonb, boolean, text, boolean),
  registrar_correo_reclutamiento(uuid, text, text),
  preparar_pagos_mes(date),
  avisar_pago(uuid),
  completar_perfil(text, text, date, text, text, text, text),
  marcar_clave_cambiada(),
  confirmar_datos_bancarios_iniciales(text, text, text, text),
  asignar_responsable_departamento(text, uuid),
  resolver_solicitud(uuid, boolean, text)
to authenticated;

-- Almacenamiento de pagos: bucket privado "pagos" (public = false), 5 MB por archivo y solo
-- application/pdf, image/jpeg, image/png, image/webp. Ruta: {empleado_id}/{AAAA-MM}/{tipo}-{marca}.{ext}.
-- Solo el administrador sube; la persona descarga únicamente los documentos de SUS pagos ya pagados.
-- create policy pagos_obj_admin   on storage.objects for all to authenticated
--   using (bucket_id = 'pagos' and es_admin()) with check (bucket_id = 'pagos' and es_admin());
-- create policy pagos_obj_propios on storage.objects for select to authenticated
--   using (bucket_id = 'pagos' and (storage.foldername(name))[1] = auth.uid()::text
--          and exists (select 1 from pagos p where p.empleado_id = auth.uid() and p.estado = 'pagado'
--                      and name in (p.factura_ruta, p.retencion_ruta)));

-- Almacenamiento de postulaciones: bucket privado "postulaciones" (public = false), con límite de
-- 5 MB por archivo; PDF, Word, PowerPoint, OpenDocument e imágenes JPG/PNG/WEBP (se configura al crearlo).
-- Cualquiera puede SUBIR; solo el administrador o entrevistadores asignados pueden VER.
-- create policy post_obj_subir on storage.objects for insert to anon, authenticated
--   with check (bucket_id = 'postulaciones');
-- create policy post_obj_ver   on storage.objects for select to authenticated
--   using (
--     bucket_id = 'postulaciones'
--     and (
--       es_admin()
--       or exists (
--         select 1 from postulaciones p
--          where p.id::text = (storage.foldername(name))[1]
--            and es_entrevistador_de_postulacion(p.id)
--       )
--     )
--   );

-- Almacenamiento: bucket privado "documentos", carpeta por empleado.
-- (Se crea desde Supabase: public = false.)
-- create policy doc_obj_ver   on storage.objects for select
--   using (bucket_id = 'documentos' and ((storage.foldername(name))[1] = auth.uid()::text or es_admin()));
-- create policy doc_obj_subir on storage.objects for insert
--   with check (bucket_id = 'documentos' and (storage.foldername(name))[1] = auth.uid()::text);
