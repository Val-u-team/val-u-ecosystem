# Directorio de Empleados de Val-u

PWA en React (Vite + TypeScript) con Supabase (PostgreSQL, inicio de sesión, almacenamiento).

## Estructura

- `portal/` — la aplicación web (frontend).
- `esquema_base_de_datos.sql` — tablas, reglas de seguridad y funciones (borrador, aún sin aplicar).
- `supabase/functions/crear-empleado/` — función del servidor que da de alta empleados y envía la invitación.

## Probar sin servidor (modo demostración)

```bash
cd portal
npm install
npm run dev
```

Abre http://localhost:5173. Mientras no existan las variables `VITE_SUPABASE_*`, la app usa datos
ficticios guardados en el navegador. Cuentas de prueba (cualquier contraseña):

- `admin.demo@demo.test` — administrador
- `elena.prueba@demo.test` — empleada
- `nuevo.ingreso@demo.test` — primer ingreso

## Pasar a producción

1. Crear el proyecto en Supabase a nombre de Val-u (plan gratuito para desarrollar; Pro para uso real, por los respaldos).
2. Para instalaciones existentes, aplicar primero `supabase/migrations/20261204_cambios_solicitados.sql`; para una instalación nueva, ejecutar `esquema_base_de_datos.sql`. Crear los buckets privados `documentos` (cédulas, RIF y fotos de perfil), `postulaciones` (CV y fotos de candidatos) y `pagos` (facturas y comprobantes de retención), con límite de 5 MB. En `postulaciones`, permitir PDF, Word, PowerPoint, OpenDocument e imágenes (las políticas están comentadas al final del SQL).
3. Crear el primer administrador a mano: usuario en Authentication y una fila en `empleados` con `rol = 'admin'`.
4. Desplegar la función `crear-empleado` y configurar el correo SMTP (por ejemplo Resend) con `myval-u.com`.
5. Copiar `portal/.env.example` a `portal/.env` con la URL y la clave anónima del proyecto.
6. Publicar `portal/` en Cloudflare Pages (`npm run build`, carpeta `dist`) en `directorio.myval-u.com`.

## Publicar la demostración en Cloudflare Pages

El proyecto ya incluye `portal/public/_headers` (seguridad y sin indexación) y `robots.txt`, más `portal/wrangler.jsonc`
(para que las rutas como `/perfil` funcionen al recargar). No lleva franja de "prototipo confidencial".

1. Crear la cuenta en https://dash.cloudflare.com/sign-up (la crea la persona dueña; yo no puedo crear cuentas).
2. Compilar la demostración: `cd portal && npm install && npm run build:demo` (la carpeta resultante es `portal/dist`).
   Usa `build:demo` y no `build`: una compilación normal se niega a arrancar si faltan las variables de Supabase, para que un
   olvido en producción nunca deje abiertas las cuentas de demostración.
3. En Cloudflare (inicio de la cuenta): "Ship something new" > Create app, y arrastrar la carpeta `portal/dist`.
   Para actualizar, repetir el paso 2 y subir de nuevo. Después de publicar, abrir una ruta directa (por ejemplo `/perfil`)
   y recargar: si da "404", usar la alternativa con la línea de comandos:
   `cd portal`, `npx wrangler login` (abre el navegador para autorizar) y `npx wrangler deploy`.
   Esa vía usa `wrangler.jsonc`, que ya activa el modo de aplicación de una sola página.
4. Restringir quién entra (recomendado antes de compartir el enlace): Zero Trust > Access > Applications > Add an application >
   Self-hosted, con el dominio `<nombre>.pages.dev`, y una política "Allow" con los correos de los jefes. Reciben un código por correo.
   El plan gratuito de Zero Trust puede pedir una tarjeta al activarlo.
5. Cuando termine la revisión: borrar el proyecto de Pages o desactivar el acceso.

## Reclutamiento: formulario público

El administrador crea formularios en **Reclutamiento** (tipo, modalidad, títulos, preguntas, enlace de Google Calendar) y los publica.
Cada uno tiene un enlace público `/postular/<nombre>` que se abre sin iniciar sesión.

Flujo: la persona envía el formulario y solo ve un agradecimiento (no se le ofrece agenda). El administrador revisa la
postulación en la plataforma (o recibe el aviso por correo) y, si le interesa el perfil, pulsa **Enviar invitación a entrevista**:
se registra la invitación y se encola el correo con el enlace de Google Calendar. Mientras no exista el servicio de correo,
ese mismo panel ofrece **Escribirle desde mi correo**, que abre un mensaje ya redactado con el enlace.

- **Importante con Cloudflare Access:** un sitio protegido con Access pide correo a todo el que entre, así que los candidatos
  no podrían abrir el formulario. En producción la protección es el inicio de sesión de la propia app; Access solo sirve para
  la versión de demostración que ven los jefes.
- En la demostración, el formulario público y las postulaciones viven en el mismo navegador, así que se puede probar de punta a punta.
- Pendiente para producción: protección contra envíos automáticos (Cloudflare Turnstile; hoy solo hay un campo señuelo),
  correos reales al administrador y a la persona (cola `avisos_pendientes`), y validar las respuestas también en el servidor.

## Pagos

El administrador lleva el control mensual en **Pagos**: un registro por persona y por mes (monto base, bono con su concepto,
total, moneda, estado pendiente o pagado, fecha) más la **factura** y, opcionalmente, el **comprobante de retención** (PDF o imagen, 5 MB).

- **Preparar mes** crea un pago pendiente por persona activa con el monto del mes anterior (o su compensación mensual).
- Cada persona ve en **Mis pagos** solo lo que ya está marcado como pagado y descarga sus documentos con su sesión.
- **Enviar aviso** (individual o a todos) registra el correo estándar al **correo corporativo**. El correo NO lleva archivos:
  remite a Mis pagos. Mientras no exista el servicio de correo, cada pago ofrece "escribirle desde mi correo" con el mensaje redactado.
- Cada alta o cambio de un pago queda en la tabla de auditoría (en el servidor real). Bucket privado `pagos` (ver el SQL).
- Límites actuales: no calcula pagos por horas (el monto se escribe a mano) ni genera facturas o retenciones; las retenciones
  y facturas son un tema tributario: conviene validarlo con quien lleve la contabilidad.

## Seguridad, legal y velocidad: estado (auditoría del 19 nov)

Ya aplicado: cabeceras CSP, HSTS y Permissions-Policy (`portal/public/_headers`, probadas sin violaciones), la app falla cerrado
sin servidor, errores técnicos genéricos para el usuario, índices en el SQL, pantallas cargadas por ruta, logo en WebP
(los originales están en `portal/marca/`), fuentes precargadas, política de privacidad en borrador (`/privacidad`) y
consentimiento guardado en cada postulación (hora del servidor y versión).

Pendiente antes de usar datos reales:
- Ejecutar el SQL en Supabase y probar la seguridad por fila con dos cuentas reales.
- Revisión legal de la política de privacidad (hay textos entre corchetes) y de la política de vacaciones (ley laboral aplicable).
- Cloudflare Turnstile en el formulario público y límite de 5 MB / tipos permitidos en el bucket `postulaciones`.
- Respaldos (plan Pro de Supabase) y probar una restauración. Región de Supabase cercana (São Paulo o EE. UU. Este).
- Plazos de conservación de datos y borrado de postulaciones antiguas.
- Medir con PageSpeed cuando exista una URL pública; no se ha medido LCP ni INP.

## Fuente Cooper Hewitt

Ya incluida en `portal/public/fonts/` (Book y Bold, del paquete `@fontsource/cooper-hewitt`),
con su licencia SIL OFL 1.1 (`LICENCIA-OFL.txt`). Títulos en mayúsculas y negrita; párrafos en minúsculas.

## Pendiente

- Probar contra un Supabase real (la capa `portal/src/lib/supabaseApi.ts` aún no se ha ejecutado).
- Avisos por correo al administrador cuando se editan preferencias (la cola `avisos_pendientes` ya se llena).
- Notificaciones a Cindy y Dubraska: desactivadas a pedido de Adrián; cuentas aún no creadas.
- Exportación a PDF (hoy solo CSV para Excel).
