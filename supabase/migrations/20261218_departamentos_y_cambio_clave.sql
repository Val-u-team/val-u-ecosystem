-- Aplicar una sola vez en proyectos Supabase ya instalados.
-- Agrega departamento, cambio obligatorio de clave en primer acceso y reasignación por departamento.
begin;

alter table empleados
  add column if not exists departamento text,
  add column if not exists debe_cambiar_clave boolean not null default false;

create or replace function marcar_clave_cambiada() returns void
language plpgsql security definer set search_path = public as $$
begin
  update empleados
     set debe_cambiar_clave = false
   where id = auth.uid() and activo;
  if not found then raise exception 'Tu acceso está desactivado'; end if;
  insert into auditoria (usuario_id, accion, tabla, registro_id)
  values (auth.uid(), 'clave_cambiada', 'empleados', auth.uid());
end $$;

create or replace function asignar_responsable_departamento(p_departamento text, p_supervisor_id uuid) returns integer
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

revoke execute on function marcar_clave_cambiada(), asignar_responsable_departamento(text, uuid) from public, anon;
grant execute on function marcar_clave_cambiada(), asignar_responsable_departamento(text, uuid) to authenticated;

commit;
