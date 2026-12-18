-- Constancia de envío único del correo de bienvenida en el primer inicio de sesión.
alter table empleados
  add column if not exists bienvenida_enviada_en timestamptz;
