import { useState } from "react";
import { Link } from "react-router-dom";
import { ROUTES } from "../constants/routes";
import "../styles/landing.css";

const benefits = [
  {
    icon: "📅",
    title: "Solicitudes y citas ocupacionales",
    description:
      "Relaciona solicitudes de exámenes con horarios disponibles, citas y su estado de asistencia."
  },
  {
    icon: "🩺",
    title: "Seguimiento del proceso",
    description:
      "Consulta el avance desde el perfil del cargo y las solicitudes hasta la cita y la evaluación ocupacional."
  },
  {
    icon: "🔐",
    title: "Acceso según el rol",
    description:
      "Los permisos y el alcance de la información se aplican según el perfil y la organización del usuario."
  },
  {
    icon: "📄",
    title: "Documentos por proceso",
    description:
      "Carga documentos permitidos, revisa su estado y consulta los archivos autorizados para cada proceso."
  },
  {
    icon: "🩻",
    title: "Evaluación ocupacional",
    description:
      "El profesional registra el resultado asociado a una cita con asistencia confirmada."
  },
  {
    icon: "📊",
    title: "Reportes operativos",
    description:
      "Consulta información de gestión del proceso y genera una versión imprimible del reporte."
  }
];

const participants = [
  {
    icon: "🏢",
    title: "Empresa y recursos humanos",
    description: "Registra el perfil del cargo, gestiona solicitudes de examen y consulta el avance administrativo y las citas.",
  },
  {
    icon: "🏥",
    title: "Equipo de clínica",
    description: "Consulta las citas de su clínica y confirma la asistencia una vez iniciada la atención.",
  },
  {
    icon: "🩺",
    title: "Profesional de salud",
    description: "Revisa la información del proceso y registra la evaluación ocupacional asociada a una cita atendida.",
  },
  {
    icon: "👤",
    title: "Candidato",
    description: "Consulta el estado de sus procesos, las solicitudes de examen y las citas programadas.",
  },
];

const faqs = [
  {
    question: "¿Qué permite hacer AgendaVital?",
    answer:
      "Permite recorrer la gestión de procesos ocupacionales: registrar información del cargo, solicitar exámenes, programar citas, confirmar asistencia y consultar el estado de la evaluación."
  },
  {
    question: "¿AgendaVital emite diagnósticos?",
    answer:
      "No. Es una herramienta de gestión. El profesional de salud registra la evaluación ocupacional; el portal empresarial muestra estados y datos de agenda, no diagnósticos ni historia médica."
  },
  {
    question: "¿Se integra con los sistemas de otras clínicas?",
    answer:
      "Esta versión coordina solicitudes y agenda dentro de AgendaVital; no se presenta como una integración con plataformas externas. Conectar sistemas de terceros requeriría desarrollo y validación adicionales."
  },
  {
    question: "¿Puedo ingresar datos reales de salud?",
    answer:
      "No. Este entorno es de demostración: usa exclusivamente datos ficticios y no ingreses información real de salud, identificación ni contacto."
  },
  {
    question: "¿Cómo ingreso a AgendaVital?",
    answer:
      "Selecciona “Ingresar al sistema”. El acceso requiere una cuenta habilitada por la administración."
  }
];

export default function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeFaq, setActiveFaq] = useState(null);

  function closeMenu() {
    setMenuOpen(false);
  }

  return (
    <div className="landing-page">
      <a className="landing-skip-link" href="#contenido">Saltar al contenido</a>
      <nav className="landing-nav" aria-label="Navegación principal">
        <a href="#hero" className="landing-logo" onClick={closeMenu} aria-label="AgendaVital, inicio">
          Agenda<span>Vital</span>
        </a>
        <div className="landing-nav-links">
          <a href="#beneficios">Beneficios</a>
          <a href="#flujo-proceso">Flujo del proceso</a>
          <a href="#participantes">Perfiles</a>
          <a href="#faq">Preguntas frecuentes</a>
          <Link to={ROUTES.login} className="landing-login-link landing-nav-cta">Ingresar</Link>
        </div>
        <button
          className={`landing-hamburger ${menuOpen ? "open" : ""}`}
          aria-label={menuOpen ? "Cerrar menú" : "Abrir menú"}
          aria-expanded={menuOpen}
          aria-controls="landing-mobile-menu"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span />
          <span />
          <span />
        </button>
        <div id="landing-mobile-menu" className={`landing-mobile-menu ${menuOpen ? "open" : ""}`}>
          <a href="#beneficios" onClick={closeMenu}>Beneficios</a>
          <a href="#flujo-proceso" onClick={closeMenu}>Flujo del proceso</a>
          <a href="#participantes" onClick={closeMenu}>Perfiles</a>
          <a href="#faq" onClick={closeMenu}>Preguntas frecuentes</a>
          <Link to={ROUTES.login} className="landing-login-link landing-nav-cta" onClick={closeMenu}>Ingresar</Link>
        </div>
      </nav>

      <main id="contenido" tabIndex="-1">
      <section id="hero" className="landing-hero" aria-labelledby="landing-title">
        <div className="hero-texto">
          <span className="hero-eyebrow">Gestión de salud ocupacional</span>
          <h1 id="landing-title" className="hero-titulo">
            Coordina procesos de salud ocupacional <em>paso a paso</em>
          </h1>
          <p className="hero-subtitulo">
            Desde el perfil del cargo y la solicitud de exámenes hasta la cita y el seguimiento de la evaluación.
          </p>
          <div className="hero-btns">
            <a href="#flujo-proceso" className="btn-primario">Ver el flujo del proceso</a>
            <a href="#beneficios" className="btn-secundario">Explorar funciones</a>
          </div>
        </div>

        <figure className="hero-visual" aria-labelledby="hero-flow-caption">
          <div className="hero-flow-heading">
            <div className="hero-flow-brand">
              <span className="hero-flow-kicker">AgendaVital</span>
              <span className="hero-flow-title">Seguimiento del proceso</span>
            </div>
            <span className="hero-flow-label">Demostración</span>
          </div>
          <div className="hero-process-summary">
            <span className="hero-process-dot" aria-hidden="true" />
            <span>Proceso ocupacional</span>
            <span className="hero-process-summary-note">4 etapas</span>
          </div>
          <ol className="hero-flow-stages" aria-label="Etapas y estados de ejemplo">
            <li className="hero-flow-stage">
              <span className="hero-flow-index" aria-hidden="true">01</span>
              <span className="hero-flow-name">Perfil del cargo</span>
              <span className="hero-flow-status is-complete">Registrado</span>
            </li>
            <li className="hero-flow-stage">
              <span className="hero-flow-index" aria-hidden="true">02</span>
              <span className="hero-flow-name">Solicitud de examen</span>
              <span className="hero-flow-status">2 solicitudes</span>
            </li>
            <li className="hero-flow-stage">
              <span className="hero-flow-index" aria-hidden="true">03</span>
              <span className="hero-flow-name">Cita ocupacional</span>
              <span className="hero-flow-status is-complete">Programada</span>
            </li>
            <li className="hero-flow-stage">
              <span className="hero-flow-index" aria-hidden="true">04</span>
              <span className="hero-flow-name">Evaluación</span>
              <span className="hero-flow-status is-pending">Pendiente</span>
            </li>
          </ol>
          <figcaption id="hero-flow-caption">Vista de ejemplo · datos ficticios</figcaption>
        </figure>
      </section>

      <section id="beneficios" className="landing-section beneficios-section" aria-labelledby="features-title">
        <span className="etiqueta-seccion">¿Por qué AgendaVital?</span>
        <h2 id="features-title" className="titulo-seccion">Coordina cada etapa del proceso ocupacional</h2>
        <p className="subtitulo-seccion">
          Organiza la información del cargo, las solicitudes de examen, la agenda y el seguimiento de la evaluación en un mismo proceso.
        </p>
        <div className="beneficios-grid">
          {benefits.map((benefit) => (
            <article className="beneficio-card" key={benefit.title}>
              <div className="beneficio-icono" aria-hidden="true">{benefit.icon}</div>
              <h3 className="beneficio-titulo">{benefit.title}</h3>
              <p className="beneficio-desc">{benefit.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="flujo-proceso" className="landing-section flujo-section" aria-labelledby="flow-title">
        <span className="etiqueta-seccion">Así funciona AgendaVital</span>
        <h2 id="flow-title" className="titulo-seccion">Del cargo a la evaluación ocupacional</h2>
        <p className="subtitulo-seccion">
          El portal empresarial permite consultar estados y datos de agenda; los resultados clínicos e historia médica no se muestran allí.
        </p>
        <ol className="stats-row" aria-label="Etapas del proceso ocupacional">
          <Stat value="01" label="Perfil del cargo" description="La empresa registra la información ocupacional del puesto." />
          <Stat value="02" label="Solicitud de examen" description="Se solicitan los exámenes requeridos para el proceso." />
          <Stat value="03" label="Cita y asistencia" description="Se asigna clínica y horario; luego se confirma la asistencia." />
          <Stat value="04" label="Evaluación ocupacional" description="El profesional registra la evaluación de la cita atendida." />
        </ol>
      </section>

      <section id="participantes" className="landing-section participants-section" aria-labelledby="participants-title">
        <span className="etiqueta-seccion">Perfiles de AgendaVital</span>
        <h2 id="participants-title" className="titulo-seccion">Cada participante sabe qué hacer</h2>
        <p className="subtitulo-seccion">
          La plataforma asigna tareas y acceso a la información según el perfil. La empresa consulta estados y agenda, mientras la información clínica queda en el ámbito profesional.
        </p>
        <div className="participants-grid">
          {participants.map((participant) => (
            <article className="participant-card" key={participant.title}>
              <span className="participant-icon" aria-hidden="true">{participant.icon}</span>
              <h3>{participant.title}</h3>
              <p>{participant.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="plataforma" className="landing-section platform-section" aria-labelledby="explore-title">
        <div className="platform-explore-inner">
          <div>
            <span className="etiqueta-seccion">Conoce la plataforma</span>
            <h2 id="explore-title" className="titulo-seccion">Gestiona la salud de tu equipo de forma inteligente</h2>
            <p className="subtitulo-seccion">
              Ingresa a AgendaVital para recorrer sus módulos de acuerdo con la cuenta habilitada y el rol asignado.
            </p>
            <ul className="contacto-puntos">
              <ContactPoint icon="✓" title="Proceso ocupacional" text="Consulta el avance administrativo de cada etapa." />
              <ContactPoint icon="✓" title="Agenda coordinada" text="Relaciona solicitudes de examen con citas y asistencia." />
              <ContactPoint icon="✓" title="Acceso según el rol" text="Cada perfil accede a las funciones y datos que le corresponden." />
            </ul>
          </div>

          <div className="platform-access-card">
            <div className="platform-access-heading">
              <span className="platform-access-mark" aria-hidden="true">→</span>
              <div>
                <span className="platform-card-kicker">Acceso a AgendaVital</span>
                <h3>Entra y explora la plataforma</h3>
              </div>
            </div>
            <p>Ingresa con una cuenta habilitada y consulta los módulos disponibles según tu rol.</p>
            <div className="platform-demo-note">
              <strong>Entorno de demostración</strong>
              <span>Usa datos ficticios. No ingreses información real, médica o sensible.</span>
            </div>
            <Link to={ROUTES.login} className="platform-access-cta">
              Iniciar sesión
              <span aria-hidden="true">→</span>
            </Link>
            <a className="platform-repo-link" href="https://github.com/agendavital/AgendaVital" target="_blank" rel="noreferrer">
              Ver el repositorio del proyecto <span aria-hidden="true">↗</span>
            </a>
          </div>
        </div>
      </section>

      <section id="faq" className="landing-section faq-section" aria-labelledby="faq-title">
        <span className="etiqueta-seccion">Preguntas frecuentes</span>
        <h2 id="faq-title" className="titulo-seccion">Resolvemos tus dudas</h2>
        <p className="subtitulo-seccion">Información sobre el alcance y el uso de AgendaVital.</p>
        <div className="faq-lista">
          {faqs.map((faq, index) => {
            const active = activeFaq === index;
            return (
              <article className={`faq-item ${active ? "activo" : ""}`} key={faq.question}>
                <button
                  id={`faq-question-${index}`}
                  type="button"
                  className="faq-pregunta"
                  aria-expanded={active}
                  aria-controls={`faq-answer-${index}`}
                  onClick={() => setActiveFaq(active ? null : index)}
                >
                  {faq.question}
                  <span className="faq-icono" aria-hidden="true" />
                </button>
                <div
                  id={`faq-answer-${index}`}
                  className="faq-respuesta"
                  hidden={!active}
                  role="region"
                  aria-labelledby={`faq-question-${index}`}
                >
                  <p>{faq.answer}</p>
                </div>
              </article>
            );
          })}
        </div>
      </section>
      </main>

      <footer className="landing-footer">
        <div className="footer-inner">
          <div className="footer-brand">
            <a href="#hero" className="landing-logo" aria-label="AgendaVital, inicio">Agenda<span>Vital</span></a>
            <p>
              AgendaVital coordina procesos de salud ocupacional.
              Desarrollado por estudiantes ADSO - SENA, ficha 3223876.
            </p>
          </div>
          <div className="footer-col">
            <h2>Plataforma</h2>
            <ul>
              <li><a href="#beneficios">Beneficios</a></li>
              <li><a href="#flujo-proceso">Flujo del proceso</a></li>
              <li><a href="#participantes">Perfiles</a></li>
              <li><a href="#faq">Preguntas frecuentes</a></li>
              <li><a href="#plataforma">Conocer AgendaVital</a></li>
            </ul>
          </div>
          <div className="footer-col">
            <h2>Acceso</h2>
            <ul>
              <li><Link to={ROUTES.login}>Inicio de sesión</Link></li>
              <li><Link to={ROUTES.forgotPassword}>Recuperar contraseña</Link></li>
            </ul>
          </div>
        </div>
        <div className="footer-bottom">
          <p>© 2026 AgendaVital · Proyecto formativo ADSO - SENA.</p>
          <div className="footer-legal">
            <Link to={ROUTES.privacy}>Privacidad</Link>
            <Link to={ROUTES.terms}>Términos</Link>
            <a href="#plataforma">AgendaVital</a>
          </div>
        </div>
      </footer>
    </div>
  );
}

function Stat({ value, label, description }) {
  return (
    <li className="stat-item">
      <span className="stat-num" aria-hidden="true">{value}</span>
      <span className="stat-label">{label}</span>
      <span className="stat-description">{description}</span>
    </li>
  );
}

function ContactPoint({ icon, title, text }) {
  return (
    <li>
      <div className="punto-icono" aria-hidden="true">{icon}</div>
      <div className="punto-texto">
        <strong>{title}</strong>
        <span>{text}</span>
      </div>
    </li>
  );
}
