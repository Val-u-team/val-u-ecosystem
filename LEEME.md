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
2. Ejecutar `esquema_base_de_datos.sql` en el editor SQL y crear el bucket privado `documentos` (cédulas y fotos de perfil) (con sus políticas, que están comentadas al final del archivo).
3. Crear el primer administrador a mano: usuario en Authentication y una fila en `empleados` con `rol = 'admin'`.
4. Desplegar la función `crear-empleado` y configurar el correo SMTP (por ejemplo Resend) con `myval-u.com`.
5. Copiar `portal/.env.example` a `portal/.env` con la URL y la clave anónima del proyecto.
6. Publicar `portal/` en Cloudflare Pages (`npm run build`, carpeta `dist`) en `directorio.myval-u.com`.

## Publicar la demostración en Cloudflare Pages

El proyecto ya incluye lo necesario en `portal/public/`: `_redirects` (para que las rutas como `/perfil` funcionen al recargar),
`_headers` (seguridad y sin indexación) y `robots.txt`. No lleva franja de "prototipo confidencial".

1. Crear la cuenta en https://dash.cloudflare.com/sign-up (la crea la persona dueña; yo no puedo crear cuentas).
2. Compilar: `cd portal && npm install && npm run build` (la carpeta resultante es `portal/dist`).
3. En Cloudflare: Workers & Pages > Create > Pages > Upload assets. Poner un nombre al proyecto y arrastrar la carpeta `portal/dist`.
   Quedará en `https://<nombre>.pages.dev`. Para actualizar, repetir el paso 2 y subir de nuevo.
4. Restringir quién entra (recomendado antes de compartir el enlace): Zero Trust > Access > Applications > Add an application >
   Self-hosted, con el dominio `<nombre>.pages.dev`, y una política "Allow" con los correos de los jefes. Reciben un código por correo.
   El plan gratuito de Zero Trust puede pedir una tarjeta al activarlo.
5. Cuando termine la revisión: borrar el proyecto de Pages o desactivar el acceso.

## Fuente Cooper Hewitt

Ya incluida en `portal/public/fonts/` (Book y Bold, del paquete `@fontsource/cooper-hewitt`),
con su licencia SIL OFL 1.1 (`LICENCIA-OFL.txt`). Títulos en mayúsculas y negrita; párrafos en minúsculas.

## Pendiente

- Probar contra un Supabase real (la capa `portal/src/lib/supabaseApi.ts` aún no se ha ejecutado).
- Avisos por correo al administrador cuando se editan preferencias (la cola `avisos_pendientes` ya se llena).
- Notificaciones a Cindy y Dubraska: desactivadas a pedido de Adrián; cuentas aún no creadas.
- Exportación a PDF (hoy solo CSV para Excel).
