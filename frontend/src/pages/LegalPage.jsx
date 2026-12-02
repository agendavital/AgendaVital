import { Link, useLocation } from "react-router-dom";
import { ROUTES } from "../constants/routes";
import "../styles/legal.css";

const pages = {
  [ROUTES.privacy]: {
    eyebrow: "Privacidad y datos personales",
    title: "Política de privacidad",
    intro:
      "Este aviso explica qué información puede tratar AgendaVital en su entorno de demostración y con qué propósito. La identidad y los canales del responsable institucional aún están pendientes; este texto no habilita el uso de datos reales.",
    updated: "Revisión de contenido: 2 de diciembre de 2026 · Pendiente de validación institucional",
    notice: "Usa solo datos ficticios. No ingreses información real, médica o sensible.",
    sections: [
      {
        id: "cookies",
        title: "Cookies de sesión y seguridad",
        body: (
          <>
          <p>Las cookies permiten conservar la sesión y aplicar controles de seguridad. AgendaVital usa dos cookies propias para autenticación y protección CSRF. En esta versión no se usan cookies propias de publicidad ni analítica.</p>
            <div className="legal-table-wrap">
              <table className="legal-table">
                <thead><tr><th>Cookie</th><th>Uso</th><th>Duración</th><th>Acceso del navegador</th></tr></thead>
                <tbody>
                  <tr><td><code>agenda_vital_session</code></td><td>Mantener la sesión autenticada.</td><td>Hasta 1 hora.</td><td>HttpOnly; JavaScript no puede leerla.</td></tr>
                  <tr><td><code>agenda_vital_csrf</code></td><td>Ayudar a validar solicitudes que modifican información.</td><td>Hasta 1 hora.</td><td>Accesible al cliente para enviarla en la cabecera CSRF.</td></tr>
                </tbody>
              </table>
            </div>
            <p>Ambas usan <code>SameSite=Lax</code> y vencen en una hora. La cookie de sesión es <code>HttpOnly</code> y se limita a <code>/api</code>; la cookie CSRF es accesible al navegador para enviarla en la cabecera de seguridad. En producción, ambas se marcan <code>Secure</code>. Cerrar sesión borra las cookies del navegador; borrar cookies manualmente también termina el acceso desde ese navegador.</p>
            <p>Google Identity Services y reCAPTCHA cargan servicios externos cuando se utilizan. Sus proveedores pueden tratar información técnica conforme a sus propias políticas.</p>
          </>
        ),
      },
      {
        id: "responsable",
        title: "Responsable y contacto",
        body: <p>Aún deben definirse la persona o entidad responsable del tratamiento, su identificación, dirección, correo o teléfono de contacto y el procedimiento para atender solicitudes sobre datos personales. Estos datos deben completarse y validarse antes de cualquier uso institucional con información real.</p>,
      },
      {
        id: "informacion",
        title: "Información que puede tratarse",
        body: (
          <ul>
            <li><strong>Acceso a la cuenta:</strong> correo, contraseña y datos de usuario asociados al rol. La contraseña no se almacena en texto legible.</li>
            <li><strong>Recuperación de acceso:</strong> correo y un enlace temporal que vence a los 15 minutos y se acepta una sola vez.</li>
            <li><strong>Inicio con Google y reCAPTCHA:</strong> datos de autenticación o señales técnicas que se procesan cuando se usan esos servicios.</li>
            <li><strong>Gestión de procesos:</strong> datos de cuenta, organización, candidatos, solicitudes de examen, citas, estados de evaluaciones y metadatos de documentos. Los archivos autorizados se guardan en el almacenamiento del servidor.</li>
            <li><strong>Datos de salud:</strong> algunos datos que el sistema permite registrar pueden ser sensibles. En este entorno de demostración no deben cargarse datos reales de salud ni documentos reales.</li>
          </ul>
        ),
      },
      {
        id: "finalidades",
        title: "Finalidades y funcionamiento de la demostración",
        body: (
          <>
            <p>Los datos de cuenta se usan para autenticar, aplicar permisos por rol y organización, mantener la sesión y recuperar el acceso. Los correos de recuperación se envían mediante Resend; los recordatorios de citas usan el servicio de correo configurado por la instalación. Google Identity Services y reCAPTCHA intervienen solo en sus respectivos flujos.</p>
            <p>El sitio público permite consultar información de AgendaVital, ir al inicio de sesión y visitar el repositorio. No contiene formulario de contacto ni solicitud comercial.</p>
          </>
        ),
      },
      {
        id: "conservacion",
        title: "Conservación y seguridad",
        body: <p>La sesión y las cookies de seguridad vencen en una hora. Los enlaces de recuperación vencen a los 15 minutos y se aceptan una sola vez. El acceso a los módulos requiere autenticación y permisos. La aplicación almacena archivos de proceso en el servidor, pero los plazos de conservación y el procedimiento de eliminación de los demás registros todavía deben ser definidos por el responsable institucional.</p>,
      },
      {
        id: "derechos",
        title: "Consultas y solicitudes sobre tus datos",
        body: <p>El canal y el procedimiento para solicitar consulta, actualización, corrección o supresión aún no están definidos. No ingreses datos reales en esta versión; antes de un uso institucional deben publicarse los datos de contacto del responsable y el proceso para atender estas solicitudes.</p>,
      },
      {
        id: "terceros",
        title: "Servicios de terceros",
        body: <p>Google Identity Services y reCAPTCHA reciben información cuando se utilizan sus funciones. Resend procesa los mensajes de recuperación de acceso, y el servidor de correo configurado puede entregar recordatorios de citas. El tratamiento de esos proveedores se rige también por sus condiciones y políticas. <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">Política de privacidad de Google</a> · <a href="https://resend.com/legal/privacy-policy" target="_blank" rel="noreferrer">Política de privacidad de Resend</a>.</p>,
      },
      {
        id: "marco-referencial",
        title: "Referencias sobre datos personales",
        body: <p>En Colombia, la Ley 1581 de 2012 clasifica los datos relativos a la salud como sensibles. La SIC explica que al recolectar datos personales de salud debe informarse claramente su finalidad. Estas referencias no certifican el cumplimiento de AgendaVital: la política final debe revisarse y aprobarse con el responsable del tratamiento. <a href="https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=49981" target="_blank" rel="noreferrer">Ley 1581 de 2012 · Función Pública</a> · <a href="https://sedeelectronica.sic.gov.co/publicaciones/boletin-juridico/concepto/tratamiento-de-datos-sensibles-relativos-la-salud" target="_blank" rel="noreferrer">Orientación SIC sobre datos sensibles de salud</a>.</p>,
      },
    ],
  },
  [ROUTES.terms]: {
    eyebrow: "Uso claro y seguro",
    title: "Términos de uso",
    intro:
      "Estas condiciones describen el uso permitido de AgendaVital en su entorno de demostración. La prestación institucional, el responsable del servicio y las condiciones definitivas aún requieren definición y validación.",
    updated: "Revisión de contenido: 2 de diciembre de 2026 · Pendiente de validación institucional",
    notice: "AgendaVital es una herramienta administrativa; no ofrece atención clínica ni permite usar información real en este entorno de demostración.",
    sections: [
      {
        id: "alcance",
        title: "Alcance del servicio",
        body: <p>AgendaVital es una aplicación web para coordinar procesos de salud ocupacional, incluida la gestión de candidatos, solicitudes de examen, citas, documentos, resultados y reportes operativos. El sitio permite recorrer las funciones habilitadas con cuentas autorizadas; el entorno de demostración puede contener datos ficticios.</p>,
      },
      {
        id: "cuentas",
        title: "Cuentas y acceso",
        body: <p>El acceso requiere una cuenta habilitada. Cada usuario debe proteger sus credenciales, cerrar la sesión en dispositivos compartidos y utilizar solo las funciones de su rol. Antes de una operación institucional deberán definirse quién administra las cuentas y cómo se asignan, revisan y retiran los permisos.</p>,
      },
      {
        id: "uso-aceptable",
        title: "Uso aceptable",
        body: (
          <ul>
            <li>Usar la plataforma solo para fines autorizados y conforme a las instrucciones de la organización.</li>
            <li>No intentar acceder a cuentas, módulos o información que no correspondan al rol asignado.</li>
            <li>No cargar información real, médica, personal o sensible en el entorno de demostración.</li>
            <li>No interferir con la seguridad, disponibilidad o funcionamiento de la aplicación.</li>
          </ul>
        ),
      },
      {
        id: "datos",
        title: "Información y confidencialidad",
        body: <p>En esta versión solo deben usarse datos ficticios. La existencia de un formulario, módulo o permiso no autoriza el tratamiento de datos personales reales. Una implementación institucional requiere definir responsable, finalidades, autorizaciones, conservación, seguridad y atención de solicitudes antes de habilitar esos datos.</p>,
      },
      {
        id: "salud",
        title: "Sin diagnóstico ni atención médica",
        body: <p>La aplicación es una herramienta de gestión. No brinda diagnósticos, recomendaciones médicas ni atención de urgencias. Las decisiones clínicas corresponden a profesionales habilitados y deben tomarse por los canales asistenciales adecuados.</p>,
      },
      {
        id: "disponibilidad",
        title: "Disponibilidad y cambios",
        body: <p>Las funciones y contenidos pueden cambiar y pueden presentarse interrupciones. Este entorno no ofrece compromisos de disponibilidad ni soporte de producción. Las condiciones del servicio, el canal de soporte y los niveles de disponibilidad deberán definirse antes de su puesta en operación institucional.</p>,
      },
    ],
  },
};

const legalLinks = [
  { to: ROUTES.privacy, label: "Privacidad" },
  { to: ROUTES.terms, label: "Términos" },
];

export default function LegalPage() {
  const { pathname } = useLocation();
  const page = pages[pathname] ?? pages[ROUTES.privacy];

  return (
    <main className="legal-page">
      <header className="legal-topbar">
        <Link to="/" className="legal-brand" aria-label="AgendaVital, volver al inicio">
          Agenda<span>Vital</span>
        </Link>
        <nav aria-label="Documentos legales" className="legal-top-links">
          {legalLinks.map((item) => (
            <Link key={item.to} to={item.to} aria-current={pathname === item.to ? "page" : undefined}>
              {item.label}
            </Link>
          ))}
          <Link className="legal-login" to={ROUTES.login}>Iniciar sesión</Link>
        </nav>
      </header>

      <section className="legal-hero">
        <div className="legal-hero-content">
          <Link to="/" className="legal-back">← Volver al inicio</Link>
          <p className="legal-eyebrow">{page.eyebrow}</p>
          <h1>{page.title}</h1>
          <p className="legal-intro">{page.intro}</p>
          <span className="legal-updated">{page.updated}</span>
        </div>
      </section>

      <div className="legal-layout">
        <aside className="legal-toc" aria-label="Contenido de la página">
          <p>En esta página</p>
          {page.sections.map((section, index) => (
            <a key={section.id} href={`#${section.id}`}>
              <span>{String(index + 1).padStart(2, "0")}</span>{section.title}
            </a>
          ))}
        </aside>

        <article className="legal-document">
          {page.notice && <div className="legal-notice"><span aria-hidden="true">i</span><p>{page.notice}</p></div>}
          {page.sections.map((section, index) => (
            <section className="legal-section" id={section.id} key={section.id}>
              <span className="legal-section-number">{String(index + 1).padStart(2, "0")}</span>
              <div>
                <h2>{section.title}</h2>
                {section.body}
              </div>
            </section>
          ))}
          <div className="legal-end-card">
            <div><span className="legal-end-icon" aria-hidden="true">✓</span><div><strong>¿Necesitas volver a la aplicación?</strong><p>Continúa al inicio o ingresa a tu cuenta.</p></div></div>
            <div className="legal-end-actions"><Link to="/">Inicio</Link><Link to={ROUTES.login}>Iniciar sesión</Link></div>
          </div>
        </article>
      </div>

      <footer className="legal-footer">
        <span>AgendaVital <span aria-hidden="true">·</span> Información de demostración</span>
        <div>{legalLinks.map((item) => <Link key={item.to} to={item.to}>{item.label}</Link>)}</div>
      </footer>
    </main>
  );
}
