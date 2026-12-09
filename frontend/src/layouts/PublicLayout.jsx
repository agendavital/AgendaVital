import { Outlet } from "react-router-dom";

export default function PublicLayout() {
  return (
    <main className="public-shell">
      <section className="brand-panel">
        <picture className="brand-panel__image" aria-hidden="true">
          <source
            media="(max-width: 980px)"
            srcSet="https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?auto=format&fit=crop&w=900&q=55"
          />
          <img
            src="https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?auto=format&fit=crop&w=1440&q=65"
            alt=""
            width="1440"
            height="900"
            fetchPriority="high"
            decoding="async"
          />
        </picture>
        <div className="brand-panel__content">
          <p className="eyebrow">Gestión ocupacional empresarial</p>
          <h1>AgendaVital</h1>
          <p>
            Plataforma para coordinar candidatos, empresas, clinicas, médicos,
            documentos, citas, resultados y conceptos ocupacionales.
          </p>
        </div>
      </section>
      <section className="auth-panel">
        <Outlet />
      </section>
    </main>
  );
}
