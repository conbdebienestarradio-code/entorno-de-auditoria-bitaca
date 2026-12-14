import { useState } from "react";

import AccountSignupForm from "@/components/account-signup-form";

export function meta() {
  return [{ title: "Crear cuenta · Con B de Bienestar" }];
}

export default function RegistrationRoute() {
  const [pending, setPending] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  async function createAccount(email: string, password: string) {
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/auth/supabase/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        setError(result.error || "No se pudo completar el registro. Intenta nuevamente.");
        return;
      }
      setSubmitted(true);
    } catch {
      setError("No se pudo completar el registro. Intenta nuevamente.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="public-info-shell invitation-landing">
      <section className="panel invitation-card" aria-labelledby="registro-title">
        <div className="eyebrow">PORTAL DE CERTIFICACIÓN</div>
        <h1 id="registro-title">{submitted ? "Revisa tu correo" : "Crear cuenta"}</h1>
        {submitted ? (
          <p role="status">Confirma tu correo con el enlace que recibas antes de iniciar sesión. Si ya tienes una cuenta, puedes iniciar sesión o recuperar tu contraseña.</p>
        ) : (
          <>
            <p>Regístrate para acceder al portal. Si te invitaron a un expediente, usa el mismo correo de la invitación. Podrás aceptarla en el portal después de iniciar sesión.</p>
            <AccountSignupForm pending={pending} onSubmit={createAccount} />
            {error && <p className="form-error" role="alert">{error}</p>}
          </>
        )}
        <div className="organization-form-actions">
          <a href="/sign-in">Iniciar sesión</a>
          <a href="/informacion">Volver a la página principal</a>
        </div>
      </section>
    </div>
  );
}
