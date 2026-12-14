import { useActionQuery } from "@agent-native/core/client/hooks";

export function meta() {
  return [
    { title: "Costos de Aplicación y Certificación · Empresa Con B de Bienestar" },
    { name: "description", content: "Consulta los costos oficiales de aplicación y certificación publicados por Empresa Con B de Bienestar." },
  ];
}

export default function PublishedTariffsRoute() {
  const { data, isLoading, error } = useActionQuery("get-published-certification-tariffs", {});
  const formatAmount = (amount: number) => new Intl.NumberFormat("es", { style: "currency", currency: data?.currency ?? "USD" }).format(amount);

  return (
    <div className="public-info-shell">
      <header className="public-info-header">
        <a className="public-info-brand" href="/informacion"><span>B</span>Con B de Bienestar</a>
        <nav className="public-info-nav" aria-label="Información pública">
          <a href="/informacion">Inicio</a>
          <a href="/baremos" aria-current="page">Costos de Aplicación y Certificación</a>
          <a href="/empresas-certificadas">Empresas certificadas</a>
          <a href="/manual-de-marca">Manual de Uso del Sello</a>
          <a className="public-info-cta" href="/sign-in">Ingresar al portal</a>
        </nav>
      </header>
      <main className="public-info-content">
        <span className="public-info-eyebrow">INFORMACIÓN PÚBLICA</span>
        <h1>Costos de Aplicación y Certificación</h1>
        <p className="public-info-lead">Consulta los importes oficiales vigentes para la aplicación y certificación.</p>
        {isLoading ? <section className="public-info-panel"><p>Consultando costos publicados…</p></section> : error ? <section className="public-info-panel" role="alert"><h2>No se pudieron consultar los costos</h2><p>Intenta nuevamente más tarde.</p></section> : data?.ranges && data.ranges.length > 0 ? <section className="public-info-panel published-tariffs" aria-live="polite"><span className="public-info-status">Vigentes · {data.currency}</span><div className="published-tariffs-table-wrap"><table><thead><tr><th>Ingresos anuales</th><th>Aplicación</th><th>Certificación anual</th></tr></thead><tbody>{data.ranges.map((range) => <tr key={range.id}><td>{formatAmount(range.minimumRevenue)} — {range.maximumRevenue === null ? "Sin límite superior" : formatAmount(range.maximumRevenue)}</td><td>{formatAmount(range.applicationFee)}</td><td>{formatAmount(range.annualCertificationFee)}</td></tr>)}</tbody></table></div><small>Publicados {data.publishedAt ? new Date(data.publishedAt).toLocaleDateString("es") : ""}</small></section> : <section className="public-info-panel" aria-live="polite"><span className="public-info-status">Aún no hay una versión oficial publicada</span><h2>Los costos oficiales aparecerán aquí</h2><p>Esta página solo mostrará versiones que CBDB haya aprobado y publicado. Los borradores de configuración no son visibles públicamente.</p></section>}
        <p className="public-info-note">El importe aplicable se determinará según el tramo de ingresos anuales aprobado por CBDB.</p>
      </main>
    </div>
  );
}
