import { useSession } from "@agent-native/core/client/hooks";
import { useEffect, useState, type FormEvent } from "react";

const invitationKey = "cbdb-dossier-invitation";
const signInPath = "/sign-in?return=%2Finvitacion";

export function meta() {
  return [{ title: "Invitación al expediente · Con B de Bienestar" }, { name: "robots", content: "noindex, nofollow" }];
}

export default function InvitationRoute() {
  const { session, status } = useSession();
  const [token, setToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [creating, setCreating] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const incoming = new URLSearchParams(window.location.hash.slice(1)).get("token");
    const stored = incoming ?? sessionStorage.getItem(invitationKey);
    if (stored && /^[a-f0-9]{64}$/.test(stored)) {
      sessionStorage.setItem(invitationKey, stored);
      setToken(stored);
      if (incoming) window.history.replaceState(window.history.state, "", window.location.pathname);
    }
    setReady(true);
  }, []);

  async function submit(path: string, fields: Record<string, string> = {}) {
    if (!token || pending) return;
    setPending(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...fields, token }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || body.statusMessage || "No se pudo completar la solicitud.");
      if (body.organizationId) {
        sessionStorage.removeItem(invitationKey);
        window.location.replace(`/portal?empresa=${encodeURIComponent(body.organizationId)}&vista=expediente`);
      } else {
        setCreating(false);
        setMessage("Revisa tu correo y confirma tu cuenta. Después vuelve a abrir el enlace original de la invitación e inicia sesión.");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo completar la solicitud.");
    } finally {
      setPending(false);
    }
  }

  function createAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password"));
    if (password !== form.get("confirmation")) {
      setError("Las contraseñas deben coincidir.");
      return;
    }
    void submit("/api/auth/supabase/invited-signup", { email: String(form.get("email")), password });
  }

  return <main className="public-info-shell invitation-landing">
    <section className="panel invitation-card">
      <div className="eyebrow">PORTAL DE CERTIFICACIÓN</div>
      <h1>Invitación al expediente</h1>
      {!ready || status === "loading" ? <p role="status">Consultando tu acceso…</p> : !token ? <>
        <p>Abre el enlace que recibiste por correo para aceptar la invitación. Si ya la aceptaste, puedes entrar al portal.</p>
        <a className="primary-button small" href="/login">Ir al acceso</a>
      </> : status === "unavailable" ? <p role="alert">No se pudo comprobar tu sesión. Vuelve a cargar esta página.</p> : session ? <>
        <p>Acepta la invitación con <strong>{session.email}</strong>. El correo de tu cuenta debe coincidir con el correo invitado.</p>
        <div className="organization-form-actions"><button type="button" className="primary-button small" disabled={pending} onClick={() => void submit("/api/dossier-invitation-accept")}>{pending ? "Aceptando…" : "Aceptar invitación"}</button><a href={signInPath}>Usar otra cuenta</a></div>
      </> : <>
        <p>Inicia sesión con el correo al que se envió la invitación o crea una cuenta si es tu primera vez.</p>
        <div className="organization-form-actions"><a className="primary-button small" href={signInPath}>Iniciar sesión</a>{!creating && <button type="button" className="outline-button small" onClick={() => setCreating(true)}>Crear cuenta</button>}</div>
        {creating && <form className="organization-form invitation-form" onSubmit={createAccount}>
          <div className="invitation-field">
            <label htmlFor="invite-email">Correo invitado</label>
            <input id="invite-email" name="email" type="email" maxLength={254} autoComplete="email" required />
          </div>
          <div className="invitation-field">
            <label htmlFor="invite-password">Contraseña</label>
            <input id="invite-password" name="password" type="password" minLength={12} maxLength={128} autoComplete="new-password" aria-describedby="invite-password-rules" required />
            <small id="invite-password-rules">Usa al menos 12 caracteres con mayúscula, minúscula, número y símbolo.</small>
          </div>
          <div className="invitation-field">
            <label htmlFor="invite-confirmation">Confirmar contraseña</label>
            <input id="invite-confirmation" name="confirmation" type="password" minLength={12} maxLength={128} autoComplete="new-password" required />
          </div>
          <button className="primary-button small" type="submit" disabled={pending}>{pending ? "Enviando…" : "Crear cuenta y verificar correo"}</button>
        </form>}
      </>}
      {message && <p className="registration-notice" role="status">{message}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </section>
  </main>;
}
