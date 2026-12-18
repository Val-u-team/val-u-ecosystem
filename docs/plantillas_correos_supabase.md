# Plantillas de correos de Supabase Auth — Val-u

Todas estas plantillas están en español y muestran el **logo de Val-u centrado en la parte superior** usando `{{ .SiteURL }}/icono-192.png` (así funciona automáticamente tanto en el enlace de pruebas como luego en `https://ecosystem.myval-u.com`).

> **Dónde pegarlas:** En Supabase → **Authentication → Emails → Templates**, selecciona cada plantilla, reemplaza **Subject** y **Message (Body)** y guarda con **Save**.  
> Verifica que en **Authentication → URL Configuration** el **Site URL** no tenga `/` al final.

---

## 1. Reset Password (Recuperar contraseña)

**Subject:**
```text
Restablece tu contraseña — Ecosystem Val-u
```

**Body (HTML):**
```html
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin:0;padding:0;background-color:#f3f6fa;font-family:'Segoe UI',Arial,sans-serif;color:#14263a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f3f6fa;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #d9e2ec;">
          <tr><td style="background-color:#05539a;height:8px;font-size:0;line-height:0;">&nbsp;</td></tr>
          <tr><td style="background-color:#fcc114;height:4px;font-size:0;line-height:0;">&nbsp;</td></tr>
          <tr>
            <td align="center" style="padding:28px 24px 12px 24px;">
              <img src="{{ .SiteURL }}/icono-192.png" alt="Val-u" width="88" height="88" style="display:block;margin:0 auto;border:0;outline:none;text-decoration:none;" />
            </td>
          </tr>
          <tr>
            <td style="padding:8px 32px 28px 32px;">
              <h1 style="margin:0 0 14px 0;font-size:20px;line-height:1.3;color:#05539a;text-transform:uppercase;text-align:center;letter-spacing:0.5px;">
                RESTABLECE TU CONTRASEÑA
              </h1>
              <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:#14263a;">Hola,</p>
              <p style="margin:0 0 22px 0;font-size:15px;line-height:1.6;color:#14263a;">
                recibimos una solicitud para cambiar tu contraseña en el <strong>Directorio de Empleados de Val-u</strong>. Haz clic en el siguiente botón para crear una nueva clave:
              </p>
              <table role="presentation" cellspacing="0" cellpadding="0" align="center" style="margin:0 auto 24px auto;">
                <tr>
                  <td align="center" style="border-radius:999px;background-color:#05539a;">
                    <a href="{{ .ConfirmationURL }}" target="_blank" style="display:inline-block;padding:13px 28px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:999px;">
                      Crear nueva contraseña
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 12px 0;font-size:13px;line-height:1.5;color:#52657a;">
                Por seguridad, este enlace es de un solo uso y caduca automáticamente. Si no solicitaste este cambio, puedes ignorar este correo.
              </p>
              <p style="margin:0;font-size:12px;line-height:1.5;color:#52657a;word-break:break-all;">
                Si el botón no abre, copia y pega este enlace:<br />
                <a href="{{ .ConfirmationURL }}" style="color:#05539a;">{{ .ConfirmationURL }}</a>
              </p>
            </td>
          </tr>
          <tr>
            <td align="center" style="background-color:#f8fbff;padding:16px 24px;border-top:1px solid #d9e2ec;font-size:12px;color:#52657a;">
              <strong>Ecosystem Val-u</strong> · Portal del Equipo
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
```

---

## 2. Invite User (Invitación a nuevo empleado)

**Subject:**
```text
¡Bienvenido/a a Val-u! Activa tu acceso al Directorio
```

**Body (HTML):**
```html
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin:0;padding:0;background-color:#f3f6fa;font-family:'Segoe UI',Arial,sans-serif;color:#14263a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f3f6fa;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #d9e2ec;">
          <tr><td style="background-color:#05539a;height:8px;font-size:0;line-height:0;">&nbsp;</td></tr>
          <tr><td style="background-color:#fcc114;height:4px;font-size:0;line-height:0;">&nbsp;</td></tr>
          <tr>
            <td align="center" style="padding:28px 24px 12px 24px;">
              <img src="{{ .SiteURL }}/icono-192.png" alt="Val-u" width="88" height="88" style="display:block;margin:0 auto;border:0;outline:none;text-decoration:none;" />
            </td>
          </tr>
          <tr>
            <td style="padding:8px 32px 28px 32px;">
              <h1 style="margin:0 0 14px 0;font-size:20px;line-height:1.3;color:#05539a;text-transform:uppercase;text-align:center;letter-spacing:0.5px;">
                ¡BIENVENIDO/A A VAL-U!
              </h1>
              <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:#14263a;">Hola,</p>
              <p style="margin:0 0 22px 0;font-size:15px;line-height:1.6;color:#14263a;">
                ya tienes tu acceso listo al <strong>Directorio de Empleados de Val-u</strong>. Haz clic en el botón para crear tu contraseña y completar tu perfil inicial:
              </p>
              <table role="presentation" cellspacing="0" cellpadding="0" align="center" style="margin:0 auto 24px auto;">
                <tr>
                  <td align="center" style="border-radius:999px;background-color:#05539a;">
                    <a href="{{ .ConfirmationURL }}" target="_blank" style="display:inline-block;padding:13px 28px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:999px;">
                      Activar mi cuenta
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin:0;font-size:12px;line-height:1.5;color:#52657a;word-break:break-all;">
                Si el botón no abre, copia y pega este enlace:<br />
                <a href="{{ .ConfirmationURL }}" style="color:#05539a;">{{ .ConfirmationURL }}</a>
              </p>
            </td>
          </tr>
          <tr>
            <td align="center" style="background-color:#f8fbff;padding:16px 24px;border-top:1px solid #d9e2ec;font-size:12px;color:#52657a;">
              <strong>Ecosystem Val-u</strong> · Portal del Equipo
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
```

---

## 3. Confirm Signup (Confirmar registro)

**Subject:**
```text
Confirma tu correo — Ecosystem Val-u
```

**Body (HTML):**
```html
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin:0;padding:0;background-color:#f3f6fa;font-family:'Segoe UI',Arial,sans-serif;color:#14263a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f3f6fa;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #d9e2ec;">
          <tr><td style="background-color:#05539a;height:8px;font-size:0;line-height:0;">&nbsp;</td></tr>
          <tr><td style="background-color:#fcc114;height:4px;font-size:0;line-height:0;">&nbsp;</td></tr>
          <tr>
            <td align="center" style="padding:28px 24px 12px 24px;">
              <img src="{{ .SiteURL }}/icono-192.png" alt="Val-u" width="88" height="88" style="display:block;margin:0 auto;border:0;outline:none;text-decoration:none;" />
            </td>
          </tr>
          <tr>
            <td style="padding:8px 32px 28px 32px;">
              <h1 style="margin:0 0 14px 0;font-size:20px;line-height:1.3;color:#05539a;text-transform:uppercase;text-align:center;letter-spacing:0.5px;">
                CONFIRMA TU CORREO
              </h1>
              <p style="margin:0 0 22px 0;font-size:15px;line-height:1.6;color:#14263a;">
                Confirma tu dirección de correo para completar el acceso al <strong>Directorio de Empleados de Val-u</strong>:
              </p>
              <table role="presentation" cellspacing="0" cellpadding="0" align="center" style="margin:0 auto 24px auto;">
                <tr>
                  <td align="center" style="border-radius:999px;background-color:#05539a;">
                    <a href="{{ .ConfirmationURL }}" target="_blank" style="display:inline-block;padding:13px 28px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:999px;">
                      Confirmar correo
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin:0;font-size:12px;line-height:1.5;color:#52657a;word-break:break-all;">
                Si el botón no abre, copia y pega este enlace:<br />
                <a href="{{ .ConfirmationURL }}" style="color:#05539a;">{{ .ConfirmationURL }}</a>
              </p>
            </td>
          </tr>
          <tr>
            <td align="center" style="background-color:#f8fbff;padding:16px 24px;border-top:1px solid #d9e2ec;font-size:12px;color:#52657a;">
              <strong>Ecosystem Val-u</strong> · Portal del Equipo
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
```

---

## 4. Magic Link (Enlace de acceso)

**Subject:**
```text
Tu enlace de acceso — Ecosystem Val-u
```

**Body (HTML):**
```html
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin:0;padding:0;background-color:#f3f6fa;font-family:'Segoe UI',Arial,sans-serif;color:#14263a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f3f6fa;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #d9e2ec;">
          <tr><td style="background-color:#05539a;height:8px;font-size:0;line-height:0;">&nbsp;</td></tr>
          <tr><td style="background-color:#fcc114;height:4px;font-size:0;line-height:0;">&nbsp;</td></tr>
          <tr>
            <td align="center" style="padding:28px 24px 12px 24px;">
              <img src="{{ .SiteURL }}/icono-192.png" alt="Val-u" width="88" height="88" style="display:block;margin:0 auto;border:0;outline:none;text-decoration:none;" />
            </td>
          </tr>
          <tr>
            <td style="padding:8px 32px 28px 32px;">
              <h1 style="margin:0 0 14px 0;font-size:20px;line-height:1.3;color:#05539a;text-transform:uppercase;text-align:center;letter-spacing:0.5px;">
                ENLACE DE ACCESO
              </h1>
              <p style="margin:0 0 22px 0;font-size:15px;line-height:1.6;color:#14263a;">
                Usa el siguiente botón para entrar de forma segura al <strong>Directorio de Empleados de Val-u</strong>:
              </p>
              <table role="presentation" cellspacing="0" cellpadding="0" align="center" style="margin:0 auto 24px auto;">
                <tr>
                  <td align="center" style="border-radius:999px;background-color:#05539a;">
                    <a href="{{ .ConfirmationURL }}" target="_blank" style="display:inline-block;padding:13px 28px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:999px;">
                      Entrar al portal
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin:0;font-size:12px;line-height:1.5;color:#52657a;word-break:break-all;">
                Si el botón no abre, copia y pega este enlace:<br />
                <a href="{{ .ConfirmationURL }}" style="color:#05539a;">{{ .ConfirmationURL }}</a>
              </p>
            </td>
          </tr>
          <tr>
            <td align="center" style="background-color:#f8fbff;padding:16px 24px;border-top:1px solid #d9e2ec;font-size:12px;color:#52657a;">
              <strong>Ecosystem Val-u</strong> · Portal del Equipo
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
```

---

## 5. Change Email Address (Confirmar cambio de correo)

**Subject:**
```text
Confirma tu nuevo correo — Ecosystem Val-u
```

**Body (HTML):**
```html
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin:0;padding:0;background-color:#f3f6fa;font-family:'Segoe UI',Arial,sans-serif;color:#14263a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f3f6fa;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #d9e2ec;">
          <tr><td style="background-color:#05539a;height:8px;font-size:0;line-height:0;">&nbsp;</td></tr>
          <tr><td style="background-color:#fcc114;height:4px;font-size:0;line-height:0;">&nbsp;</td></tr>
          <tr>
            <td align="center" style="padding:28px 24px 12px 24px;">
              <img src="{{ .SiteURL }}/icono-192.png" alt="Val-u" width="88" height="88" style="display:block;margin:0 auto;border:0;outline:none;text-decoration:none;" />
            </td>
          </tr>
          <tr>
            <td style="padding:8px 32px 28px 32px;">
              <h1 style="margin:0 0 14px 0;font-size:20px;line-height:1.3;color:#05539a;text-transform:uppercase;text-align:center;letter-spacing:0.5px;">
                CONFIRMA TU NUEVO CORREO
              </h1>
              <p style="margin:0 0 22px 0;font-size:15px;line-height:1.6;color:#14263a;">
                Recibimos una solicitud para actualizar tu dirección de correo en el <strong>Directorio de Empleados de Val-u</strong>. Confirma el cambio con el siguiente botón:
              </p>
              <table role="presentation" cellspacing="0" cellpadding="0" align="center" style="margin:0 auto 24px auto;">
                <tr>
                  <td align="center" style="border-radius:999px;background-color:#05539a;">
                    <a href="{{ .ConfirmationURL }}" target="_blank" style="display:inline-block;padding:13px 28px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:999px;">
                      Confirmar cambio de correo
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin:0;font-size:12px;line-height:1.5;color:#52657a;word-break:break-all;">
                Si el botón no abre, copia y pega este enlace:<br />
                <a href="{{ .ConfirmationURL }}" style="color:#05539a;">{{ .ConfirmationURL }}</a>
              </p>
            </td>
          </tr>
          <tr>
            <td align="center" style="background-color:#f8fbff;padding:16px 24px;border-top:1px solid #d9e2ec;font-size:12px;color:#52657a;">
              <strong>Ecosystem Val-u</strong> · Portal del Equipo
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
```

---

## 6. Reauthentication (Código de verificación)

**Subject:**
```text
Tu código de verificación — Ecosystem Val-u
```

**Body (HTML):**
```html
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin:0;padding:0;background-color:#f3f6fa;font-family:'Segoe UI',Arial,sans-serif;color:#14263a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f3f6fa;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #d9e2ec;">
          <tr><td style="background-color:#05539a;height:8px;font-size:0;line-height:0;">&nbsp;</td></tr>
          <tr><td style="background-color:#fcc114;height:4px;font-size:0;line-height:0;">&nbsp;</td></tr>
          <tr>
            <td align="center" style="padding:28px 24px 12px 24px;">
              <img src="{{ .SiteURL }}/icono-192.png" alt="Val-u" width="88" height="88" style="display:block;margin:0 auto;border:0;outline:none;text-decoration:none;" />
            </td>
          </tr>
          <tr>
            <td style="padding:8px 32px 28px 32px;">
              <h1 style="margin:0 0 14px 0;font-size:20px;line-height:1.3;color:#05539a;text-transform:uppercase;text-align:center;letter-spacing:0.5px;">
                CÓDIGO DE VERIFICACIÓN
              </h1>
              <p style="margin:0 0 18px 0;font-size:15px;line-height:1.6;color:#14263a;">
                Usa este código para confirmar tu identidad en el <strong>Directorio de Empleados de Val-u</strong>:
              </p>
              <div style="text-align:center;margin:0 0 20px 0;padding:14px;background-color:#f3f6fa;border-radius:10px;border:1px solid #d9e2ec;font-size:26px;font-weight:700;letter-spacing:6px;color:#05539a;">
                {{ .Token }}
              </div>
              <p style="margin:0;font-size:13px;line-height:1.5;color:#52657a;">
                Si no solicitaste este código, puedes ignorar este correo.
              </p>
            </td>
          </tr>
          <tr>
            <td align="center" style="background-color:#f8fbff;padding:16px 24px;border-top:1px solid #d9e2ec;font-size:12px;color:#52657a;">
              <strong>Ecosystem Val-u</strong> · Portal del Equipo
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
```
