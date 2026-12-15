import { IconBuilding, IconExternalLink, IconPhoto, IconWorld } from "@tabler/icons-react";
import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from "react";

import { directoryLogoMaxBytes, getDirectoryWebsiteUrl, socialNetworks, type DirectoryProfile, type SocialNetwork } from "@/lib/directory-profile";
import DirectorySocialLinks, { socialIcons } from "./directory-social-links";

type Props = { organizationId: string; name: string; finalScore: string | null; isGuest: boolean; canEdit: boolean };
const networks = Object.keys(socialNetworks) as SocialNetwork[];

type FieldsProps = {
  profile: DirectoryProfile;
  onChange: (changes: Partial<DirectoryProfile>) => void;
  onLogoReadingChange: (reading: boolean) => void;
  disabled: boolean;
  showLogoPreview?: boolean;
};

export function DirectoryProfileFields({ profile, onChange, onLogoReadingChange, disabled, showLogoPreview }: FieldsProps) {
  const logoId = useId();
  const logoInput = useRef<HTMLInputElement>(null);
  const logoReader = useRef<FileReader | null>(null);
  const inactiveLinks = useRef<Partial<Record<SocialNetwork, string>>>({});
  const [logoError, setLogoError] = useState("");

  useEffect(() => () => logoReader.current?.abort(), []);

  function changeLogo(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setLogoError("");
    const contentType = file.type;
    if ((contentType !== "image/png" && contentType !== "image/jpeg" && contentType !== "image/webp") || file.size > directoryLogoMaxBytes) {
      setLogoError("Selecciona una imagen PNG, JPG o WebP de hasta 512 KB.");
      event.target.value = "";
      return;
    }
    const reader = new FileReader();
    logoReader.current = reader;
    onLogoReadingChange(true);
    reader.onload = () => {
      const base64 = String(reader.result).split(",")[1];
      onChange({ logo: { contentType, base64 } });
    };
    reader.onerror = () => setLogoError("No se pudo leer el logo seleccionado.");
    reader.onloadend = () => {
      logoReader.current = null;
      onLogoReadingChange(false);
    };
    reader.readAsDataURL(file);
  }

  return <fieldset className="directory-editor-fields" disabled={disabled}>
    <legend className="sr-only">Datos de la ficha pública</legend>
    {showLogoPreview && profile.logo && <div className="directory-editor-logo"><img alt="Vista previa del logo" src={`data:${profile.logo.contentType};base64,${profile.logo.base64}`} /></div>}
    <div className="directory-logo-upload">
      <label htmlFor={logoId}><IconPhoto size={17} aria-hidden="true" /> Logo de la organización</label>
      <input id={logoId} ref={logoInput} type="file" accept="image/png,image/jpeg,image/webp" onChange={changeLogo} />
      <small>PNG, JPG o WebP · Hasta 512 KB</small>
      {profile.logo && <button className="outline-button small" type="button" onClick={() => { onChange({ logo: null }); if (logoInput.current) logoInput.current.value = ""; setLogoError(""); }}>Quitar logo</button>}
    </div>
    {logoError && <p className="form-error" role="alert">{logoError}</p>}
    <label>Sitio web<input type="url" maxLength={2048} placeholder="https://" value={profile.website} onChange={(event) => onChange({ website: event.target.value })} /></label>
    <div className="directory-editor-story">
      <label>Misión<textarea rows={4} maxLength={2000} value={profile.mission} onChange={(event) => onChange({ mission: event.target.value })} placeholder="¿Qué hace la organización y para quién?" /></label>
      <label>Visión<textarea rows={4} maxLength={2000} value={profile.vision} onChange={(event) => onChange({ vision: event.target.value })} placeholder="¿Qué quiere lograr a futuro?" /></label>
    </div>
    <fieldset className="directory-editor-socials"><legend>Redes sociales</legend><p>Activa solo las redes que quieres mostrar y agrega el enlace completo de cada perfil.</p>
      <div className="directory-editor-social-grid">{networks.map((network) => {
        const Icon = socialIcons[network];
        const label = socialNetworks[network].label;
        const link = profile.socials.find((item) => item.network === network);
        return <div className="directory-editor-social" key={network}>
          <label><Icon size={19} aria-hidden="true" /><span>{label}</span><input type="checkbox" checked={Boolean(link)} aria-label={`Mostrar ${label}`} onChange={() => {
            if (link) inactiveLinks.current[network] = link.url;
            onChange({ socials: link ? profile.socials.filter((item) => item.network !== network) : [...profile.socials, { network, url: inactiveLinks.current[network] ?? "" }] });
          }} /></label>
          {link && <input type="url" required aria-label={`Enlace de ${label}`} placeholder="https://" maxLength={2048} value={link.url} onChange={(event) => onChange({ socials: profile.socials.map((item) => item.network === network ? { network, url: event.target.value } : item) })} />}
        </div>;
      })}</div>
    </fieldset>
  </fieldset>;
}

export default function DirectoryProfileEditor({ organizationId, name, finalScore, isGuest, canEdit }: Props) {
  const [profile, setProfile] = useState<DirectoryProfile | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [readingLogo, setReadingLogo] = useState(false);
  const [reload, setReload] = useState(0);
  const endpoint = `/api/organizations/${encodeURIComponent(organizationId)}/directory-profile`;

  useEffect(() => {
    let controller: AbortController | undefined;
    async function loadProfile() {
      controller?.abort();
      const request = new AbortController();
      controller = request;
      try {
        const response = await fetch(endpoint, { signal: request.signal });
        if (!response.ok) throw new Error();
        const result = await response.json() as { profile: DirectoryProfile };
        if (request.signal.aborted) return;
        setProfile(result.profile);
        setError("");
      } catch {
        if (!request.signal.aborted) {
          setProfile(null);
          setError("No se pudo cargar la ficha institucional.");
        }
      }
    }
    void loadProfile();
    if (!canEdit) window.addEventListener("focus", loadProfile);
    return () => {
      controller?.abort();
      window.removeEventListener("focus", loadProfile);
    };
  }, [endpoint, reload, canEdit]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile || !canEdit || readingLogo) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(endpoint, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profile),
      });
      const result = await response.json().catch(() => null) as { profile: DirectoryProfile; message?: string } | null;
      if (!response.ok || !result) throw new Error(result?.message ?? "No se pudo guardar la ficha.");
      setProfile(result.profile);
      setNotice("Ficha guardada. Los cambios no aparecen en el directorio hasta que CBDB los publique.");
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo guardar la ficha.");
    } finally {
      setSaving(false);
    }
  }

  const website = getDirectoryWebsiteUrl(profile?.website ?? "");
  const logo = profile?.logo ? <img alt={`Logo de ${name}`} src={`data:${profile.logo.contentType};base64,${profile.logo.base64}`} /> : <IconBuilding size={30} aria-hidden="true" />;

  return <section className="panel directory-profile-editor" aria-labelledby="directory-profile-title">
    <div className="panel-heading"><div><div className="eyebrow">DIRECTORIO PÚBLICO</div><h2 id="directory-profile-title">Ficha institucional</h2><p>{canEdit ? "Estos son los datos que podrán aparecer en Empresas certificadas. No incluyas información privada." : "Consulta los datos guardados de esta organización. Esta vista es de solo lectura."}</p></div><IconWorld size={22} aria-hidden="true" /></div>
    {!profile ? error ? <div role="alert"><p className="form-error">{error}</p><button type="button" className="outline-button small" onClick={() => { setError(""); setReload((value) => value + 1); }}>Reintentar</button></div> : <p role="status">Cargando la ficha institucional…</p> : <form onSubmit={saveProfile}>
      <div className="directory-editor-identity">
        {profile.logo && website ? <a className="directory-editor-logo" href={website} target="_blank" rel="noopener noreferrer" aria-label={`Visitar el sitio web de ${name}`}>{logo}</a> : <div className="directory-editor-logo">{logo}</div>}
        <div><strong>{name}</strong>{!isGuest && <span>{finalScore === null ? "Puntaje final pendiente de Auditoría" : `Puntaje final: ${finalScore}`}</span>}
          {website && <a className="directory-site-link" href={website} target="_blank" rel="noopener noreferrer"><span>{website}</span><IconExternalLink size={15} aria-hidden="true" /></a>}
          {canEdit && <small>El nombre registrado y el puntaje validado se incorporan automáticamente.</small>}
        </div>
      </div>
      {canEdit ? <><DirectoryProfileFields profile={profile} disabled={saving || readingLogo} onLogoReadingChange={setReadingLogo} onChange={(changes) => {
        setProfile((current) => current && { ...current, ...changes });
        setNotice("");
        setError("");
      }} />
      <button className="primary-button small" type="submit" disabled={saving || readingLogo}>{saving ? "Guardando…" : "Guardar ficha institucional"}</button></> : <>
        {(profile.mission || profile.vision) && <dl className="directory-card-story">
          {profile.mission && <div><dt>Misión</dt><dd>{profile.mission}</dd></div>}
          {profile.vision && <div><dt>Visión</dt><dd>{profile.vision}</dd></div>}
        </dl>}
        <DirectorySocialLinks links={profile.socials} />
        {!profile.logo && !website && !profile.mission && !profile.vision && !profile.socials.length && <p>Aún no se han guardado datos adicionales en la ficha.</p>}
      </>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="registration-notice" role="status">{notice}</p>}
    </form>}
  </section>;
}
