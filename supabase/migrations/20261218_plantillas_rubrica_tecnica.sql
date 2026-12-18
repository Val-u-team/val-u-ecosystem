-- Plantillas reutilizables de rúbrica técnica (Ventas, User Success, Diseño, etc.).
create table if not exists plantillas_rubrica_tecnica (
  id             uuid primary key default gen_random_uuid(),
  nombre         text not null,
  area           text,
  descripcion    text,
  preguntas      jsonb not null default '[]'::jsonb,
  creado_por     uuid references empleados(id),
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

alter table plantillas_rubrica_tecnica enable row level security;

drop policy if exists pt_ver on plantillas_rubrica_tecnica;
drop policy if exists pt_admin on plantillas_rubrica_tecnica;

create policy pt_ver on plantillas_rubrica_tecnica
  for select to authenticated
  using (exists (select 1 from empleados e where e.id = auth.uid() and e.activo));

create policy pt_admin on plantillas_rubrica_tecnica
  for all to authenticated
  using (es_admin())
  with check (es_admin());

revoke truncate on table plantillas_rubrica_tecnica from anon, authenticated;
grant select, insert, update, delete on plantillas_rubrica_tecnica to authenticated;
grant all on plantillas_rubrica_tecnica to service_role;

insert into plantillas_rubrica_tecnica (nombre, area, descripcion, preguntas)
select v.nombre, v.area, v.descripcion, v.preguntas
from (values
  (
    'Ventas',
    'Ventas',
    'Rúbrica técnica para evaluar prospección, manejo de objeciones, seguimiento y cierre consultivo.',
    '[
      "¿Cómo estructurarías una primera llamada o conversación de descubrimiento con un prospecto interesado en Val-u?",
      "Simulacro breve: el cliente dice que el servicio le parece costoso o que lo pensará después. ¿Cómo manejas esa objeción?",
      "¿Qué herramientas o CRM has usado para hacer seguimiento a leads y evitar que se enfríen oportunidades?",
      "Cuéntanos sobre una meta de ventas exigente que lograste cumplir (o qué aprendiste cuando no la alcanzaste).",
      "¿Qué indicadores clave (KPIs) revisas semanalmente para medir tu propio desempeño comercial?"
    ]'::jsonb
  ),
  (
    'User Success',
    'User Success',
    'Rúbrica técnica para evaluar acompañamiento al usuario, retención, empatía y resolución de casos.',
    '[
      "Si un estudiante o cliente reporta frustración porque siente que no avanza como esperaba, ¿cuál sería tu plan paso a paso?",
      "¿Cómo organizas el seguimiento proactivo de múltiples usuarios para detectar riesgos de abandono antes de que ocurran?",
      "Describe una experiencia resolviendo un problema complejo donde tuviste que coordinar con otras áreas (producto, profesores o soporte).",
      "¿Qué métricas consideras clave para saber si un usuario realmente está teniendo éxito con el servicio?",
      "Caso práctico: redacta o explica cómo darías una respuesta clara, cercana y orientada a solución ante un inconveniente técnico."
    ]'::jsonb
  ),
  (
    'Diseñador/a Gráfico / UX',
    'Diseño',
    'Rúbrica técnica para evaluar criterio visual, dominio de herramientas, consistencia de marca e iteración.',
    '[
      "Muéstranos un proyecto de tu portafolio del que te sientas orgulloso/a: ¿cuál era el objetivo y por qué tomaste esas decisiones visuales?",
      "¿Cuál es tu flujo de trabajo habitual en Figma / suite de diseño desde que recibes un brief hasta la entrega final?",
      "¿Cómo aseguras consistencia con la identidad visual de una marca cuando diseñas piezas para distintos formatos (web, redes, presentaciones)?",
      "Cuéntanos una ocasión en la que recibiste feedback fuerte sobre un diseño y cómo lo integraste sin perder calidad ni plazos.",
      "Caso práctico: ¿qué mejorarías visual o funcionalmente en una pantalla o pieza actual de Val-u?"
    ]'::jsonb
  )
) as v(nombre, area, descripcion, preguntas)
where not exists (select 1 from plantillas_rubrica_tecnica);
