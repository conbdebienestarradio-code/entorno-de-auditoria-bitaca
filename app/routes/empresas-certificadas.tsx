import { useState } from "react";

type CertifiedCompany = {
  id: string;
  name: string;
  region: string;
  industry: string;
  score: string | number;
};

const publishedCompanies: CertifiedCompany[] = [];

export function meta() {
  return [
    { title: "Empresas certificadas · Empresa Con B de Bienestar" },
    { name: "description", content: "Consulta las organizaciones con reconocimiento Empresa Con B de Bienestar publicado." },
  ];
}

export default function CertifiedCompaniesRoute() {
  const [search, setSearch] = useState("");
  const [region, setRegion] = useState("");
  const [industry, setIndustry] = useState("");
  const [score, setScore] = useState("");

  const normalizedSearch = search.trim().toLocaleLowerCase();
  const normalizedRegion = region.trim().toLocaleLowerCase();
  const normalizedIndustry = industry.trim().toLocaleLowerCase();
  const normalizedScore = score.trim().toLocaleLowerCase();
  const hasFilters = Boolean(normalizedSearch || normalizedRegion || normalizedIndustry || normalizedScore);
  const filteredCompanies = publishedCompanies.filter((company) => {
    const matchesSearch = !normalizedSearch || [company.name, company.region, company.industry].some((value) => value.toLocaleLowerCase().includes(normalizedSearch));
    const matchesRegion = !normalizedRegion || company.region.toLocaleLowerCase().includes(normalizedRegion);
    const matchesIndustry = !normalizedIndustry || company.industry.toLocaleLowerCase().includes(normalizedIndustry);
    const matchesScore = !normalizedScore || String(company.score).toLocaleLowerCase().includes(normalizedScore);
    return matchesSearch && matchesRegion && matchesIndustry && matchesScore;
  });

  function clearFilters() {
    setSearch("");
    setRegion("");
    setIndustry("");
    setScore("");
  }

  return (
    <div className="public-info-shell">
      <header className="public-info-header">
        <a className="public-info-brand" href="/informacion"><span>B</span>Con B de Bienestar</a>
        <nav className="public-info-nav" aria-label="Información pública">
          <a href="/informacion">Inicio</a>
          <a href="/baremos">Costos de Aplicación y Certificación</a>
          <a href="/empresas-certificadas" aria-current="page">Empresas certificadas</a>
          <a href="/manual-de-marca">Manual de Uso del Sello</a>
          <a className="public-info-cta" href="/sign-in">Ingresar al portal</a>
        </nav>
      </header>
      <main className="public-info-content">
        <span className="public-info-eyebrow">DIRECTORIO PÚBLICO</span>
        <h1>Empresas certificadas</h1>
        <p className="public-info-lead">Conoce las organizaciones cuyo reconocimiento ha sido aprobado y publicado por CBDB.</p>
        <section className="public-directory-search" aria-label="Búsqueda y filtros del directorio">
          <form onSubmit={(event) => event.preventDefault()}>
            <div className="public-directory-fields">
              <label className="public-directory-field public-directory-field-search">
                Buscar empresa
                <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Nombre, región o industria" />
              </label>
              <label className="public-directory-field">
                Región
                <input type="search" value={region} onChange={(event) => setRegion(event.target.value)} placeholder="Escribe una región" />
              </label>
              <label className="public-directory-field">
                Industria
                <input type="search" value={industry} onChange={(event) => setIndustry(event.target.value)} placeholder="Escribe una industria" />
              </label>
              <label className="public-directory-field">
                Puntaje
                <input type="search" value={score} onChange={(event) => setScore(event.target.value)} placeholder="Valor o nivel" />
              </label>
            </div>
            <div className="public-directory-actions">
              <span role="status">{filteredCompanies.length} empresas publicadas</span>
              <button type="button" onClick={clearFilters} disabled={!hasFilters}>Limpiar filtros</button>
            </div>
          </form>
        </section>
        {filteredCompanies.length > 0 ? (
          <ul className="public-directory-results">
            {filteredCompanies.map((company) => (
              <li className="public-directory-card" key={company.id}>
                <h2>{company.name}</h2>
                <p>{company.region} · {company.industry}</p>
                <span>Puntaje: {company.score}</span>
              </li>
            ))}
          </ul>
        ) : (
          <section className="public-info-panel" aria-live="polite">
            <span className="public-info-status">{hasFilters ? "Sin resultados" : "Directorio en preparación"}</span>
            <h2>{hasFilters ? "No hay empresas publicadas que coincidan con esos criterios" : "Los perfiles autorizados aparecerán aquí"}</h2>
            <p>Solo se publicarán empresas con certificación formalmente aprobada y perfil autorizado. La información privada del expediente no forma parte del directorio.</p>
          </section>
        )}
      </main>
    </div>
  );
}
