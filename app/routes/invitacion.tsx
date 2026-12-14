import { useSession } from "@agent-native/core/client/hooks";
import { useEffect, useState } from "react";

import AccountSignupForm from "@/components/account-signup-form";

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
        setMessage("Revisa tu correo y confirma tu cuenta. Luego inicia sesión con el correo invitado y acepta desde la campanita de Notificaciones.");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo completar la solicitud.");
    } finally {
      setPending(false);
    }
  }

  return <main className="public-info-shell invitation-landing">
    <section className="panel invitation-card">
      <div className="eyebrow">PORTAL DE CERTIFICACIÓN</div>
      <h1>Invitación al expediente</h1>
      {!ready || status === "loading" ? <p role="status">Consultando tu acceso…</p> : !token ? <>
        <p>Inicia sesión con el correo invitado y abre la campanita de Notificaciones para aceptar. Si aún no tienes cuenta, regístrate con ese mismo correo.</p>
        <div className="organization-form-actions"><a className="primary-button small" href="/portal?notificaciones=1">Ir a Notificaciones</a><a href="/registro">Crear cuenta</a></div>
      </> : status === "unavailable" ? <p role="alert">No se pudo comprobar tu sesión. Vuelve a cargar esta página.</p> : session ? <>
        <p>El correo de tu cuenta debe coincidir con el correo al que se envió la invitación.</p>
        <div className="organization-form-actions"><button type="button" className="primary-button small" disabled={pending} onClick={() => void submit("/api/dossier-invitation-accept")}>{pending ? "Aceptando…" : "Aceptar la invitación del auditor"}</button><a href={signInPath}>Usar otra cuenta</a></div>
        <a href="/portal?notificaciones=1">Ver invitaciones en la campanita</a>
      </> : <>
        <p>Inicia sesión con el correo al que se envió la invitación o crea una cuenta si es tu primera vez.</p>
        <div className="organization-form-actions"><a className="primary-button small" href={signInPath}>Iniciar sesión</a>{!creating && <button type="button" className="outline-button small" onClick={() => setCreating(true)}>Crear cuenta</button>}</div>
        {creating && <AccountSignupForm emailLabel="Correo invitado" pending={pending} onSubmit={(email, password) => submit("/api/auth/supabase/invited-signup", { email, password })} />}
      </>}
      {message && <p className="registration-notice" role="status">{message}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </section>
  </main>;
}
