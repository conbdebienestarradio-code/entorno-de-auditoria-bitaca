import { useEffect, useMemo, useState, type FormEvent } from "react";
import { IconArrowRight, IconDownload, IconLock, IconUpload } from "@tabler/icons-react";
import { getPaymentProofs, reviewPaymentProof, setPaymentAvailability, uploadPaymentProof, type PaymentProof } from "@/lib/payments";

type TariffRange = { minimumRevenue: number; maximumRevenue: number | null; applicationFee: number; annualCertificationFee: number };
type Dossier = { id: string; applicationPaymentStatus: string; certificationPaymentStatus: string } | null;
type PaymentType = PaymentProof["paymentType"];

const paymentNames: Record<PaymentType, string> = { application: "Aplicación", certification: "Certificación" };
const paymentStatusLabels: Record<string, string> = { no_habilitado: "No habilitado", pendiente_pago: "Pendiente de pago", pendiente_revision: "Pendiente de revisión", validado: "Validado", rechazado: "Rechazado" };

export default function PaymentWorkspace({ organization, dossier, tariffs, isAdmin, canReview, onUpdated }: {
  organization: { id: string; name: string; annualRevenue: string | null } | null;
  dossier: Dossier;
  tariffs: { currency: string | null; ranges: TariffRange[] | null } | null;
  isAdmin: boolean;
  canReview: boolean;
  onUpdated: () => void;
}) {
  const [proofs, setProofs] = useState<PaymentProof[]>([]);
  const [files, setFiles] = useState<Partial<Record<PaymentType, File>>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const revenue = organization?.annualRevenue ? Number(organization.annualRevenue) : Number.NaN;
  const tariff = useMemo(() => Number.isFinite(revenue) ? tariffs?.ranges?.find((range) => revenue >= range.minimumRevenue && (range.maximumRevenue === null || revenue <= range.maximumRevenue)) ?? null : null, [revenue, tariffs]);

  const refreshProofs = async (organizationId: string) => {
    setLoading(true);
    try {
      const result = await getPaymentProofs(organizationId);
      setProofs(result.proofs);
      setError("");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "No se pudieron consultar los comprobantes.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setProofs([]);
    if (!organization?.id) return;
    let active = true;
    getPaymentProofs(organization.id).then(({ proofs: loaded }) => {
      if (active) { setProofs(loaded); setError(""); }
    }).catch((loadError) => {
      if (active) setError(loadError instanceof Error ? loadError.message : "No se pudieron consultar los comprobantes.");
    }).finally(() => { if (active) setLoading(false); });
    setLoading(true);
    return () => { active = false; };
  }, [organization?.id]);

  const amountFor = (type: PaymentType) => type === "application" ? tariff?.applicationFee : tariff?.annualCertificationFee;
  const paymentStatusFor = (type: PaymentType) => type === "application" ? dossier?.applicationPaymentStatus ?? "no_habilitado" : dossier?.certificationPaymentStatus ?? "no_habilitado";
  const latestProof = (type: PaymentType) => [...proofs].reverse().find((proof) => proof.paymentType === type);
  const formatAmount = (type: PaymentType) => {
    const amount = amountFor(type);
    if (!amount || !tariffs?.currency) return "Costo no disponible";
    return new Intl.NumberFormat("es", { style: "currency", currency: tariffs.currency }).format(amount);
  };

  const submitProof = async (event: FormEvent<HTMLFormElement>, type: PaymentType) => {
    event.preventDefault();
    if (!organization || !files[type]) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await uploadPaymentProof(organization.id, type, files[type]!);
      setFiles((current) => ({ ...current, [type]: undefined }));
      setNotice(result.proof.notificationStatus === "enviado" ? "Comprobante recibido; el equipo CBDB debe revisar el pago." : "Comprobante guardado. El aviso por correo no pudo enviarse; CBDB puede revisarlo desde el portal.");
      await refreshProofs(organization.id);
      onUpdated();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "No se pudo cargar el comprobante.");
    } finally {
      setBusy(false);
    }
  };

  const changeAvailability = async (type: PaymentType, enabled: boolean) => {
    if (!organization) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await setPaymentAvailability(organization.id, type, enabled);
      setNotice(`${paymentNames[type]}: ${enabled ? "pago habilitado" : "pago deshabilitado"}.`);
      onUpdated();
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "No se pudo actualizar el pago.");
    } finally {
      setBusy(false);
    }
  };

  const submitReview = async (proof: PaymentProof, status: "validado" | "rechazado") => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await reviewPaymentProof(proof.id, status, notes[proof.id] ?? "");
      setNotice(status === "validado" ? "Pago validado manualmente." : "Comprobante rechazado; la empresa podrá enviar otro.");
      setNotes((current) => ({ ...current, [proof.id]: "" }));
      if (organization) await refreshProofs(organization.id);
      onUpdated();
    } catch (reviewError) {
      setError(reviewError instanceof Error ? reviewError.message : "No se pudo guardar la revisión.");
    } finally {
      setBusy(false);
    }
  };

  if (!organization) return <div className="empty-panel"><div className="empty-icon"><IconLock size={23} /></div><h2>Selecciona una empresa</h2><p>El expediente y sus pagos aparecerán al elegir una organización.</p></div>;

  return <div className="manual-payment-workspace">
    {isAdmin && <section className="payment-admin-controls"><div className="eyebrow">HABILITACIÓN ADMINISTRATIVA</div><p>Activa cada concepto únicamente cuando corresponda al expediente.</p>{(["application", "certification"] as PaymentType[]).map((type) => <div className="payment-admin-row" key={type}><span><strong>{paymentNames[type]}</strong><small>{paymentStatusLabels[paymentStatusFor(type)] ?? paymentStatusFor(type)}</small></span><button type="button" className="outline-button small" disabled={busy || !dossier || ["pendiente_revision", "validado"].includes(paymentStatusFor(type)) || (type === "certification" && dossier.applicationPaymentStatus !== "validado" && paymentStatusFor(type) === "no_habilitado")} onClick={() => changeAvailability(type, paymentStatusFor(type) === "no_habilitado" || paymentStatusFor(type) === "rechazado")}>{paymentStatusFor(type) === "pendiente_revision" ? "En revisión" : paymentStatusFor(type) === "validado" ? "Validado" : paymentStatusFor(type) === "no_habilitado" || paymentStatusFor(type) === "rechazado" ? "Habilitar" : "Deshabilitar"}</button></div>)}</section>}
    <div className="payment-proof-cards">{(["application", "certification"] as PaymentType[]).map((type) => {
      const status = paymentStatusFor(type);
      const proof = latestProof(type);
      const amount = amountFor(type);
      const uploadAvailable = status !== "no_habilitado" && status !== "validado" && status !== "pendiente_revision" && Boolean(amount && tariffs?.currency);
      return <section className="payment-proof-card" key={type}>
        <div className="payment-proof-card-heading"><div><div className="eyebrow">{paymentNames[type].toUpperCase()}</div><h3>{formatAmount(type)}</h3></div><span className={`payment-status-pill payment-status-${status}`}>{paymentStatusLabels[status] ?? status}</span></div>
        {status === "no_habilitado" && <p>El equipo CBDB habilitará este concepto cuando corresponda al proceso.</p>}
        {status === "pendiente_pago" && <p>Adjunta el comprobante del pago indicado. El archivo solo será visible para tu organización y CBDB.</p>}
        {status === "pendiente_revision" && <p>El comprobante está en revisión manual. No se ha confirmado el pago.</p>}
        {status === "rechazado" && <p>{proof?.reviewNote || "El comprobante fue rechazado. Puedes enviar uno nuevo."}</p>}
        {status === "validado" && <p>El equipo CBDB confirmó este pago el {proof?.reviewedAt ? new Date(proof.reviewedAt).toLocaleDateString("es") : ""}.</p>}
        {uploadAvailable && <form className="payment-proof-upload" onSubmit={(event) => submitProof(event, type)}><label>Comprobante (PDF, JPG o PNG, máximo 8 MB)<input required type="file" accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png" disabled={busy} onChange={(event) => setFiles((current) => ({ ...current, [type]: event.target.files?.[0] }))} /></label><button type="submit" className="primary-button small" disabled={busy || !files[type]}><IconUpload size={16} />{busy ? "Enviando…" : "Enviar comprobante"}</button></form>}
        {proof && <div className="payment-proof-meta"><span>{proof.fileName} · {new Date(proof.submittedAt).toLocaleString("es")}</span><a className="outline-button small" href={`/api/payment-proofs/${encodeURIComponent(proof.id)}`}><IconDownload size={15} /> Ver comprobante</a><small>{proof.notificationStatus === "enviado" ? "Aviso enviado a CBDB" : "Aviso por correo pendiente"}</small></div>}
      </section>;
    })}</div>
    {proofs.length > 0 && <section className="payment-history"><div className="eyebrow">HISTORIAL DE COMPROBANTES</div>{[...proofs].reverse().map((proof) => <article className="payment-history-item" key={proof.id}><div><strong>{paymentNames[proof.paymentType]} · {proof.amount} {tariffs?.currency ?? ""}</strong><span>{new Date(proof.submittedAt).toLocaleString("es")} · {proof.submittedBy}</span>{proof.reviewNote && <small>Nota CBDB: {proof.reviewNote}</small>}</div><span className={`payment-status-pill payment-status-${proof.status}`}>{paymentStatusLabels[proof.status] ?? proof.status}</span><a className="outline-button small" href={`/api/payment-proofs/${encodeURIComponent(proof.id)}`}><IconDownload size={15} /> Descargar</a></article>)}</section>}
    {canReview && proofs.filter((proof) => proof.status === "pendiente_revision").length > 0 && <section className="payment-review-list"><div className="eyebrow">REVISIÓN DE CBDB</div><h3>Comprobantes pendientes</h3>{proofs.filter((proof) => proof.status === "pendiente_revision").map((proof) => <article className="payment-review-item" key={proof.id}><div><strong>{paymentNames[proof.paymentType]} · {organization.name}</strong><span>{proof.amount} {tariffs?.currency ?? ""} · {proof.submittedBy} · {new Date(proof.submittedAt).toLocaleString("es")}</span><a href={`/api/payment-proofs/${encodeURIComponent(proof.id)}`}><IconDownload size={15} /> Descargar archivo</a></div><label>Nota de revisión<textarea maxLength={1000} rows={2} value={notes[proof.id] ?? ""} onChange={(event) => setNotes((current) => ({ ...current, [proof.id]: event.target.value }))} /></label><div className="payment-review-actions"><button type="button" className="outline-button small" disabled={busy} onClick={() => submitReview(proof, "rechazado")}>Rechazar</button><button type="button" className="primary-button small" disabled={busy} onClick={() => submitReview(proof, "validado")}>Validar pago <IconArrowRight size={15} /></button></div></article>)}</section>}
    {loading && <p className="tariff-field-hint">Consultando comprobantes…</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
    {notice && <p className="tariff-success" role="status">{notice}</p>}
  </div>;
}
