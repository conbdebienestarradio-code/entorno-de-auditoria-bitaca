import { useState } from "react";

import { useActionQuery } from "@agent-native/core/client/hooks";
import { IconBuilding, IconExternalLink, IconShieldCheck } from "@tabler/icons-react";
import DirectorySocialLinks from "@/components/directory-social-links";
import { getDirectoryWebsiteUrl } from "@/lib/directory-profile";

const normalize = (value: string) => value.trim().toLocaleLowerCase("es").normalize("NFD").replace(/\p{Diacritic}/gu, "");

export function meta() {
  return [
    { title: "Empresas certificadas · Empresa Con B de Bienestar" },
    { name: "description", content: "Consulta las organizaciones con reconocimiento Empresa Con B de Bienestar publicado." },
  ];
}

export default function CertifiedCompaniesRoute() {
  const [search, setSearch] = useState("");
  const [entityType, setEntityType] = useState("");
  const [industry, setIndustry] = useState("");
  const [score, setScore] = useState("");

  const { data, isLoading, error, refetch } = useActionQuery("get-published-certified-companies", {});
  const normalizedSearch = normalize(search);
  const normalizedIndustry = normalize(industry);
  const normalizedScore = normalize(score);
  const hasFilters = Boolean(normalizedSearch || entityType || normalizedIndustry || normalizedScore);
  const filteredCompanies = (data ?? []).filter(({ profile }) => {
    const sector = normalize(profile.sector ?? "");
    return (normalize(profile.name).includes(normalizedSearch) || sector.includes(normalizedSearch)) &&
      (!entityType || profile.entityType === entityType) && sector.includes(normalizedIndustry) && profile.score.includes(normalizedScore);
  });

  function clearFilters() {
    setSearch("");
    setEntityType("");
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
                <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Nombre o sector" />
              </label>
              <label className="public-directory-field">
                Tipo de organización
                <select value={entityType} onChange={(event) => setEntityType(event.target.value)}><option value="">Todos</option><option value="empresa">Empresa</option><option value="emprendimiento">Emprendimiento</option></select>
              </label>
              <label className="public-directory-field">
                Sector
                <input type="search" value={industry} onChange={(event) => setIndustry(event.target.value)} placeholder="Escribe un sector" />
              </label>
              <label className="public-directory-field">
                Puntaje final
                <input type="search" value={score} onChange={(event) => setScore(event.target.value)} placeholder="Ej. 64" />
              </label>
            </div>
            <div className="public-directory-actions">
              <span role="status">{isLoading ? "Consultando el directorio…" : error ? "Directorio no disponible" : `${filteredCompanies.length} ${filteredCompanies.length === 1 ? "organización publicada" : "organizaciones publicadas"}`}</span>
              <button type="button" onClick={clearFilters} disabled={!hasFilters}>Limpiar filtros</button>
            </div>
          </form>
        </section>
        {error ? <section className="public-info-panel" role="alert"><h2>No se pudo cargar el directorio</h2><button type="button" className="outline-button small" onClick={() => void refetch()}>Reintentar</button></section> : isLoading ? null : filteredCompanies.length > 0 ? (
          <ul className="public-directory-results">
            {filteredCompanies.map(({ id, hasLogo, profile }) => {
              const website = getDirectoryWebsiteUrl(profile.website);
              const logo = hasLogo ? <img src={`/api/directory-logo?id=${encodeURIComponent(id)}`} alt="" loading="lazy" /> : <IconBuilding size={28} aria-hidden="true" />;
              return <li className="public-directory-card" key={id}>
                <header className="directory-card-header">
                  {hasLogo && website ? <a className="directory-editor-logo" href={website} target="_blank" rel="noopener noreferrer" aria-label={`Visitar el sitio web de ${profile.name}`}>{logo}</a> : <div className="directory-editor-logo">{logo}</div>}
                  <div><span className="directory-card-certification"><IconShieldCheck size={15} aria-hidden="true" /> {profile.entityType === "empresa" ? "Empresa certificada" : "Emprendimiento certificado"}</span><h2>{profile.name}</h2>{profile.sector && <p>{profile.sector}</p>}</div>
                  <div className="directory-card-score"><span>Puntaje final</span><strong>{profile.score}</strong></div>
                </header>
                {(profile.mission || profile.vision) && <dl className="directory-card-story">
                  {profile.mission && <div><dt>Misión</dt><dd>{profile.mission}</dd></div>}
                  {profile.vision && <div><dt>Visión</dt><dd>{profile.vision}</dd></div>}
                </dl>}
                {(website || profile.socials.length > 0) && <footer className="directory-card-footer">
                  {website && <a className="directory-site-link" href={website} target="_blank" rel="noopener noreferrer"><span>{website}</span><IconExternalLink size={15} aria-hidden="true" /></a>}
                  <DirectorySocialLinks links={profile.socials} />
                </footer>}
              </li>;
            })}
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
