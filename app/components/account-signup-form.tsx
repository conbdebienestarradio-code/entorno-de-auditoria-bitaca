import { useId, useState, type FormEvent } from "react";

export default function AccountSignupForm({ pending, emailLabel = "Correo electrónico", onSubmit }: {
  pending: boolean;
  emailLabel?: string;
  onSubmit: (email: string, password: string) => Promise<void>;
}) {
  const id = useId();
  const [mismatch, setMismatch] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    const password = String(data.get("password"));
    const matches = password === data.get("confirmation");
    setMismatch(!matches);
    if (matches) void onSubmit(String(data.get("email")), password);
  }

  return (
    <form className="organization-form invitation-form" method="post" onSubmit={submit}>
      <div className="invitation-field">
        <label htmlFor={`${id}-email`}>{emailLabel}</label>
        <input id={`${id}-email`} name="email" type="email" maxLength={254} autoComplete="email" aria-describedby={`${id}-email-help`} required />
        <small id={`${id}-email-help`}>Usa un correo real al que tengas acceso. Allí recibirás el enlace para confirmar tu cuenta.</small>
      </div>
      <div className="invitation-field">
        <label htmlFor={`${id}-password`}>Contraseña</label>
        <input id={`${id}-password`} name="password" type="password" minLength={8} maxLength={128} pattern={String.raw`(?=.*\p{Lu})(?=.*\p{Ll})(?=.*\p{N})(?=.*[^\p{L}\p{N}\s]).+`} autoComplete="new-password" aria-describedby={`${id}-rules`} required />
        <small id={`${id}-rules`}>Usa entre 8 y 128 caracteres, con al menos una mayúscula, una minúscula, un número y un carácter especial.</small>
      </div>
      <div className="invitation-field">
        <label htmlFor={`${id}-confirmation`}>Confirmar contraseña</label>
        <input id={`${id}-confirmation`} name="confirmation" type="password" minLength={8} maxLength={128} autoComplete="new-password" aria-invalid={mismatch} aria-describedby={mismatch ? `${id}-mismatch` : undefined} required />
      </div>
      {mismatch && <p id={`${id}-mismatch`} className="form-error" role="alert">Las contraseñas deben coincidir.</p>}
      <button className="primary-button small" type="submit" disabled={pending}>{pending ? "Enviando…" : "Crear cuenta y verificar correo"}</button>
    </form>
  );
}
