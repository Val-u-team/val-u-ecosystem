-- Permisos de tablas y secuencias para la API de datos de Supabase (mínimo privilegio).
-- En proyectos nuevos de Supabase, las tablas creadas vía SQL no reciben automáticamente
-- GRANT SELECT/INSERT/UPDATE/DELETE para anon/authenticated aunque tengan políticas RLS.

revoke truncate on all tables in schema public from anon, authenticated;

grant usage on schema public to anon, authenticated;
grant usage, select on all sequences in schema public to authenticated;

grant select on formularios_reclutamiento to anon;
grant insert on postulaciones to anon;

grant select, insert, update, delete on
  empleados,
  datos_financieros,
  compensacion,
  documentos,
  formularios_reclutamiento,
  formularios_reclutamiento_config,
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

drop policy if exists aud_admin_ins on auditoria;
create policy aud_admin_ins on auditoria for insert to authenticated with check (es_admin());
