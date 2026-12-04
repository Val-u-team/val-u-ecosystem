import { CONTACTO_PRIVACIDAD, VERSION_PRIVACIDAD } from '../lib/privacidad'

// Página pública. Es un BORRADOR: debe revisarla un abogado antes de publicarse como definitiva.
export default function Privacidad() {
  return (
    <>
      <header className="barra">
        <div className="barra-interior">
          <img src="/logo-blanco.webp" alt="Val-u" />
        </div>
      </header>
      <main className="pagina" style={{ maxWidth: 800 }}>
        <div className="tarjeta">
          <h1>Política de privacidad</h1>
          <p className="nota-amarilla">
            Borrador pendiente de revisión legal. Los textos entre corchetes [ ] están por completar.
            Versión: {VERSION_PRIVACIDAD}.
          </p>

          <h2>1. Quién es responsable</h2>
          <p>
            Val-u [razón social, RIF y domicilio] es responsable de los datos que se recogen en este portal.
            Puedes escribirnos a <a href={`mailto:${CONTACTO_PRIVACIDAD}`}>{CONTACTO_PRIVACIDAD}</a>.
          </p>

          <h2>2. Qué datos recogemos</h2>
          <p><strong>De las personas del equipo:</strong></p>
          <ul>
            <li>Identificación: nombres, apellidos, CI, RIF, fecha de nacimiento y fotografías (de tu cédula, de tu RIF y de perfil).</li>
            <li>Contacto: correo personal y corporativo, teléfono, país y ciudad.</li>
            <li>Laborales: cargo, fecha de ingreso, supervisor y solicitudes de vacaciones.</li>
            <li>Pago: datos de la cuenta bancaria principal y, si se proporciona, otro método de pago.</li>
            <li>Compensación: salario y otros conceptos, que solo ve la administración.</li>
            <li>Un cuestionario de preferencias laborales y personales para conocernos mejor como equipo.</li>
          </ul>
          <p><strong>De las personas que se postulan a una vacante:</strong> las respuestas del formulario, tu currículo, tu foto si la envías y los datos de contacto que escribas.</p>

          <h2>3. Para qué los usamos</h2>
          <ul>
            <li>Gestión administrativa, legal y de pagos de la relación con el equipo.</li>
            <li>Planificación de vacaciones y trabajo en equipo.</li>
            <li>Procesos de selección de personal: revisar tu perfil y, si nos interesa, invitarte a una entrevista.</li>
          </ul>
          <p>No vendemos tus datos ni los usamos para publicidad.</p>

          <h2>4. Quién puede verlos</h2>
          <ul>
            <li>Cada persona ve sus propios datos, salvo la compensación.</li>
            <li>La administración de Val-u ve la información del equipo y las postulaciones.</li>
            <li>Tu supervisor ve tu nombre, cargo, teléfono y correo corporativo, y tus solicitudes de vacaciones.</li>
          </ul>

          <h2>5. Con quién los compartimos</h2>
          <p>Usamos proveedores que almacenan o procesan datos por nuestra cuenta:</p>
          <ul>
            <li>Supabase: base de datos, inicio de sesión y almacenamiento de archivos.</li>
            <li>Cloudflare: alojamiento y protección del sitio.</li>
            <li>[Servicio de correo por definir]: envío de avisos e invitaciones.</li>
            <li>Google Calendar: solo cuando te invitamos a agendar una entrevista, para que elijas día y hora.</li>
          </ul>
          <p>[Indicar los países donde se almacenan los datos y las garantías aplicables, si corresponde.]</p>

          <h2>6. Cuánto tiempo los conservamos</h2>
          <ul>
            <li>Equipo: durante la relación y el plazo posterior que exija la normativa aplicable [definir plazo].</li>
            <li>Postulaciones: [definir plazo, por ejemplo 12 meses] después de cerrado el proceso; luego se eliminan.</li>
          </ul>

          <h2>7. Tus derechos</h2>
          <p>
            Puedes pedir acceder a tus datos, corregirlos, solicitar su eliminación cuando proceda y retirar tu consentimiento.
            Si eres parte del equipo, puedes pedir correcciones desde tu perfil con una solicitud de cambio.
            Para cualquier otra petición, escríbenos a <a href={`mailto:${CONTACTO_PRIVACIDAD}`}>{CONTACTO_PRIVACIDAD}</a>.
          </p>

          <h2>8. Cómo los protegemos</h2>
          <p>
            El acceso requiere inicio de sesión, cada persona solo ve lo que su rol permite, los documentos se guardan en
            almacenamiento privado y las conexiones van cifradas. Ningún sistema es infalible, por eso limitamos quién accede y
            revisamos los accesos.
          </p>

          <h2>9. Cambios a esta política</h2>
          <p>Si cambiamos este texto, actualizaremos la versión y la fecha que aparecen arriba.</p>
        </div>
      </main>
    </>
  )
}
