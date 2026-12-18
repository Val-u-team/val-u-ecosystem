// Generador HTML corporativo de Val-u para copiar correos con diseño enriquecido
// (logo centrado en la cabecera superior, franja azul/amarilla y texto limpio).

function escaparHtml(texto: string): string {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function enlazarHttps(textoEscapado: string): string {
  return textoEscapado.replace(
    /https:\/\/[^\s<>"']+/g,
    (url) => `<a href="${url}" target="_blank" rel="noreferrer" style="color:#05539a;text-decoration:underline;word-break:break-all;">${url}</a>`,
  )
}

export function construirCorreoHtmlValu(asunto: string, cuerpo: string, origen = window.location.origin): string {
  const logoUrl = `${origen.replace(/\/+$/, '')}/icono-192.png`
  const parrafos = cuerpo
    .replace(/\r\n/g, '\n')
    .trim()
    .split(/\n{2,}/)
    .map((bloque) => {
      const html = enlazarHttps(escaparHtml(bloque)).replace(/\n/g, '<br />')
      return `<p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:#14263a;">${html}</p>`
    })
    .join('\n')

  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f3f6fa;padding:24px 12px;font-family:'Segoe UI',Arial,sans-serif;color:#14263a;">
  <tr>
    <td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #d9e2ec;">
        <tr>
          <td style="background-color:#05539a;height:8px;font-size:0;line-height:0;">&nbsp;</td>
        </tr>
        <tr>
          <td style="background-color:#fcc114;height:4px;font-size:0;line-height:0;">&nbsp;</td>
        </tr>
        <tr>
          <td align="center" style="padding:28px 24px 14px 24px;">
            <img src="${escaparHtml(logoUrl)}" alt="Val-u" width="88" height="88" style="display:block;margin:0 auto;border:0;" />
          </td>
        </tr>
        <tr>
          <td style="padding:4px 32px 26px 32px;">
            <h1 style="margin:0 0 18px 0;font-size:18px;line-height:1.3;color:#05539a;text-transform:uppercase;text-align:center;letter-spacing:0.4px;">
              ${escaparHtml(asunto)}
            </h1>
            ${parrafos}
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
</table>`
}

export async function copiarCorreoConDiseno(asunto: string, cuerpo: string): Promise<'html' | 'texto'> {
  const textoPlano = `Asunto: ${asunto}\n\n${cuerpo}`
  const html = construirCorreoHtmlValu(asunto, cuerpo)

  if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([textoPlano], { type: 'text/plain' }),
        }),
      ])
      return 'html'
    } catch {
      // Si el navegador bloquea text/html, caemos limpiamente a texto plano.
    }
  }
  await navigator.clipboard.writeText(textoPlano)
  return 'texto'
}
