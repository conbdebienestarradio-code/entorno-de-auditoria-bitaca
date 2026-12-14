import { actionErrorMessage, useActionMutation } from "@agent-native/core/client/hooks";
import { useState, type FormEvent } from "react";

export default function DossierInvitationsPanel({ organization, dossierId, invitations, onUpdated }: {
  organization: { id: string; name: string };
  dossierId: string;
  invitations: { email: string; accepted: boolean; expiresAt: string }[];
  onUpdated: () => Promise<unknown>;
}) {
  const [email, setEmail] = useState("");
  const [result, setResult] = useState<{ message: string; error?: boolean }>();
  const mutation = useActionMutation("manage-dossier-invitation", { skipActionQueryInvalidation: true });

  async function update(operation: "invite" | "revoke", address: string) {
    if (mutation.isPending) return;
    if (operation === "revoke" && !window.confirm(`¿Retirar a ${address} el acceso al expediente de ${organization.name}?`)) return;
    setResult(undefined);
    try {
      const reply = await mutation.mutateAsync({ operation, organizationId: organization.id, dossierId, email: address });
      const emailWarning = "emailWarning" in reply ? reply.emailWarning : undefined;
      setResult({ message: operation === "invite"
        ? `Invitación disponible en Notificaciones para ${reply.email}. ${emailWarning ?? "También se envió un aviso por correo."}`
        : `Se retiró el acceso de ${reply.email}.` });
      if (operation === "invite") setEmail("");
      await onUpdated();
    } catch (error) {
      setResult({ error: true, message: actionErrorMessage(error) ?? "No se pudo completar la operación." });
    }
  }

  function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void update("invite", email);
  }

  return <section className="panel dossier-mail-panel" aria-labelledby="dossier-invite-heading">
    <header className="panel-heading">
      <div>
        <div className="eyebrow">ACCESO AL EXPEDIENTE</div>
        <h2 id="dossier-invite-heading">Invitar usuarios de {organization.name}</h2>
        <p>El invitado podrá consultar y cargar evidencias solo en este expediente. No tendrá permisos de auditoría.</p>
      </div>
    </header>
    <form className="organization-form invitation-form" onSubmit={invite}>
      <div className="invitation-field">
        <label htmlFor="dossier-invite-email">Correo del invitado</label>
        <input id="dossier-invite-email" type="email" autoComplete="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} required />
      </div>
      <button className="primary-button small" type="submit" disabled={mutation.isPending}>Enviar invitación</button>
    </form>
    {invitations.length > 0 && <ul className="dossier-access-list">{invitations.map(({ email: address, accepted, expiresAt }) => <li key={address}>
      <span><strong>{address}</strong><small>{accepted ? "Acceso activo" : Date.parse(expiresAt) > Date.now() ? "Pendiente de aceptar" : "Invitación vencida"}</small></span>
      <div className="organization-form-actions">{!accepted && <button type="button" className="outline-button small" disabled={mutation.isPending} onClick={() => void update("invite", address)}>Reenviar</button>}<button type="button" className="outline-button small" disabled={mutation.isPending} onClick={() => void update("revoke", address)}>{accepted ? "Retirar acceso" : "Cancelar invitación"}</button></div>
    </li>)}</ul>}
    {result && <p className={result.error ? "form-error" : "registration-notice"} role={result.error ? "alert" : "status"}>{result.message}</p>}
  </section>;
}
