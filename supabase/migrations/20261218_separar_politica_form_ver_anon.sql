-- Separa la política de lectura pública (anon) de la autenticada en formularios_reclutamiento
-- para que los visitantes anónimos nunca evalúen es_admin() ni es_entrevistador_de_formulario().
drop policy if exists form_ver on formularios_reclutamiento;
drop policy if exists form_ver_publico on formularios_reclutamiento;
drop policy if exists form_ver_autenticado on formularios_reclutamiento;

create policy form_ver_publico on formularios_reclutamiento
  for select to anon
  using (estado = 'publicado');

create policy form_ver_autenticado on formularios_reclutamiento
  for select to authenticated
  using (estado = 'publicado' or es_admin() or es_entrevistador_de_formulario(id));

grant execute on function formulario_publicado(uuid) to anon, authenticated;
