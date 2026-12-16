import { actionErrorMessage, useActionMutation, useActionQuery } from "@agent-native/core/client/hooks";
import { recheckSessionAfterUnauthorized, useSession } from "@agent-native/core/client/use-session";
import type { getCertificationDashboard } from "../../actions/get-certification-dashboard";
import type { getPortalAccountAccess } from "../../server/portal-organizations";
import type { getEvidenceNotifications } from "../../server/routes/api/dossier-evidence-notifications.get";
import { signOutFromPortal } from "@/lib/supabase-auth";
import PortalAdminWorkspace from "@/components/portal-admin-workspace";
import OrganizationRegistrationDetails from "@/components/organization-registration-details";
import DirectoryProfileEditor, { DirectoryProfileFields } from "@/components/directory-profile-editor";
import { emptyDirectoryProfile } from "@/lib/directory-profile";
import BitaReportPanel from "@/components/bita-report-panel";
import BitaRequirementsPanel from "@/components/bita-requirements-panel";
import RifDocumentPanel from "@/components/rif-document-panel";
import DossierEvidencePanel, { DossierEvidenceStatus } from "@/components/dossier-evidence-panel";
import DossierEvidenceDownload from "@/components/dossier-evidence-download";
import DossierInvitationsPanel from "@/components/dossier-invitations-panel";
import PaymentWorkspace, { paymentStatusLabels } from "@/components/payment-workspace";
import { formatBitaReportScore, uploadBitaReport } from "@/lib/bita-report";
import { IconArrowRight, IconBell, IconBook2, IconBuilding, IconChevronDown, IconChevronRight, IconClock, IconCreditCard, IconDownload, IconFileCheck, IconFileText, IconHelpCircle, IconLayoutDashboard, IconLock, IconMenu2, IconSearch, IconShieldCheck, IconUpload, IconX } from "@tabler/icons-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router";
import { email as emailSchema } from "zod/v4-mini";
import { APP_TITLE } from "@/lib/app-config";

const portalNavigation = {
  Inicio: { slug: "inicio", icon: IconLayoutDashboard },
  Expediente: { slug: "expediente", icon: IconFileText },
  Pagos: { slug: "pagos", icon: IconCreditCard },
  Certificación: { slug: "certificacion", icon: IconShieldCheck },
  "Perfil institucional": { slug: "perfil", icon: IconBuilding },
  Auditoría: { slug: "auditoria", icon: IconShieldCheck },
  Administración: { slug: "administracion", icon: IconLock },
};
type PortalSection = keyof typeof portalNavigation;
type PortalResponseIdentity = { email: string; userId: string };
type InvitationNotifications = PortalResponseIdentity & { invitations: { id: string; organizationName: string }[] };
type EvidenceNotifications = Awaited<ReturnType<typeof getEvidenceNotifications>>;
const evidenceNotificationsPath = "/api/dossier-evidence-notifications";
type PortalAccountAccess = Awaited<ReturnType<typeof getPortalAccountAccess>> & PortalResponseIdentity;
type PortalDashboard = Awaited<ReturnType<typeof getCertificationDashboard>> & PortalResponseIdentity;
const portalSections = Object.keys(portalNavigation) as PortalSection[];
const guestSections: PortalSection[] = ["Inicio", "Expediente", "Pagos", "Perfil institucional"];

type Area = "Todas" | "Gobernanza" | "Trabajadores" | "Comunidad" | "Medio Ambiente" | "Clientes";
const areas: Area[] = ["Todas", "Gobernanza", "Trabajadores", "Clientes", "Comunidad", "Medio Ambiente"];
const impactAreas = areas.filter((area): area is Exclude<Area, "Todas"> => area !== "Todas");
const areaColors: Record<string, string> = {
  Gobernanza: "area-green",
  Trabajadores: "area-blue",
  Comunidad: "area-violet",
  "Medio Ambiente": "area-amber",
  Clientes: "area-rose",
};

async function loadPortalData<T extends PortalResponseIdentity>(url: string, account: { email?: string; userId?: string } | null, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal });
  if (response.status === 401) recheckSessionAfterUnauthorized();
  if (!response.ok) throw new Error("No se pudo consultar el portal.");
  const data: T = await response.json();
  if (!account?.userId || data.userId !== account.userId || data.email.toLowerCase() !== account.email?.toLowerCase()) {
    recheckSessionAfterUnauthorized();
    throw new Error("La cuenta activa cambió.");
  }
  return data;
}

function evidenceNoticeLabel(count: number) {
  return `${count} ${count === 1 ? "aviso" : "avisos"} de evidencia`;
}

export function meta() {
  return [
    { title: APP_TITLE },
    { name: "description", content: "Portal privado de certificación de Empresa Con B de Bienestar" },
  ];
}

const dossierMailAddress = emailSchema();

function DossierRequirementsMail({ organization, dossierId, requestedCodes, legacyRequestedCount, updatingRequirements }: {
  organization: { id: string; name: string; ownerEmail: string };
  dossierId: string;
  requestedCodes: string[];
  legacyRequestedCount: number;
  updatingRequirements: boolean;
}) {
  const notifyRequirements = useActionMutation("notify-dossier-requirements", { skipActionQueryInvalidation: true });
  const [recipient, setRecipient] = useState("");
  const [copyPrimary, setCopyPrimary] = useState(false);
  const [result, setResult] = useState<{ sent: boolean; message: string } | null>(null);
  const count = requestedCodes.length;
  const blocked = !count || legacyRequestedCount > 0 || updatingRequirements;
  const address = recipient.trim();
  const primary = organization.ownerEmail.trim();
  const validPrimary = dossierMailAddress.safeParse(primary).success;
  const validRecipient = dossierMailAddress.safeParse(address).success;
  const isPrimary = validPrimary && primary.toLowerCase() === address.toLowerCase();
  const canSend = !blocked && !notifyRequirements.isPending && validRecipient;

  function changeRecipient(value: string) {
    setRecipient(value);
    setCopyPrimary(false);
    setResult(null);
  }

  async function sendRequirements(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSend) return;
    setResult(null);
    try {
      const { notifiedCount, recipients } = await notifyRequirements.mutateAsync({
        organizationId: organization.id,
        dossierId,
        expectedCodes: requestedCodes,
        requestId: crypto.randomUUID(),
        delivery: isPrimary ? { mode: "primary" } : { mode: copyPrimary && validPrimary ? "both" : "alternate", email: address },
      });
      setResult({ sent: true, message: `Se envió la lista de ${notifiedCount === 1 ? "1 requisito" : `${notifiedCount} requisitos`} a ${recipients.join(" y ")}.` });
    } catch (error) {
      setResult({ sent: false, message: actionErrorMessage(error) ?? "No se pudo confirmar el envío de la lista." });
    }
  }

  return <section className="panel dossier-mail-panel" aria-labelledby="audit-mail-heading">
    <div className="panel-heading">
      <div><div className="eyebrow">LISTA FINAL DEL EXPEDIENTE</div><h2 id="audit-mail-heading">Enviar lista de requisitos</h2><p>{legacyRequestedCount ? "Revisa las solicitudes heredadas en Auditoría antes de enviar la lista final." : !count ? "Primero solicita los documentos que correspondan en Auditoría." : `El correo incluye ${count === 1 ? "el requisito solicitado" : `los ${count} requisitos solicitados`} para ${organization.name}, aunque hayas aplicado filtros en el expediente.`}</p></div>
    </div>
    <form className="dossier-mail-form" onSubmit={sendRequirements}>
      <fieldset className="dossier-mail-fields" disabled={blocked || notifyRequirements.isPending}>
        <div className="dossier-mail-field">
          <div className="dossier-mail-recipient-label">
            <label htmlFor="dossier-mail-recipient">Enviar a</label>
            {validPrimary && !isPrimary && <button className="text-action" type="button" onClick={() => changeRecipient(primary)}>Usar correo principal</button>}
          </div>
          <input id="dossier-mail-recipient" type="email" autoComplete="off" maxLength={254} required value={recipient} placeholder="nombre@empresa.com" aria-describedby="dossier-mail-help" onChange={(event) => changeRecipient(event.target.value)} />
          <small id="dossier-mail-help">{address && !validRecipient ? "Escribe una dirección de correo válida." : "Verifica el destinatario. Enviar la lista no concede acceso al expediente."}</small>
        </div>
        {validPrimary && validRecipient && !isPrimary && <label className="dossier-mail-copy"><input type="checkbox" checked={copyPrimary} onChange={(event) => { setCopyPrimary(event.target.checked); setResult(null); }} /><span>Enviar también al correo principal: <strong>{primary}</strong></span></label>}
      </fieldset>
      <button className="primary-button small" type="submit" disabled={!canSend}>{notifyRequirements.isPending ? "Enviando…" : result?.sent ? "Reenviar lista por correo" : "Enviar lista por correo"}</button>
    </form>
    {result && <p className={result.sent ? "registration-notice" : "form-error"} role={result.sent ? "status" : "alert"}>{result.message}</p>}
  </section>;
}

export default function HomeRoute() {
  const { session } = useSession();
  const accountEmail = session?.email;
  const accountId = session?.userId;
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedOrganizationId = searchParams.get("empresa") ?? "";
  const selectedSection = portalSections.find((section) => portalNavigation[section].slug === searchParams.get("vista")) ?? "Inicio";
  const notificationsOpen = searchParams.get("notificaciones") === "1";
  const focusRequirement = useCallback((heading: HTMLElement | null) => {
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: "center" });
  }, []);
  const updatePortalLocation = useCallback(({ organizationId, section, notifications, requirementId }: { organizationId?: string | null; section?: PortalSection; notifications?: boolean; requirementId?: string }) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (organizationId) next.set("empresa", organizationId);
      else if (organizationId === null) next.delete("empresa");
      if (section) next.set("vista", portalNavigation[section].slug);
      if (section || organizationId !== undefined) next.delete("requisito");
      if (requirementId) next.set("requisito", requirementId);
      if (notifications === true) next.set("notificaciones", "1");
      else if (notifications === false) next.delete("notificaciones");
      return next;
    }, { replace: true, preventScrollReset: true });
  }, [setSearchParams]);
  const setActiveNav = (section: PortalSection) => updatePortalLocation({ section });
  const [showCreateOrganization, setShowCreateOrganization] = useState(false);
  const { data: roleData, isFetching: rolesLoading, error: rolesError, refetch: refetchRoles } = useQuery({
    queryKey: ["portal-account", accountEmail, accountId],
    queryFn: ({ signal }) => loadPortalData<PortalAccountAccess>("/api/portal-account", session, signal),
    enabled: Boolean(accountEmail && accountId),
    refetchOnWindowFocus: true,
  });
  const organizations = roleData?.organizations ?? [];
  const soleOrganization = organizations.length === 1 ? organizations[0] : undefined;
  const selectedOrganizationId = soleOrganization?.id ?? requestedOrganizationId;
  const focusedRequirementId = selectedOrganizationId === requestedOrganizationId ? searchParams.get("requisito") : null;
  const { data: dashboard, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ["portal-dossier", accountEmail, accountId, selectedOrganizationId],
    queryFn: ({ signal }) => loadPortalData<PortalDashboard>(
      selectedOrganizationId ? `/api/portal-dossier?${new URLSearchParams({ organizationId: selectedOrganizationId })}` : "/api/portal-dossier",
      session,
      signal,
    ),
    enabled: Boolean(roleData) && selectedSection !== "Administración",
    refetchInterval: selectedSection === "Expediente" || selectedSection === "Auditoría" ? 30_000 : false,
    refetchOnWindowFocus: true,
  });
  const mismatchedDashboard = Boolean(dashboard && (
    (selectedOrganizationId && dashboard.organization?.id !== selectedOrganizationId) ||
    (dashboard.dossier && dashboard.dossier.organizationId !== dashboard.organization?.id)
  ));
  const data = mismatchedDashboard ? undefined : dashboard;
  const loadingCompany = (!roleData && !rolesError) || isLoading || (mismatchedDashboard && isFetching);
  const companyNotFound = Boolean(selectedOrganizationId && dashboard && !isFetching && !dashboard.organizations.some(({ id }) => id === selectedOrganizationId));
  const companyUnavailable = !data && Boolean(error || (mismatchedDashboard && !isFetching));
  const { data: invitationNotifications, error: notificationsError, isFetching: notificationsLoading, refetch: refreshNotifications } = useQuery({
    queryKey: ["dossier-invitation-notifications", accountEmail, accountId],
    queryFn: ({ signal }) => loadPortalData<InvitationNotifications>("/api/dossier-invitation-notifications", session, signal),
    enabled: Boolean(accountEmail && accountId),
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
  const pendingInvitations = invitationNotifications?.invitations ?? [];
  const organizationListStatus = roleData ? `${organizations.length} empresas disponibles` : rolesError ? "No se pudo consultar la lista" : "Consultando empresas…";
  const queryClient = useQueryClient();
  const refreshCompanyRequirements = (organizationId: string) => queryClient.invalidateQueries({
    queryKey: ["portal-dossier", accountEmail, accountId, organizationId],
    exact: true,
  });
  const createOrganization = useActionMutation("create-organization");
  const setDossierRequirement = useActionMutation("set-dossier-requirement", {
    skipActionQueryInvalidation: true,
    onSuccess: (_, { organizationId }) => refreshCompanyRequirements(organizationId),
  });
  const assignedRoles = roleData?.roles ?? [];
  const isAuditor = assignedRoles.includes("auditor");
  const isAdmin = assignedRoles.includes("admin");
  const canAudit = isAuditor || isAdmin;
  const notificationOrganization = selectedSection === "Auditoría" && organizations.some(({ id }) => id === selectedOrganizationId) ? selectedOrganizationId : undefined;
  const evidenceNotificationKey = ["dossier-evidence-notifications", accountEmail, accountId] as const;
  const evidenceNotifications = useQuery({
    queryKey: [...evidenceNotificationKey, notificationOrganization],
    queryFn: ({ signal }) => loadPortalData<EvidenceNotifications>(
      notificationOrganization ? `${evidenceNotificationsPath}?${new URLSearchParams({ organizationId: notificationOrganization })}` : evidenceNotificationsPath,
      session,
      signal,
    ),
    enabled: canAudit,
    staleTime: 0,
    placeholderData: (previous, query) => query && query.queryKey[1] === accountEmail && query.queryKey[2] === accountId ? previous : undefined,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });
  const pendingEvidenceCompanies = canAudit ? evidenceNotifications.data?.companies ?? [] : [];
  const pendingEvidenceCounts = new Map(pendingEvidenceCompanies.map(({ id, pending }) => [id, pending]));
  const notificationCount = pendingInvitations.length + pendingEvidenceCompanies.reduce((total, company) => total + company.pending, 0);
  const markEvidenceSeen = useMutation({
    mutationFn: async ({ evidenceId }: { evidenceId: string; organizationId: string; requirementId: string }) => {
      const response = await fetch(evidenceNotificationsPath, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ evidenceId }),
      });
      if (response.status === 401) recheckSessionAfterUnauthorized();
      if (!response.ok) throw new Error("No se pudo marcar el aviso como visto. Inténtalo de nuevo.");
    },
    onSuccess: async (_, { organizationId }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: evidenceNotificationKey }),
        refreshCompanyRequirements(organizationId),
      ]);
    },
  });
  const roleLabels = [isAdmin ? "Administrador" : null, isAuditor ? "Auditor" : null].filter(Boolean);
  const roleStatus = roleLabels.length ? roleLabels.join(" · ") : roleData ? null : rolesError ? "Permisos sin confirmar" : "Consultando permisos…";
  const isDossierGuest = selectedSection !== "Administración" && !canAudit && (data?.isDossierGuest ?? false);
  const activeNav = isDossierGuest && !guestSections.includes(selectedSection) ? "Inicio" : selectedSection;
  const [activeArea, setActiveArea] = useState<Area>("Todas");
  const [search, setSearch] = useState("");
  function openDossierRequirement(requirementId?: string) {
    setSearch("");
    setActiveArea("Todas");
    updatePortalLocation({ section: "Expediente", requirementId });
    if (requirementId) void refetch({ cancelRefetch: false });
  }
  const [orgName, setOrgName] = useState("");
  const [sector, setSector] = useState("");
  const [entityType, setEntityType] = useState<"empresa" | "emprendimiento" | "">("");
  const [hasRif, setHasRif] = useState<"yes" | "no" | "">("");
  const [rif, setRif] = useState("");
  const [workerCount, setWorkerCount] = useState("");
  const [annualRevenue, setAnnualRevenue] = useState("");
  const [bitaReportFile, setBitaReportFile] = useState<File | null>(null);
  const [directoryDraft, setDirectoryDraft] = useState(emptyDirectoryProfile);
  const [readingDirectoryLogo, setReadingDirectoryLogo] = useState(false);
  const [registrationNotice, setRegistrationNotice] = useState("");
  const [organizationMenuOpen, setOrganizationMenuOpen] = useState(false);
  const [formError, setFormError] = useState("");
  const [requirementError, setRequirementError] = useState<{ dossierId: string; message: string } | null>(null);
  const [certificationSaving, setCertificationSaving] = useState(false);
  const [certificationError, setCertificationError] = useState("");
  const [certificationNotice, setCertificationNotice] = useState("");
  const [expandedAuditAreas, setExpandedAuditAreas] = useState<Set<Exclude<Area, "Todas">>>(() => new Set());
  const [mobileOpen, setMobileOpen] = useState(false);
  const notificationButton = useRef<HTMLButtonElement>(null);
  const [acceptingInvitationId, setAcceptingInvitationId] = useState<string>();
  const [invitationError, setInvitationError] = useState("");
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const requirements = data?.requirements ?? [];
  const requestedRequirements = useMemo(() => requirements.filter(({ required }) => required), [requirements]);
  const approvedRequirementsCount = requestedRequirements.filter(({ evidenceReview }) => evidenceReview?.status === "aprobado").length;
  const filteredRequirements = useMemo(() => requestedRequirements.filter((item) => {
    const matchesArea = activeArea === "Todas" || item.area === activeArea;
    const matchesSearch = `${item.title} ${item.area} ${item.code}`.toLowerCase().includes(search.toLowerCase());
    return matchesArea && matchesSearch;
  }), [requestedRequirements, activeArea, search]);
  const groupedRequirements = useMemo(() => impactAreas.map((area) => ({ area, requirements: filteredRequirements.filter((item) => item.area === area) })).filter((group) => group.requirements.length), [filteredRequirements]);
  const areasCount = new Set(requirements.map((item) => item.area)).size;
  const organization = data?.organization;
  const dossier = data?.dossier;
  const dossierInProgress = dossier?.status === "en_curso" || dossier?.status === "borrador";
  const dossierStatusLabel = dossierInProgress ? "En curso" : dossier?.status.replace(/_/g, " ") ?? "Sin expediente";
  const bitaAuditValidated = data?.bitaAuditStatus === "validado";
  const bitaReviewedAt = data?.bitaReport?.reviewedAt;
  const selectedCompany = organization ?? organizations.find(({ id }) => id === selectedOrganizationId);
  const selectedCompanyNoticeCount = pendingEvidenceCounts.get(selectedCompany?.id ?? "") ?? 0;
  const companyEvidenceNotices = organization && evidenceNotifications.data?.organizationId === organization.id ? evidenceNotifications.data?.files ?? [] : [];
  const requestedCodes = requestedRequirements.map(({ code }) => code).sort();
  const legacyRequestedCount = data?.legacyRequestedCount ?? 0;
  const isOrganizationOwner = Boolean(organization && accountEmail?.toLowerCase() === organization.ownerEmail.toLowerCase());
  const canUploadEvidence = isDossierGuest || isOrganizationOwner;
  const canUploadProfileDocuments = canUploadEvidence || isAdmin;
  const evidenceByRequirement = useMemo(() => {
    const grouped = new Map<string, NonNullable<typeof data>["evidenceFiles"]>();
    for (const file of data?.evidenceFiles ?? []) {
      const files = grouped.get(file.requirementId);
      if (files) files.push(file);
      else grouped.set(file.requirementId, [file]);
    }
    return grouped;
  }, [data?.evidenceFiles]);
  const canDownloadCertificationSeal = Boolean(organization?.certificationStatus === "aprobada" && (isAdmin || accountEmail?.toLowerCase() === organization.ownerEmail.toLowerCase()));

  const canonicalOrganizationId = soleOrganization?.id ?? (!requestedOrganizationId ? organization?.id : undefined);
  useEffect(() => {
    if (selectedSection !== "Administración" && canonicalOrganizationId && canonicalOrganizationId !== requestedOrganizationId) {
      updatePortalLocation({ organizationId: canonicalOrganizationId });
    }
  }, [canonicalOrganizationId, requestedOrganizationId, selectedSection, updatePortalLocation]);

  function openNotifications() {
    setAccountMenuOpen(false);
    setMobileOpen(false);
    setInvitationError("");
    updatePortalLocation({ notifications: true });
    void refreshNotifications({ cancelRefetch: false });
    if (canAudit) void evidenceNotifications.refetch({ cancelRefetch: false });
    notificationButton.current?.focus();
  }

  async function acceptInvitation(invitationId: string) {
    if (acceptingInvitationId) return;
    setAcceptingInvitationId(invitationId);
    setInvitationError("");
    try {
      const response = await fetch("/api/dossier-invitation-accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invitationId }),
      });
      const result = await response.json();
      if (!response.ok || !result.organizationId) {
        setInvitationError(response.status === 409
          ? "Esta invitación ya no está disponible. Si aún necesitas acceso, pide al auditor que la revise."
          : result.error || "No se pudo aceptar la invitación.");
        if (response.status === 409) {
          notificationButton.current?.focus();
          void refreshNotifications({ cancelRefetch: false });
        }
        return;
      }
      window.location.assign(`/portal?empresa=${encodeURIComponent(result.organizationId)}&vista=expediente`);
    } catch {
      setInvitationError("No se pudo aceptar la invitación. Intenta nuevamente.");
    } finally {
      setAcceptingInvitationId(undefined);
    }
  }

  const submitOrganization = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (readingDirectoryLogo || createOrganization.isPending) return;
    setFormError("");
    if (!entityType) {
      setFormError("Selecciona si la organización es Empresa o Emprendimiento.");
      return;
    }
    if (!hasRif) {
      setFormError("Indica si la organización cuenta con RIF.");
      return;
    }
    if (hasRif === "yes" && !/^[JGVEP]-\d{9}$/i.test(rif.trim())) {
      setFormError("Ingresa un RIF válido en el formato J-123456789.");
      return;
    }
    try {
      const hasDirectoryDetails = Boolean(directoryDraft.logo || directoryDraft.website.trim() || directoryDraft.mission.trim() || directoryDraft.vision.trim() || directoryDraft.socials.length);
      const result = await createOrganization.mutateAsync({ name: orgName, sector: sector || undefined, entityType, hasRif: hasRif === "yes", rif: hasRif === "yes" ? rif.trim().toUpperCase() : undefined, workerCount: Number(workerCount), annualRevenue: Number(annualRevenue), ...(hasDirectoryDetails ? { directoryProfile: directoryDraft } : {}) });
      const reportFile = bitaReportFile;
      setShowCreateOrganization(false);
      setOrgName("");
      setSector("");
      setEntityType("");
      setHasRif("");
      setRif("");
      setWorkerCount("");
      setAnnualRevenue("");
      setBitaReportFile(null);
      setDirectoryDraft(emptyDirectoryProfile);
      if (reportFile) {
        setRegistrationNotice("La empresa se creó. Estamos procesando el reporte de Bítaca…");
        try {
          const savedReport = await uploadBitaReport(result.organizationId, reportFile);
          setRegistrationNotice(savedReport.extractedScore
            ? `Reporte de Bítaca guardado. Puntaje detectado: ${savedReport.extractedScore}; pendiente de revisión.`
            : "Reporte de Bítaca guardado; no se detectó el puntaje y queda pendiente de revisión manual.");
        } catch {
          setRegistrationNotice("La empresa se creó, pero el reporte no se pudo cargar. Puedes intentarlo desde Perfil institucional.");
        }
      } else {
        setRegistrationNotice("La empresa y su expediente se crearon correctamente.");
      }
      await refetchRoles();
      updatePortalLocation({ organizationId: result.organizationId, section: "Inicio" });
    } catch (error) {
      setFormError(actionErrorMessage(error) ?? "No se pudo guardar la organización. Intenta nuevamente o contacta al equipo de CBDB.");
    }
  };

  const handleRequirementToggle = async (requirementId: string, required: boolean) => {
    if (!canAudit || !organization || !dossier || loadingCompany || companyUnavailable || setDossierRequirement.isPending) return;
    setRequirementError(null);
    try {
      await setDossierRequirement.mutateAsync({ organizationId: organization.id, dossierId: dossier.id, requirementId, required });
    } catch (error) {
      setRequirementError({ dossierId: dossier.id, message: actionErrorMessage(error) ?? "No se pudo actualizar la solicitud para este expediente." });
    }
  };

  const setCertificationApproval = async (approved: boolean) => {
    if (!organization) return;
    if (!window.confirm(approved ? "¿Publicar la ficha con el nombre, el puntaje final de Auditoría y los datos guardados en Perfil institucional?" : "¿Revocar la certificación, retirar la ficha pública y deshabilitar las descargas del sello?")) return;
    setCertificationSaving(true);
    setCertificationError("");
    setCertificationNotice("");
    try {
      const response = await fetch(`/api/organizations/${encodeURIComponent(organization.id)}/certification-status`, {
        method: "PUT",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approved }),
      });
      const result = await response.json().catch(() => null) as { message?: string } | null;
      if (!response.ok) throw new Error(result?.message ?? "No se pudo actualizar la aprobación.");
      await refetch();
      setCertificationNotice(approved ? "Certificación aprobada y ficha publicada en Empresas certificadas." : "Certificación revocada. Se retiró la ficha pública y se deshabilitaron las descargas del sello.");
    } catch (error) {
      setCertificationError(error instanceof Error ? error.message : "No se pudo actualizar la aprobación.");
    } finally {
      setCertificationSaving(false);
    }
  };

  const toggleAuditArea = (area: Exclude<Area, "Todas">) => {
    setExpandedAuditAreas((current) => {
      const next = new Set(current);
      if (next.has(area)) next.delete(area);
      else next.add(area);
      return next;
    });
  };

  const handleSignOut = async () => {
    if (!window.confirm("¿Seguro que deseas cerrar sesión del portal?")) return;
    setLogoutError("");
    try {
      await signOutFromPortal();
    } catch {
      setLogoutError("No se pudo cerrar la sesión. Intenta nuevamente.");
    }
  };

  return (
    <div className="portal-shell">
      <aside className={`portal-sidebar ${mobileOpen ? "is-open" : ""}`}>
        <div className="brand-lockup">
          <img className="brand-logo" src="https://cdn.builder.io/api/v1/image/assets%2Fa06e37a887ba482b85b94f22d08d4f52%2F0700d508e43543ad9a5d6d97cc65acdd?format=webp&width=800&height=1200" alt="Empresa Con B de Bienestar Certificada" />
          <button className="icon-button sidebar-close" aria-label="Cerrar menú" onClick={() => setMobileOpen(false)}><IconX size={18} /></button>
        </div>
        <div className="brand-caption">PORTAL DE CERTIFICACIÓN</div>
        <div className="workspace-label">EMPRESAS Y EXPEDIENTES</div>
        <div className="org-switcher-wrap"><button className="org-switcher" type="button" aria-label={`Empresa seleccionada: ${selectedCompany?.name ?? "ninguna"}${selectedCompanyNoticeCount ? `, ${evidenceNoticeLabel(selectedCompanyNoticeCount)}` : ""}`} aria-expanded={organizationMenuOpen} aria-controls="org-switcher-menu" onClick={() => setOrganizationMenuOpen((open) => !open)}><span className="org-avatar">{selectedCompany?.name.slice(0, 1).toUpperCase() ?? "O"}</span><span className="org-switcher-copy"><strong>{selectedCompany?.name ?? "Selecciona una empresa"}</strong><small>{organizationListStatus}</small></span>{selectedCompanyNoticeCount > 0 && <span className="evidence-notice-badge" aria-hidden="true">{selectedCompanyNoticeCount}</span>}<IconChevronDown className={`org-switcher-chevron ${organizationMenuOpen ? "is-open" : ""}`} size={16} /></button>{organizationMenuOpen && <div className="org-switcher-menu" id="org-switcher-menu">{organizations.length ? organizations.map((item) => <button className={`org-switcher-option ${selectedCompany?.id === item.id ? "is-selected" : ""}`} type="button" key={item.id} aria-pressed={selectedCompany?.id === item.id} onClick={() => { if (item.id !== selectedOrganizationId) updatePortalLocation({ organizationId: item.id }); setExpandedAuditAreas(new Set()); setActiveArea("Todas"); setSearch(""); setOrganizationMenuOpen(false); setShowCreateOrganization(false); setRegistrationNotice(""); }}><span>{item.name}</span>{pendingEvidenceCounts.has(item.id) ? <span className="evidence-notice-badge" aria-label={evidenceNoticeLabel(pendingEvidenceCounts.get(item.id) ?? 0)}>{pendingEvidenceCounts.get(item.id)}</span> : selectedCompany?.id === item.id && <strong>Seleccionada</strong>}</button>) : <p>{roleData ? "No hay empresas registradas." : organizationListStatus}</p>}</div>}</div>
        {roleData && !isDossierGuest && !loadingCompany && !companyUnavailable && <button className="new-organization-link" type="button" onClick={() => { setShowCreateOrganization(true); setRegistrationNotice(""); setActiveNav("Inicio"); }}>+ Agregar empresa</button>}
        <div className="nav-section-label">PRINCIPAL</div>
        <nav className="side-nav" aria-label="Navegación principal">
          {portalSections.filter((label) => {
            if (isDossierGuest) return guestSections.includes(label);
            if (label === "Auditoría") return canAudit;
            if (label === "Administración") return isAdmin;
            return true;
          }).map((label) => {
            const Icon = portalNavigation[label].icon;
            return <button key={label} className={`nav-item ${activeNav === label ? "active" : ""}`} aria-current={activeNav === label ? "page" : undefined} onClick={() => { setActiveNav(label); setMobileOpen(false); setAccountMenuOpen(false); }}><Icon size={19} stroke={1.7} /><span>{label}</span>{label === "Expediente" && data && !loadingCompany && !companyUnavailable && <span className="nav-badge">{requestedRequirements.length}</span>}{label === "Auditoría" && selectedCompanyNoticeCount > 0 && <span className="nav-badge" aria-label={evidenceNoticeLabel(selectedCompanyNoticeCount)}>{selectedCompanyNoticeCount}</span>}</button>;
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card"><div className="help-icon"><IconHelpCircle size={18} /></div><strong>¿Necesitas ayuda?</strong><p>El equipo CBDB puede orientarte durante tu proceso.</p><span className="help-contact">Consulta los canales de atención publicados por CBDB.</span></div>
          <div className="account-area">
            <button className="profile-row" type="button" aria-expanded={accountMenuOpen} aria-controls="portal-account-menu" onClick={() => setAccountMenuOpen(!accountMenuOpen)}>
              <span className="profile-avatar">{accountEmail?.slice(0, 1).toUpperCase() ?? "U"}</span>
              <span><strong>Mi cuenta</strong>{roleStatus && <small>{roleStatus}</small>}</span>
              <IconChevronDown className="profile-chevron" size={16} />
            </button>
            {accountMenuOpen && <div className="account-menu" id="portal-account-menu">
              <div className="account-menu-heading"><strong>Cuenta del portal</strong><span>{accountEmail ?? "Sesión iniciada"}</span></div>
              {roleStatus && <div className="account-menu-roles" aria-label="Roles asignados">
                {roleLabels.length ? roleLabels.map((role) => <span className="account-role-pill" key={role}>{role}</span>) : <span className="account-role-status">{roleStatus}</span>}
              </div>}
              <button className="account-menu-action" type="button" onClick={openNotifications}>Notificaciones{notificationCount > 0 ? ` (${notificationCount})` : ""}</button>
              {logoutError && <p className="account-menu-error" role="alert">{logoutError}</p>}
              <button className="account-menu-action" type="button" onClick={handleSignOut}>Cerrar sesión</button>
            </div>}
          </div>
        </div>
      </aside>

      <main className="portal-main">
        <header className="topbar"><button className="icon-button mobile-menu" aria-label="Abrir menú" onClick={() => setMobileOpen(true)}><IconMenu2 size={20} /></button><div className="breadcrumbs"><span>Portal privado</span><IconChevronRight size={15} /><strong>{activeNav}</strong></div><div className="topbar-actions"><span className="secure-label"><IconLock size={15} /> Espacio seguro</span><div className="notification-wrap" onKeyDown={(event) => {
            if (event.key === "Escape" && notificationsOpen) {
              updatePortalLocation({ notifications: false });
              notificationButton.current?.focus();
            }
          }}>
            <button ref={notificationButton} className="notification-button" type="button" aria-label={notificationCount ? `Notificaciones (${notificationCount})` : "Notificaciones"} aria-expanded={notificationsOpen} aria-controls={notificationsOpen ? "portal-notifications" : undefined} onClick={() => notificationsOpen ? updatePortalLocation({ notifications: false }) : openNotifications()}>
              <IconBell size={19} />
              {notificationCount > 0 && <span className="notification-count" aria-hidden="true">{notificationCount}</span>}
            </button>
            {notificationsOpen && <section id="portal-notifications" className="notification-popover" aria-labelledby="portal-notifications-heading">
              <h2 id="portal-notifications-heading">Notificaciones</h2>
              {pendingInvitations.length > 0 && <>
                <p>Invitaciones pendientes a expedientes</p>
                <ul className="notification-invitations">{pendingInvitations.map(({ id, organizationName }) => <li key={id}>
                  <strong>{organizationName}</strong>
                  <button className="primary-button small" type="button" disabled={Boolean(acceptingInvitationId)} aria-label={`Aceptar invitación de ${organizationName}`} onClick={() => void acceptInvitation(id)}>{acceptingInvitationId === id ? "Aceptando…" : "Aceptar invitación"}</button>
                </li>)}</ul>
              </>}
              {pendingEvidenceCompanies.length > 0 && <>
                <p>Evidencias nuevas para revisar</p>
                <ul className="notification-invitations">{pendingEvidenceCompanies.map(({ id, name, pending }) => <li key={id}>
                  <button className="evidence-notice-company" type="button" onClick={() => {
                    setShowCreateOrganization(false);
                    setExpandedAuditAreas(new Set());
                    setActiveArea("Todas");
                    setSearch("");
                    setOrganizationMenuOpen(false);
                    updatePortalLocation({ organizationId: id, section: "Auditoría", notifications: false });
                  }}><strong>{name}</strong><span className="evidence-notice-badge" aria-label={evidenceNoticeLabel(pending)}>{pending}</span><IconArrowRight size={15} aria-hidden="true" /></button>
                </li>)}</ul>
              </>}
              {notificationsError || (canAudit && evidenceNotifications.isError) ? <div className="notification-feedback" role="alert">
                <p>No se pudieron actualizar las notificaciones.</p>
                <button className="outline-button small" type="button" disabled={notificationsLoading || (canAudit && evidenceNotifications.isFetching)} onClick={openNotifications}>Reintentar</button>
              </div> : notificationCount === 0 && (notificationsLoading || (canAudit && evidenceNotifications.isFetching) ? <p role="status">Consultando tus notificaciones…</p> : <p>{canAudit ? "No tienes notificaciones pendientes." : "No tienes invitaciones pendientes para esta cuenta."}</p>)}
              {invitationError && <p className="notification-error" role="alert">{invitationError}</p>}
            </section>}
          </div><button className="topbar-account" onClick={handleSignOut}>Cerrar sesión</button></div></header>

        {accountEmail && <div className="portal-session-summary" aria-label="Cuenta activa">
          <span>Sesión iniciada como <strong>{accountEmail}</strong></span>
          {roleStatus && <span className="portal-session-role" aria-live="polite">{roleStatus}</span>}
        </div>}

        <div className="page-content">
          {roleData && !loadingCompany && !companyUnavailable && <>
          {activeNav === "Inicio" && <>
            <div className="welcome-row"><div><div className="eyebrow">TU PROCESO, PASO A PASO</div><h1>{isDossierGuest ? organization?.name : "Bienvenido/a a tu espacio"}<span className="title-period">.</span></h1><p className="page-intro">{isDossierGuest ? "Consulta el expediente y los pagos de la empresa a la que tienes acceso." : "Aquí podrás gestionar el proceso de reconocimiento Empresa Con B de Bienestar."}</p></div><div className="updated-pill"><span className="live-dot" /> Portal privado</div></div>
            {!organization || (showCreateOrganization && !isDossierGuest) ? <section className="onboarding-card"><div className="onboarding-icon"><IconBuilding size={23} /></div><div className="onboarding-copy"><span className="eyebrow">{organization ? "NUEVA EMPRESA" : "PRIMER PASO"}</span><h2>{organization ? "Registra otra empresa" : "Registra tu organización"}</h2><p>{organization ? "Cada empresa tendrá su propio expediente, pagos y requisitos solicitados." : "Comienza creando el primer espacio privado para continuar con la aplicación."}</p></div><form className="organization-form" onSubmit={submitOrganization}><label htmlFor="org-name">Nombre de la organización</label><input id="org-name" required minLength={2} maxLength={160} value={orgName} onChange={(event) => setOrgName(event.target.value)} placeholder="Ej. Empresa de Bienestar, C.A." /><label htmlFor="org-sector">Sector <span>(opcional)</span></label><input id="org-sector" maxLength={100} value={sector} onChange={(event) => setSector(event.target.value)} placeholder="Ej. Alimentos, servicios, educación" /><label htmlFor="org-type">Tipo de organización</label><select id="org-type" required value={entityType} onChange={(event) => { setEntityType(event.target.value as "empresa" | "emprendimiento" | ""); setHasRif(""); setRif(""); }}><option value="">Selecciona una opción</option><option value="empresa">Empresa</option><option value="emprendimiento">Emprendimiento</option></select>{entityType && <fieldset className="organization-rif-field"><legend>¿El {entityType} cuenta con RIF?</legend><div className="organization-rif-options"><label><input type="radio" name="organization-rif" value="yes" checked={hasRif === "yes"} onChange={() => setHasRif("yes")} />Sí</label><label><input type="radio" name="organization-rif" value="no" checked={hasRif === "no"} onChange={() => { setHasRif("no"); setRif(""); }} />No</label></div></fieldset>}{hasRif === "yes" && <><label htmlFor="org-rif">Número de RIF</label><input id="org-rif" required maxLength={11} pattern="[JGVEP]-[0-9]{9}" value={rif} onChange={(event) => setRif(event.target.value.toUpperCase())} placeholder="Ej. J-123456789" /><small className="organization-rif-hint">Ingresa una letra válida, guion y nueve dígitos.</small></>}<label htmlFor="org-workers">Número de trabajadores</label><input id="org-workers" type="number" required min="0" step="1" value={workerCount} onChange={(event) => setWorkerCount(event.target.value)} placeholder="Ej. 25" /><label htmlFor="org-revenue">Monto final de ingresos al cierre del año a auditar</label><input id="org-revenue" type="number" required min="0" step="0.01" value={annualRevenue} onChange={(event) => setAnnualRevenue(event.target.value)} placeholder="Monto en moneda local" /><label htmlFor="org-bita-report">Reporte de evaluación de Bítaca <span>(PDF opcional)</span></label><input id="org-bita-report" type="file" accept="application/pdf,.pdf" onChange={(event) => { const file = event.target.files?.[0] ?? null; setFormError(""); if (file && file.size > 8 * 1024 * 1024) { setBitaReportFile(null); setFormError("El reporte PDF no puede superar 8 MB."); return; } setBitaReportFile(file); }} />{bitaReportFile && <small className="organization-report-selected">{bitaReportFile.name}</small>}
              <section className="directory-registration-profile" aria-labelledby="directory-registration-title">
                <h3 id="directory-registration-title">Ficha institucional</h3>
                <p>Estos datos son opcionales y se guardarán como borrador. Puedes completarlos o cambiarlos más adelante.</p>
                <DirectoryProfileFields profile={directoryDraft} showLogoPreview disabled={createOrganization.isPending || readingDirectoryLogo} onLogoReadingChange={setReadingDirectoryLogo} onChange={(changes) => {
                  setDirectoryDraft((current) => ({ ...current, ...changes }));
                  setFormError("");
                }} />
              </section>
              {formError && <p className="form-error" role="alert">{formError}</p>}<div className="organization-form-actions"><button className="primary-button" type="submit" disabled={createOrganization.isPending || readingDirectoryLogo}>{createOrganization.isPending ? "Guardando…" : "Crear expediente"}<IconArrowRight size={17} /></button>{organization && <button className="outline-button" type="button" onClick={() => setShowCreateOrganization(false)}>Cancelar</button>}</div><small className="form-note"><IconLock size={13} /> Los datos de cada empresa se guardan en un expediente independiente.</small></form></section> : <>
              <section className="status-banner"><div className="status-icon"><IconClock size={21} /></div><div className="status-copy"><div className="status-heading">{organization?.certificationStatus === "aprobada" ? "Reconocimiento aprobado" : dossierInProgress ? "Tu expediente está en curso" : "Estado de tu expediente"}<span className="status-tag">{organization?.certificationStatus === "aprobada" ? "Certificada" : dossierStatusLabel}</span></div><p>{organization?.certificationStatus === "aprobada" ? isDossierGuest ? "La certificación de esta empresa ha sido aprobada." : "La certificación ha sido aprobada. Consulta la sección de Certificación para descargar el sello oficial." : "El puntaje final se compartirá cuando el auditor haya revisado todos los requisitos."}</p></div><button className="text-action" onClick={() => setActiveNav("Expediente")}>Ver expediente <IconArrowRight size={16} /></button></section>
              <div className="metrics-grid"><article className="metric-card"><span className="metric-icon metric-green"><IconFileText size={19} /></span><span className="metric-label">{isDossierGuest ? "REQUISITOS SOLICITADOS" : "REQUISITOS EN CATÁLOGO"}</span><strong>{requirements.length}</strong><small>En {areasCount} áreas de impacto</small></article><article className="metric-card"><span className="metric-icon metric-amber"><IconUpload size={19} /></span><span className="metric-label">REQUISITOS CON EVIDENCIA</span><strong>{evidenceByRequirement.size}</strong><small>Comienza desde tu expediente</small></article><article className="metric-card"><span className="metric-icon metric-blue"><IconCreditCard size={19} /></span><span className="metric-label">{isDossierGuest ? "PAGO DE CERTIFICACIÓN" : "PAGO DE APLICACIÓN"}</span><strong className="metric-state">{paymentStatusLabels[(isDossierGuest ? dossier?.certificationPaymentStatus : dossier?.applicationPaymentStatus) ?? "no_habilitado"]}</strong><button type="button" className="text-action" onClick={() => setActiveNav("Pagos")}>Ver pagos <IconArrowRight size={14} /></button></article><article className="metric-card"><span className="metric-icon metric-violet"><IconShieldCheck size={19} /></span><span className="metric-label">RECONOCIMIENTO</span><strong className="metric-state">{organization?.certificationStatus === "aprobada" ? "Aprobado" : "No otorgado"}</strong><small>{organization?.certificationStatus === "aprobada" ? isDossierGuest ? "Reconocimiento concedido por CBDB" : "Descarga disponible en Certificación" : "Requiere evaluación y aprobación"}</small></article></div>
              <section className="content-grid"><div className="panel requirements-panel"><div className="panel-heading"><div><div className="eyebrow">PREPARA TU EXPEDIENTE</div><h2>Requisitos de evidencia</h2><p>Consulta la documentación solicitada por cada área de impacto.</p></div><button className="outline-button" onClick={() => setActiveNav("Expediente")}>Ver expediente <IconArrowRight size={15} /></button></div><div className="area-shortcuts">{impactAreas.map((area) => <button key={area} className={`area-chip ${activeArea === area ? "selected" : ""}`} onClick={() => { setActiveArea(activeArea === area ? "Todas" : area); setActiveNav("Expediente"); }}><span className={`area-dot ${areaColors[area]}`} />{area}<span className="area-count">{requestedRequirements.filter((r) => r.area === area).length}</span></button>)}</div><div className="checklist-preview">{requestedRequirements.slice(0, 4).map((item) => <div className="preview-row" key={item.id}><div className="file-icon"><IconFileText size={17} /></div><div className="preview-copy"><strong>{item.title}</strong><small>{item.area} · {item.code} · {item.requirementType}</small></div><DossierEvidenceStatus review={item.evidenceReview} hasFiles={evidenceByRequirement.has(item.id)} /></div>)}</div><button className="panel-footer-link" onClick={() => setActiveNav("Expediente")}>Ver requisitos solicitados <IconArrowRight size={15} /></button></div>
                <div className="right-column"><div className="panel next-panel"><div className="eyebrow">SIGUIENTE PASO</div><div className="next-icon"><IconBook2 size={20} /></div><h2>Conoce tus requisitos</h2><p>Consulta los requisitos solicitados y reúne tus documentos para la revisión.</p><button className="primary-button small" onClick={() => setActiveNav("Expediente")}>Ir al expediente <IconArrowRight size={16} /></button><div className="next-divider" /><div className="next-meta"><span><IconClock size={15} /> A tu propio ritmo</span><span><IconFileCheck size={15} /> 5 áreas de impacto</span></div></div><div className="privacy-note"><IconLock size={17} /><p><strong>Documentos confidenciales</strong><br />Tus evidencias no se publican en el directorio.</p></div></div></section>
            </>}
            {registrationNotice && <p className="registration-notice" role="status">{registrationNotice}</p>}
            {organization && (!showCreateOrganization || isDossierGuest) && <section className="panel bita-dashboard-score">
              <div className="panel-heading"><div><div className="eyebrow">EVALUACIÓN DE IMPACTO</div><h2>Puntaje del reporte de Bítaca</h2><p>Resultado detectado del PDF asociado a {organization.name}.</p></div>{canUploadProfileDocuments && (!data?.bitaScore || (organization.hasRif && !data?.hasRifDocument)) && <button className="outline-button small" type="button" onClick={() => setActiveNav("Perfil institucional")}>Completar documentos <IconArrowRight size={15} /></button>}</div>
              <div className="bita-score-grid">
                <div>
                  <span>PUNTAJE DETECTADO DE BÍTACA</span>
                  <strong>{data?.bitaScore ? formatBitaReportScore(data.bitaScore.extractedScore) ?? "No detectado" : "Sin reporte"}</strong>
                  <small>{data?.bitaScore ? "Este puntaje es independiente del resultado de Auditoría." : "Aún no se ha cargado un reporte de Bítaca para esta empresa."}</small>
                </div>
                <div>
                  <span>PUNTAJE FINAL DE AUDITORÍA</span>
                  <strong>{bitaAuditValidated ? data?.bitaReport?.finalScore ?? "Validado" : "Pendiente"}</strong>
                  <small>{bitaAuditValidated ? bitaReviewedAt ? `Validado ${new Date(bitaReviewedAt).toLocaleDateString("es")}` : "Validado por Auditoría" : data?.bitaScore ? "Aún no validado por Auditoría" : "A la espera del reporte de Bítaca"}</small>
                </div>
              </div>
            </section>}
            <div className="footer-note">Con B de Bienestar <span>·</span> El proceso de certificación se gestiona de manera independiente de Bítaca.</div>
          </>}

          {activeNav === "Expediente" && <>
            <div className="welcome-row"><div><div className="eyebrow">DOCUMENTACIÓN Y REVISIÓN</div><h1>Mi expediente<span className="title-period">.</span></h1><p className="page-intro">Consulta la documentación solicitada para la auditoría, organizada por área.</p></div><span className="status-tag">{organization ? dossierStatusLabel : "Sin organización"}</span></div>
            {!organization ? <div className="empty-panel"><div className="empty-icon"><IconBuilding size={23} /></div><h2>Aún no hay una organización registrada</h2><p>Registra tu organización en Inicio para crear el expediente privado.</p><button className="primary-button small" onClick={() => setActiveNav("Inicio")}>Ir a Inicio <IconArrowRight size={16} /></button></div> : <>
              <section className="dossier-top-summary"><div className="dossier-organization-card"><div><span className="eyebrow">ORGANIZACIÓN</span><h2>{organization.name}</h2></div>{!isDossierGuest && <div className="dossier-private-fields"><div><span>RIF</span><strong>{organization.hasRif === false ? "No declarado" : organization.rif ?? "Pendiente de registro"}</strong></div><div><span>MONTO FINAL DE FACTURACIÓN</span><strong>{organization.annualRevenue === null ? "No registrado" : new Intl.NumberFormat("es-VE", { maximumFractionDigits: 2 }).format(Number(organization.annualRevenue))}</strong></div></div>}</div>{!isDossierGuest && <div className="bita-score-grid dossier-score-grid"><div><span>PUNTAJE DETECTADO DE BÍTACA</span><strong>{data?.bitaReport ? formatBitaReportScore(data.bitaReport.extractedScore) ?? "No detectado" : "Sin reporte"}</strong><small>{data?.bitaReport ? data.bitaReport.scoreStatus === "validado" ? "Validado por Auditoría" : "Pendiente de revisión del Auditor" : "El reporte aún no se ha cargado"}</small></div><div><span>PUNTAJE FINAL</span><strong>{data?.bitaReport?.finalScore ?? "Pendiente"}</strong><small>{data?.bitaReport?.reviewedAt ? `Validado ${new Date(data.bitaReport.reviewedAt).toLocaleDateString("es")}` : "Aún no validado por Auditoría"}</small></div></div>}</section>
              <div className="dossier-summary"><div><span className="eyebrow">ESTADO DEL EXPEDIENTE</span><strong className="neutral-status"><IconClock size={16} /> {dossierStatusLabel}</strong></div><div><span className="eyebrow">AVANCE DE REVISIÓN</span><strong>{approvedRequirementsCount} de {requestedRequirements.length} requisitos aprobados</strong><small className="muted">{evidenceByRequirement.size} con evidencias</small></div></div>
              {!isDossierGuest && <RifDocumentPanel key={`dossier-rif-${accountId}-${organization.id}`} organizationId={organization.id} hasRif={organization.hasRif} document={data?.rifDocument ?? null} canUpload={canUploadProfileDocuments} onUpdated={() => refetch()} />}
              {canAudit && dossier && <DossierRequirementsMail key={JSON.stringify([accountId, dossier.id, organization.ownerEmail, requestedCodes])} organization={organization} dossierId={dossier.id} requestedCodes={requestedCodes} legacyRequestedCount={legacyRequestedCount} updatingRequirements={setDossierRequirement.isPending} />}
              <div className="catalog-toolbar"><div className="search-box"><IconSearch size={17} /><input aria-label="Buscar requisito" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar requisito…" /></div><div className="select-wrap"><select aria-label="Filtrar por área" value={activeArea} onChange={(event) => setActiveArea(event.target.value as Area)}>{areas.map((area) => <option key={area}>{area}</option>)}</select><IconChevronDown size={15} /></div></div>
              <div className="catalog-list area-group-list">{groupedRequirements.map(({ area, requirements: areaRequirements }) => <details key={area} className="catalog-area-group" open={areaRequirements.some(({ id }) => id === focusedRequirementId) || undefined}><summary><span className={`area-badge ${areaColors[area]}`}>{area}</span><strong>{area}</strong><span className="catalog-area-count">{areaRequirements.length} requisitos</span><IconChevronDown className="requirement-chevron" size={17} /></summary><div className="catalog-area-content">{areaRequirements.map((item) => <details key={item.id} className="requirement-card" open={item.id === focusedRequirementId || undefined}><summary ref={item.id === focusedRequirementId ? focusRequirement : undefined}><div className="requirement-main"><strong>{item.title}</strong><span>{item.code} <i>·</i> {item.requirementType}</span></div><DossierEvidenceStatus review={item.evidenceReview} hasFiles={evidenceByRequirement.has(item.id)} /><IconChevronDown className="requirement-chevron" size={17} /></summary><div className="requirement-details"><p>{item.instructions}</p><div className="detail-grid"><div><span>APLICABILIDAD</span><p>{item.applicability}</p></div><div><span>DOCUMENTO SOLICITADO</span><p>{item.requestedEvidence}</p></div></div>{item.legacy ? <p>Solicitud heredada pendiente de confirmar por Auditoría.</p> : dossier && accountId && <DossierEvidencePanel key={`${accountId}-${dossier.id}-${item.id}`} accountId={accountId} organizationId={organization.id} dossierId={dossier.id} requirement={item} files={evidenceByRequirement.get(item.id) ?? []} canUpload={canUploadEvidence} canReview={canAudit && Boolean(data?.canManageRequirements)} onUpdated={() => refreshCompanyRequirements(organization.id)} />}</div></details>)}</div></details>)}{filteredRequirements.length === 0 && <div className="no-results">{requestedRequirements.length ? "No hay requisitos solicitados con estos filtros." : "Aún no hay requisitos solicitados en este expediente."}</div>}</div>
            </>}
          </>}

          {activeNav === "Pagos" && <><div className="welcome-row"><div><div className="eyebrow">APLICACIÓN Y CERTIFICACIÓN</div><h1>Pagos<span className="title-period">.</span></h1><p className="page-intro">Consulta los aranceles aplicables según los ingresos declarados{organization ? ` de ${organization.name}` : ""} y el estado de los comprobantes.</p></div></div><PaymentWorkspace key={`${accountEmail}-${accountId}-${organization?.id}`} organization={organization ?? null} dossier={dossier ?? null} quote={data?.paymentQuote ?? null} isAdmin={isAdmin} canReview={canAudit} canUpload={isAdmin || isDossierGuest || isOrganizationOwner} onUpdated={refetch} /></>}

          {activeNav === "Certificación" && <><div className="welcome-row"><div><div className="eyebrow">VIGENCIA Y RENOVACIÓN</div><h1>Certificación<span className="title-period">.</span></h1><p className="page-intro">Consulta el estado del reconocimiento y descarga el sello cuando esté aprobado.</p></div></div>{organization ? <section className="panel certification-panel"><div className="panel-heading"><div><div className="eyebrow">ORGANIZACIÓN</div><h2>{organization.name}</h2><p>{organization.entityType === "empresa" ? "Empresa Con B de Bienestar" : organization.entityType === "emprendimiento" ? "Emprendimiento Con B de Bienestar" : "Tipo de organización pendiente"}</p></div><span className={`status-tag ${organization.certificationStatus === "aprobada" ? "certification-approved-tag" : ""}`}>{organization.certificationStatus === "aprobada" ? "Aprobada" : organization.certificationStatus === "revocada" ? "Revocada" : "Pendiente"}</span></div>{canDownloadCertificationSeal ? <div className="certification-seal-downloads"><p>Sello oficial de {organization.entityType === "empresa" ? "Empresa" : "Emprendimiento"} aprobado. Descarga la versión adecuada al fondo donde lo colocarás.</p><div className="certification-seal-actions"><a className="outline-button" href={`/api/organizations/${encodeURIComponent(organization.id)}/certification-seal?variant=black`}><IconDownload size={16} /> Descargar sello negro</a><a className="outline-button" href={`/api/organizations/${encodeURIComponent(organization.id)}/certification-seal?variant=white`}><IconDownload size={16} /> Descargar sello blanco</a></div></div> : <div className="certification-pending-note"><IconLock size={18} /><div><strong>{organization.certificationStatus === "aprobada" ? "Descarga disponible para la cuenta titular" : organization.certificationStatus === "revocada" ? "Descargas bloqueadas" : "Descargas bloqueadas"}</strong><p>{organization.certificationStatus === "aprobada" ? "Inicia sesión con la cuenta titular de la organización para descargar el sello oficial correspondiente." : "Los sellos se habilitarán para la organización una vez que CBDB apruebe formalmente la certificación."}</p></div></div>}{canAudit && <div className="certification-admin-controls"><div><strong>Certificación y ficha pública</strong><p>Para publicar se requiere el pago de certificación validado, el puntaje final de Auditoría y la aprobación de los requisitos solicitados.</p></div><div className="certification-seal-actions"><button className="primary-button small" type="button" disabled={certificationSaving || !organization.entityType} onClick={() => setCertificationApproval(true)}>{certificationSaving ? "Guardando…" : organization.certificationStatus === "aprobada" ? "Publicar o actualizar ficha" : "Certificar y publicar"}</button>{isAdmin && organization.certificationStatus === "aprobada" && <button className="outline-button small" type="button" disabled={certificationSaving} onClick={() => setCertificationApproval(false)}>Revocar certificación</button>}</div></div>}{canAudit && !organization.entityType && <p className="form-error">Completa el tipo de organización antes de aprobar la certificación.</p>}{certificationError && <p className="form-error" role="alert">{certificationError}</p>}{certificationNotice && <p className="registration-notice" role="status">{certificationNotice}</p>}</section> : <div className="empty-panel"><div className="empty-icon"><IconBuilding size={23} /></div><h2>Selecciona una organización</h2><p>Elige una organización en el menú lateral para consultar su estado de certificación.</p></div>}<div className="renewal-info"><IconClock size={18} /><span>La vigencia será de tres años desde el otorgamiento formal. El pago anual de mantenimiento no extiende por sí mismo el período de vigencia.</span></div></>}

          {activeNav === "Perfil institucional" && <><div className="welcome-row"><div><div className="eyebrow">DATOS DE ORGANIZACIÓN</div><h1>Perfil institucional<span className="title-period">.</span></h1><p className="page-intro">{isDossierGuest ? `Consulta la ficha institucional y carga los documentos pendientes de ${organization?.name}.` : "Completa la información pendiente de tu expediente."}</p></div></div>{organization ? <>
            {!isDossierGuest && <OrganizationRegistrationDetails key={`registration-details-${organization.id}`} organization={organization} canEdit={isAdmin || isOrganizationOwner} onUpdated={() => void refetch()} />}
            <DirectoryProfileEditor key={`directory-profile-${accountId}-${organization.id}`} organizationId={organization.id} name={organization.name} finalScore={bitaAuditValidated ? data?.bitaReport?.finalScore ?? null : null} isGuest={isDossierGuest} canEdit={!isDossierGuest && (isAdmin || isOrganizationOwner)} />
            <BitaReportPanel key={`bita-report-${accountId}-${organization.id}`} organizationId={organization.id} report={data?.bitaReport ?? null} canReview={canAudit} canUpload={canUploadProfileDocuments} uploadOnly={isDossierGuest} alreadyUploaded={Boolean(data?.bitaScore)} onUpdated={() => refetch()} />
            <RifDocumentPanel key={`rif-${accountId}-${organization.id}`} organizationId={organization.id} hasRif={organization.hasRif} document={data?.rifDocument ?? null} canUpload={canUploadProfileDocuments} uploadOnly={isDossierGuest} alreadyUploaded={data?.hasRifDocument} onUpdated={() => refetch()} />
          </> : <div className="empty-panel profile-empty"><div className="empty-icon"><IconBuilding size={23} /></div><h2>Tu perfil aún no está habilitado</h2><p>El perfil institucional se habilita cuando CBDB lo autoriza. La aprobación y publicación corresponden exclusivamente al administrador de contenido.</p><span className="locked-tag"><IconLock size={13} /> Bloqueado hasta cumplir condiciones</span></div>}</>}

          {activeNav === "Auditoría" && canAudit && <>
            <div className="welcome-row"><div><div className="eyebrow">ESPACIO DE AUDITORÍA</div><h1>Revisión independiente<span className="title-period">.</span></h1><p className="page-intro">Agrega las sugerencias de Bítaca o solicita requisitos manualmente. Cuando termines, envía la lista desde el expediente.</p></div><span className="status-tag">{isAuditor ? "Auditor" : "Administrador"}</span></div>
            {organization && dossier && <section className="panel audit-evidence-notices" aria-labelledby="audit-evidence-notices-heading">
              <div className="panel-heading">
                <div><div className="eyebrow">AVISOS DE AUDITORÍA</div><h2 id="audit-evidence-notices-heading">Evidencias para revisar</h2><p>Archivos enviados por {organization.name}. Al marcar como vista una evidencia recién cargada, el requisito pasa a En revisión.</p></div>
                <div className="audit-evidence-actions">
                  {evidenceNotifications.data && <span className="status-tag">{selectedCompanyNoticeCount} {selectedCompanyNoticeCount === 1 ? "aviso" : "avisos"}</span>}
                  <button className="outline-button small" type="button" onClick={() => openDossierRequirement()}>Ver expediente <IconArrowRight size={15} /></button>
                </div>
              </div>
              {companyEvidenceNotices.length > 0 && <ul className="audit-evidence-list">{companyEvidenceNotices.map((file) => {
                const params = new URLSearchParams({ organizationId: organization.id, dossierId: file.dossierId, requirementId: file.requirementId, id: file.id });
                return <li key={file.id}>
                  <div><strong>{file.fileName}</strong><small>{file.area} · {file.requirementCode} · {file.requirementTitle}{file.round > 0 ? ` · Corrección ${file.round}` : ""}</small></div>
                  <div className="audit-evidence-actions">
                    <button className="outline-button small" type="button" onClick={() => openDossierRequirement(file.requirementId)}>Revisar requisito</button>
                    <DossierEvidenceDownload className="outline-button small" path={`/api/dossier-evidence?${params}`} requirementId={file.requirementId} fileName={file.fileName} label={`Descargar ${file.fileName}`}><IconDownload size={16} /> Descargar</DossierEvidenceDownload>
                    <button className="text-action" type="button" disabled={markEvidenceSeen.isPending} aria-label={`Marcar como vista: ${file.fileName}`} onClick={() => markEvidenceSeen.mutate({ evidenceId: file.id, organizationId: organization.id, requirementId: file.requirementId })}>Marcar como vista</button>
                  </div>
                </li>;
              })}</ul>}
              {selectedCompanyNoticeCount > companyEvidenceNotices.length && !evidenceNotifications.isFetching && !evidenceNotifications.isError && <p>Se muestran {companyEvidenceNotices.length} de {selectedCompanyNoticeCount} avisos. Marca los que ya viste para consultar los demás.</p>}
              {evidenceNotifications.isError ? <div role="alert"><p>No se pudieron consultar los avisos.</p><button className="outline-button small" type="button" onClick={() => void evidenceNotifications.refetch()}>Reintentar</button></div> : companyEvidenceNotices.length === 0 && (evidenceNotifications.isFetching ? <p role="status">Consultando los avisos…</p> : <p>No hay avisos de evidencia pendientes para esta empresa.</p>)}
              {markEvidenceSeen.variables?.organizationId === organization.id && (markEvidenceSeen.isSuccess ? <div className="audit-evidence-actions">
                <span className="registration-notice" role="status">Evidencia marcada como vista.</span>
                <button className="outline-button small" type="button" onClick={() => openDossierRequirement(markEvidenceSeen.variables?.requirementId)}>Abrir requisito</button>
              </div> : markEvidenceSeen.error && <p className="form-error" role="alert">{markEvidenceSeen.error.message}</p>)}
            </section>}
            {organization && dossier && <DossierInvitationsPanel key={`invitations-${dossier.id}`} organization={organization} dossierId={dossier.id} invitations={data?.invitations ?? []} onUpdated={() => refreshCompanyRequirements(organization.id)} />}
            {organization && dossier && <BitaRequirementsPanel key={dossier.id} dossierId={dossier.id} organization={organization} requirements={requirements} legacyRequestedCount={legacyRequestedCount} onRequirementsChanged={refreshCompanyRequirements} onOpenDossier={() => openDossierRequirement()} />}
            {!organization ? <div className="empty-panel"><div className="empty-icon"><IconBuilding size={23} /></div><h2>Selecciona una empresa</h2><p>Elige una empresa en el selector lateral para revisar y activar requisitos por expediente.</p></div> : <section className="panel audit-requirements-panel"><div className="panel-heading"><div><div className="eyebrow">REQUISITOS POR EMPRESA</div><h2>{organization.name}</h2><p>Activa únicamente los requisitos que deban solicitarse a esta empresa.</p></div><span className="status-tag">{requirements.filter((item) => item.required).length} solicitados</span></div>{requirementError && requirementError.dossierId === dossier?.id && <p className="form-error" role="alert">{requirementError.message}</p>}<div className="audit-area-list">{impactAreas.map((area) => {
              const areaRequirements = requirements.filter((item) => item.area === area);
              if (!areaRequirements.length) return null;
              const requestedCount = areaRequirements.filter((item) => item.required).length;
              const expanded = expandedAuditAreas.has(area);
              return <section className="audit-area-group" key={area}><button className="audit-area-toggle" type="button" aria-expanded={expanded} onClick={() => toggleAuditArea(area)}><span className={`area-badge ${areaColors[area]}`}>{area}</span><span className="audit-area-count">{requestedCount} de {areaRequirements.length} solicitados</span><IconChevronDown className={`audit-area-chevron ${expanded ? "is-expanded" : ""}`} size={18} /></button>{expanded && <div className="audit-area-content">{areaRequirements.map((item) => {
                const saving = setDossierRequirement.isPending && setDossierRequirement.variables?.dossierId === dossier?.id && setDossierRequirement.variables?.requirementId === item.id;
                return <article className="requirement-card audit-requirement-row" key={item.id}><div className="requirement-main"><strong>{item.code} · {item.title}</strong><small>{item.instructions}</small></div><button className={`requirement-toggle ${item.required ? "is-required" : ""}`} type="button" aria-pressed={item.required} aria-busy={saving} aria-disabled={setDossierRequirement.isPending} disabled={!dossier} onClick={() => handleRequirementToggle(item.id, !item.required)}>{saving ? "Guardando…" : item.required ? "Solicitado" : "Solicitar"}</button></article>;
              })}</div>}</section>;
            })}</div></section>}
          </>}

          </>}
          {!roleData && rolesError && <div role="alert">
            <p className="load-error">No se pudieron comprobar tus permisos ni cargar la lista de empresas.</p>
            <button className="outline-button small" type="button" disabled={rolesLoading} onClick={() => void refetchRoles()}>Reintentar consulta de acceso</button>
          </div>}
          {activeNav === "Administración" && !roleData && !rolesError && <div className="loading-screen" role="status"><span className="loading-spinner" /> Consultando permisos de Administración…</div>}
          {activeNav === "Administración" && roleData && !isAdmin && <p className="load-error" role="alert">Esta cuenta no tiene permiso para acceder a Administración.</p>}
          {activeNav === "Administración" && isAdmin && <>
            <div className="welcome-row"><div><div className="eyebrow">ADMINISTRACIÓN DEL SITIO</div><h1>Gestión del portal<span className="title-period">.</span></h1><p className="page-intro">Tu rol de Administrador está asignado para este espacio.</p></div><span className="status-tag">Administrador</span></div>
            <PortalAdminWorkspace key={accountEmail} />
          </>}

          {activeNav !== "Administración" && companyUnavailable && <div role="alert">
            <p className="load-error">{companyNotFound ? "La empresa seleccionada no está disponible para esta cuenta." : "No se pudo cargar el expediente de la empresa seleccionada."}</p>
            <div className="organization-form-actions">
              {!companyNotFound && <button className="outline-button small" type="button" onClick={() => void refetch()}>Reintentar</button>}
              {requestedOrganizationId && !soleOrganization && <button className="outline-button small" type="button" onClick={() => updatePortalLocation({ organizationId: null })}>Volver a las empresas disponibles</button>}
            </div>
          </div>}
          {activeNav !== "Administración" && loadingCompany && <div className="loading-screen" role="status"><span className="loading-spinner" /> {selectedCompany ? `Cargando expediente de ${selectedCompany.name}…` : "Cargando información segura del expediente…"}</div>}
        </div>
      </main>
      {mobileOpen && <button className="mobile-backdrop" aria-label="Cerrar menú" onClick={() => setMobileOpen(false)} />}
    </div>
  );
}
