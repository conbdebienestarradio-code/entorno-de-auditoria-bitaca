import { useState, type FormEvent } from "react";
import { useActionMutation } from "@agent-native/core/client/hooks";

export type OrganizationRegistrationSummary = {
  id: string;
  name: string;
  entityType: string | null;
  hasRif: boolean | null;
  rifPresent: boolean;
  workerCountPresent: boolean;
  annualRevenuePresent: boolean;
  registrationDetailsCompleted: boolean;
};

type Props = { organization: OrganizationRegistrationSummary; canEdit: boolean; onUpdated: () => void };

export default function OrganizationRegistrationDetails({ organization, canEdit, onUpdated }: Props) {
  const completeDetails = useActionMutation("complete-organization-details");
  const [entityType, setEntityType] = useState<"empresa" | "emprendimiento" | "">("");
  const [hasRif, setHasRif] = useState<"yes" | "no" | "">("");
  const [rif, setRif] = useState("");
  const [workerCount, setWorkerCount] = useState("");
  const [annualRevenue, setAnnualRevenue] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const needsEntityType = !organization.entityType;
  const needsRifAnswer = organization.hasRif === null;
  const needsRifNumber = (organization.hasRif === true && !organization.rifPresent) || (needsRifAnswer && hasRif === "yes");
  const needsWorkerCount = !organization.workerCountPresent;
  const needsAnnualRevenue = !organization.annualRevenuePresent;
  const complete = saved || organization.registrationDetailsCompleted;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    try {
      await completeDetails.mutateAsync({
        organizationId: organization.id,
        ...(needsEntityType && entityType ? { entityType } : {}),
        ...(needsRifAnswer ? { hasRif: hasRif === "yes" } : {}),
        ...(needsRifNumber ? { rif: rif.trim().toUpperCase() } : {}),
        ...(needsWorkerCount ? { workerCount: Number(workerCount) } : {}),
        ...(needsAnnualRevenue ? { annualRevenue: Number(annualRevenue) } : {}),
      });
      setSaved(true);
      setRif("");
      setAnnualRevenue("");
      onUpdated();
    } catch {
      setError("No se pudieron guardar los datos pendientes. Actualiza la página e inténtalo nuevamente.");
    }
  };

  return <section className="panel registration-details-card">
    <div className="panel-heading"><div><div className="eyebrow">DATOS DEL EXPEDIENTE</div><h2>{organization.name}</h2><p>Completa únicamente la información que aún falta.</p></div></div>
    <p className="registration-details-privacy">El RIF y los ingresos solo se muestran a personas autorizadas. Una vez guardados, estos datos no pueden editarse.</p>
    {complete ? <div className="registration-details-complete" role="status"><strong>Datos de registro protegidos</strong><span>La información está guardada y solo se muestra a personas autorizadas.</span></div> : !canEdit ? <div className="registration-details-complete"><strong>Información pendiente</strong><span>La persona responsable de esta organización debe completar los datos faltantes.</span></div> : <form className="registration-details-form" onSubmit={submit}>
      {needsEntityType && <label htmlFor="profile-entity-type">Tipo de organización<select id="profile-entity-type" required value={entityType} onChange={(event) => setEntityType(event.target.value as "empresa" | "emprendimiento" | "")}><option value="">Selecciona una opción</option><option value="empresa">Empresa</option><option value="emprendimiento">Emprendimiento</option></select></label>}
      {needsRifAnswer && <fieldset className="organization-rif-field"><legend>¿El {entityType || organization.entityType || "negocio"} cuenta con RIF?</legend><div className="organization-rif-options"><label><input type="radio" name={`profile-rif-${organization.id}`} value="yes" required checked={hasRif === "yes"} onChange={() => setHasRif("yes")} />Sí</label><label><input type="radio" name={`profile-rif-${organization.id}`} value="no" checked={hasRif === "no"} onChange={() => { setHasRif("no"); setRif(""); }} />No</label></div></fieldset>}
      {needsRifNumber && <label htmlFor="profile-rif">Número de RIF<input id="profile-rif" required maxLength={11} pattern="[JGVEP]-[0-9]{9}" value={rif} onChange={(event) => setRif(event.target.value.toUpperCase())} placeholder="Ej. J-123456789" /></label>}
      {needsWorkerCount && <label htmlFor="profile-worker-count">Número de trabajadores<input id="profile-worker-count" type="number" required min="0" step="1" value={workerCount} onChange={(event) => setWorkerCount(event.target.value)} placeholder="Ej. 25" /></label>}
      {needsAnnualRevenue && <label htmlFor="profile-annual-revenue">Monto final de ingresos al cierre del año a auditar<input id="profile-annual-revenue" type="number" required min="0" step="0.01" value={annualRevenue} onChange={(event) => setAnnualRevenue(event.target.value)} placeholder="Monto en moneda local" /></label>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="primary-button" type="submit" disabled={completeDetails.isPending}>{completeDetails.isPending ? "Guardando…" : "Guardar y proteger datos"}<span aria-hidden="true">→</span></button>
    </form>}
  </section>;
}
