import { type FormEvent, useEffect, useRef, useState } from "react";
import { useActionQuery } from "@agent-native/core/client/hooks";
import { useLocation } from "react-router";
import { IconArrowRight, IconBuilding, IconChevronDown, IconChevronRight, IconClock, IconCreditCard, IconFileCheck, IconFileText, IconLayoutDashboard, IconLock, IconMenu2, IconSearch, IconShieldCheck, IconX } from "@tabler/icons-react";

const sections = ["Inicio", "Expediente", "Revisión auditor", "Baremos", "Pagos", "Certificación", "Perfil institucional"] as const;
type Section = (typeof sections)[number];
type DemoRole = "Empresa" | "Auditor" | "Administración";
type TariffRange = { id: string; minimumRevenue: number; maximumRevenue: number | null; applicationFee: number; annualCertificationFee: number };
type TariffRangeDraft = { minimumRevenue: string; maximumRevenue: string; applicationFee: string; annualCertificationFee: string };
const emptyTariffRangeDraft: TariffRangeDraft = { minimumRevenue: "", maximumRevenue: "", applicationFee: "", annualCertificationFee: "" };
const paymentTypes: { id: PaymentKind; label: string }[] = [
  { id: "application", label: "Arancel de aplicación" },
  { id: "annualCertification", label: "Certificación anual" },
];
const paymentEvidenceId = (payment: PaymentKind) => `payment:${payment}`;
type Area = "Todas" | "Gobernanza" | "Trabajadores" | "Comunidad" | "Medio Ambiente" | "Clientes";
type ReviewStatus = "Aprobado" | "Observado";
type LocalEvidence = { file: File; url: string };
type PaymentKind = "application" | "annualCertification";
type EvidenceMessage = { id: string; author: DemoRole; sentAt: string; text: string };

const areas: Area[] = ["Todas", "Gobernanza", "Trabajadores", "Comunidad", "Medio Ambiente", "Clientes"];
const areaColors: Record<string, string> = {
  Gobernanza: "area-green",
  Trabajadores: "area-blue",
  Comunidad: "area-violet",
  "Medio Ambiente": "area-amber",
  Clientes: "area-rose",
};
const sectionIcons = {
  Inicio: IconLayoutDashboard,
  Expediente: IconFileText,
  "Revisión auditor": IconShieldCheck,
  Baremos: IconCreditCard,
  Pagos: IconCreditCard,
  Certificación: IconShieldCheck,
  "Perfil institucional": IconBuilding,
};
const companySections: Section[] = ["Inicio", "Expediente", "Pagos", "Certificación", "Perfil institucional"];
const requirements = [
  { area: "Gobernanza", code: "GOB-01", title: "Acta constitutiva" },
  { area: "Gobernanza", code: "GOB-02", title: "Código de Ética" },
  { area: "Gobernanza", code: "GOB-03", title: "Diagrama de la junta directiva" },
  { area: "Gobernanza", code: "GOB-04", title: "Pensum y materiales de capacitación para empleados recién contratados sobre el Código" },
  { area: "Gobernanza", code: "GOB-05", title: "Política de denuncia" },
  { area: "Gobernanza", code: "GOB-06", title: "Políticas de uso de normas de contabilidad locales" },
  { area: "Gobernanza", code: "GOB-07", title: "Certificado de auditoría" },
  { area: "Gobernanza", code: "GOB-08", title: "Balance financiero del último y penúltimo año fiscal" },
  { area: "Gobernanza", code: "GOB-09", title: "Última divulgación financiera, excluyendo información sobre salarios" },
  { area: "Gobernanza", code: "GOB-10", title: "Pensum de capacitación del personal sobre cuestiones sociales y ambientales relevantes para la empresa o su misión" },
  { area: "Gobernanza", code: "GOB-11", title: "Comprobantes de pagos realizados al gobierno, según el monto declarado en la herramienta" },
  { area: "Gobernanza", code: "GOB-12", title: "Resolución mediante la cual la empresa se compromete a adoptar una forma jurídica que requiera considerar a todas las partes interesadas en la toma de decisiones" },
  { area: "Trabajadores", code: "TRA-01", title: "Nómina que demuestre la cantidad de colaboradores declarada en la herramienta" },
  { area: "Trabajadores", code: "TRA-02", title: "Recibo de pago que demuestre el salario y el porcentaje por encima del salario mínimo" },
  { area: "Trabajadores", code: "TRA-03", title: "Documento del programa de pensión privada o fondos de previsión y del beneficio alimenticio descrito" },
  { area: "Trabajadores", code: "TRA-04", title: "Políticas de salud y seguridad ocupacional" },
  { area: "Trabajadores", code: "TRA-05", title: "Pensum y contenido de la capacitación anual sobre salud y seguridad, incluido al menos un simulacro de emergencia anual" },
  { area: "Trabajadores", code: "TRA-06", title: "Sistema formal de denuncia de cuestiones de seguridad" },
  { area: "Trabajadores", code: "TRA-07", title: "Procedimiento documentado para investigar las causas raíz de accidentes e incidentes importantes" },
  { area: "Trabajadores", code: "TRA-08", title: "Resultados o certificados de la última evaluación anual del sistema de salud y seguridad, incluida la alta gerencia" },
  { area: "Trabajadores", code: "TRA-09", title: "Política de manejo de materiales peligrosos" },
  { area: "Trabajadores", code: "TRA-10", title: "Políticas de uso de equipos y maquinarias" },
  { area: "Trabajadores", code: "TRA-11", title: "Certificado o documento que avale el monitoreo de la calidad ambiental interior" },
  { area: "Trabajadores", code: "TRA-12", title: "Evaluaciones de los colaboradores" },
  { area: "Trabajadores", code: "TRA-13", title: "Contrato de asociación con entidades para oportunidades de pasantías" },
  { area: "Trabajadores", code: "TRA-14", title: "Evaluaciones de desempeño de pasantes" },
  { area: "Trabajadores", code: "TRA-15", title: "Retroalimentación sobre la experiencia de los pasantes" },
  { area: "Trabajadores", code: "TRA-16", title: "Política de no discriminación" },
  { area: "Trabajadores", code: "TRA-17", title: "Modelo de contrato que especifique los beneficios, incluidas las licencias parentales" },
  { area: "Trabajadores", code: "TRA-18", title: "Evidencias del proceso de comentarios y quejas, como correos o capturas de pantalla" },
  { area: "Trabajadores", code: "TRA-19", title: "Encuesta de satisfacción del empleado" },
  { area: "Comunidad", code: "COM-01", title: "Política formal, escrita y vigente de donaciones anuales a causas benéficas, con el 2 % destinado a donaciones según el criterio acordado por CBDB" },
  { area: "Comunidad", code: "COM-02", title: "Políticas de contratación inclusiva" },
  { area: "Comunidad", code: "COM-03", title: "Organigrama que permita constatar diversidad en la participación societaria y el liderazgo" },
  { area: "Comunidad", code: "COM-04", title: "Evidencias de entornos laborales inclusivos, incluidas fotografías de espacios adaptados cuando corresponda" },
  { area: "Comunidad", code: "COM-05", title: "Análisis de igualdad salarial por género, raza, etnia u otros factores demográficos, y políticas o planes de mejora cuando corresponda" },
  { area: "Comunidad", code: "COM-06", title: "Políticas de contratación local y compras locales" },
  { area: "Comunidad", code: "COM-07", title: "Listado de clientes locales" },
  { area: "Comunidad", code: "COM-08", title: "Evidencias de donaciones financieras o de productos" },
  { area: "Comunidad", code: "COM-09", title: "Carta de servicios pro bono" },
  { area: "Comunidad", code: "COM-10", title: "Cartas o contratos de asociación cívica con organizaciones empresariales o sectoriales, cámaras de comercio, organismos gubernamentales e instituciones académicas locales" },
  { area: "Comunidad", code: "COM-11", title: "Prácticas y políticas de servicio comunitario, incluidas las licencias para realizar estas actividades" },
  { area: "Comunidad", code: "COM-12", title: "Investigaciones académicas sobre cuestiones sociales o ambientales realizadas o promovidas por la empresa" },
  { area: "Comunidad", code: "COM-13", title: "Evaluación y monitoreo de prestadores de servicios, incluidas auditorías de cumplimiento legal y prevención del trabajo infantil, entre otros aspectos" },
  { area: "Comunidad", code: "COM-14", title: "Certificaciones de proveedores y productos de reconocimiento internacional" },
  { area: "Medio Ambiente", code: "AMB-01", title: "Estrategias de ahorro energético" },
  { area: "Medio Ambiente", code: "AMB-02", title: "Documentos que avalen la medición del consumo energético declarado en la herramienta" },
  { area: "Medio Ambiente", code: "AMB-03", title: "Evidencias de equipos energéticamente eficientes o ambientalmente preferibles cuando se haya seleccionado la opción del 50 % o más" },
  { area: "Medio Ambiente", code: "AMB-04", title: "Política de envío o distribución" },
  { area: "Medio Ambiente", code: "AMB-05", title: "Políticas de uso de vehículos y optimización de cargas" },
  { area: "Medio Ambiente", code: "AMB-06", title: "Registro del consumo de agua" },
  { area: "Medio Ambiente", code: "AMB-07", title: "Políticas de eliminación de aguas residuales y documentación del proceso de recuperación parcial in situ, incluidas fotografías cuando corresponda" },
  { area: "Medio Ambiente", code: "AMB-08", title: "Políticas de eliminación de desechos y residuos peligrosos" },
  { area: "Medio Ambiente", code: "AMB-09", title: "Políticas de reciclaje y reducción de residuos" },
  { area: "Medio Ambiente", code: "AMB-10", title: "Procedimientos escritos, disponibles en el idioma local, para almacenar, usar y eliminar de forma segura cada tipo de material peligroso" },
  { area: "Medio Ambiente", code: "AMB-11", title: "Políticas de gestión de sustancias químicas en la cadena de suministro" },
  { area: "Clientes", code: "CLI-01", title: "Ejemplos de garantías contractuales o políticas de protección relativas a productos o servicios" },
  { area: "Clientes", code: "CLI-02", title: "Certificados de calidad emitidos por terceros" },
  { area: "Clientes", code: "CLI-03", title: "Mecanismos formales de control" },
  { area: "Clientes", code: "CLI-04", title: "Diagrama de gestión de privacidad y seguridad de los datos de los clientes" },
  { area: "Clientes", code: "CLI-05", title: "Acreditaciones y certificaciones de productos" },
  { area: "Clientes", code: "CLI-06", title: "Evidencia del contacto del servicio al cliente, mediante captura y enlace cuando corresponda" },
  { area: "Clientes", code: "CLI-07", title: "Opiniones públicas sobre productos o servicios, mediante capturas y enlaces" },
  { area: "Clientes", code: "CLI-08", title: "Resultados del monitoreo del bienestar y los resultados de los clientes, incluidos los programas de grupos focales" },
  { area: "Clientes", code: "CLI-09", title: "Política formal de privacidad y uso de datos disponible públicamente, junto con documentación de gestión de seguridad" },
  { area: "Clientes", code: "CLI-10", title: "Presentación o catálogo de productos que respalde la contribución positiva a la salud y al bienestar" },
  { area: "Clientes", code: "CLI-11", title: "Mediciones de resultados indirectos a largo plazo que permitan evaluar si los productos o servicios generan un impacto positivo duradero para sus beneficiarios" },
];
const evidenceSlotsFor = (item: (typeof requirements)[number], additionalSupportCount = 0) => [
  { id: `${item.code}:requirement`, title: item.title, type: "Evidencia del requisito" },
  ...Array.from({ length: additionalSupportCount }, (_, index) => ({ id: `${item.code}:support:${index + 1}`, title: `Otros soportes ${index + 1}`, type: "Soportes adicionales" })),
];
const groupsFor = (items: typeof requirements) => areas.slice(1).map((area) => ({ area, items: items.filter((item) => item.area === area).sort((a, b) => a.code.localeCompare(b.code, "es", { numeric: true })) })).filter((group) => group.items.length > 0);

export function meta() {
  return [{ title: "Demostración · Empresa Con B de Bienestar" }];
}

export default function DashboardRoute() {
  const location = useLocation();
  const { data: roleData } = useActionQuery("get-current-user-roles", {});
  const assignedRoles = roleData?.roles ?? [];
  const availableRoles: DemoRole[] = ["Empresa"];
  if (assignedRoles.includes("auditor")) availableRoles.push("Auditor");
  if (assignedRoles.includes("admin")) availableRoles.push("Administración");
  const [activeRole, setActiveRole] = useState<DemoRole>("Empresa");
  const [activeSection, setActiveSection] = useState<Section>("Expediente");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [activeArea, setActiveArea] = useState<Area>("Gobernanza");
  const [expandedArea, setExpandedArea] = useState<Area | null>("Gobernanza");
  const [selectedFilesByEvidence, setSelectedFilesByEvidence] = useState<Record<string, LocalEvidence[]>>({});
  const [reviewStatusByEvidence, setReviewStatusByEvidence] = useState<Record<string, ReviewStatus | undefined>>({});
  const [reviewNotesByEvidence, setReviewNotesByEvidence] = useState<Record<string, string>>({});
  const [fileErrors, setFileErrors] = useState<Record<string, string>>({});
  const [additionalSupportsByRequirement, setAdditionalSupportsByRequirement] = useState<Record<string, number>>({});
  const [supportRequestsByArea, setSupportRequestsByArea] = useState<Record<string, number>>({});
  const [messagesByEvidence, setMessagesByEvidence] = useState<Record<string, EvidenceMessage[]>>({});
  const [messageDraftsByEvidence, setMessageDraftsByEvidence] = useState<Record<string, string>>({});
  const [tariffCurrency, setTariffCurrency] = useState("");
  const [tariffRanges, setTariffRanges] = useState<TariffRange[]>([]);
  const [tariffRangeDraft, setTariffRangeDraft] = useState<TariffRangeDraft>(emptyTariffRangeDraft);
  const [tariffError, setTariffError] = useState("");
  const [paymentSubmittedByKind, setPaymentSubmittedByKind] = useState<Record<PaymentKind, boolean>>({ application: false, annualCertification: false });
  const fileUrls = useRef(new Set<string>());
  useEffect(() => () => {
    fileUrls.current.forEach((url) => URL.revokeObjectURL(url));
    fileUrls.current.clear();
  }, []);
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const requestedRole = params.get("role") as DemoRole | null;
    const nextRole = requestedRole && availableRoles.includes(requestedRole) ? requestedRole : "Empresa";
    setActiveRole(nextRole);
    const requestedSection = params.get("area");
    if (sections.some((section) => section === requestedSection)) {
      const section = requestedSection as Section;
      const requiresAuditor = section === "Revisión auditor" && nextRole !== "Auditor";
      const requiresAdmin = section === "Baremos" && nextRole !== "Administración";
      setActiveSection(requiresAuditor || requiresAdmin ? "Expediente" : section);
    }
  }, [location.search, assignedRoles.join(",")]);

  const additionalSupportCountFor = (item: (typeof requirements)[number]) => (additionalSupportsByRequirement[item.code] ?? 0) + (supportRequestsByArea[item.area] ?? 0);
  const requirementsWithFiles = requirements.filter((item) => evidenceSlotsFor(item, additionalSupportCountFor(item)).some((slot) => (selectedFilesByEvidence[slot.id] ?? []).length > 0)).length;
  const totalSelectedFiles = Object.values(selectedFilesByEvidence).reduce((total, files) => total + files.length, 0);
  const evidenceSlotsWithFiles = Object.values(selectedFilesByEvidence).filter((files) => files.length > 0).length;
  const filteredRequirements = requirements.filter((item) => `${item.title} ${item.area} ${item.code}`.toLowerCase().includes(search.toLowerCase()));
  const requirementGroups = groupsFor(filteredRequirements);
  const companyNavigation = activeRole === "Auditor" ? ["Revisión auditor"] as Section[] : activeRole === "Administración" ? ["Baremos", "Pagos"] as Section[] : companySections;

  const selectSection = (section: Section) => {
    setActiveSection(section);
    const params = new URLSearchParams(window.location.search);
    if (section === "Expediente") params.delete("area");
    else params.set("area", section);
    window.history.replaceState(null, "", `/dashboard?${params.toString()}`);
    setMobileOpen(false);
  };
  const switchRole = (role: DemoRole) => {
    if (!availableRoles.includes(role)) return;
    const section = role === "Auditor" ? "Revisión auditor" : role === "Administración" ? "Baremos" : "Expediente";
    setActiveRole(role);
    setActiveSection(section);
    const params = new URLSearchParams();
    params.set("area", section);
    if (role !== "Empresa") params.set("role", role);
    window.history.replaceState(null, "", `/dashboard?${params.toString()}`);
    setMobileOpen(false);
  };
  const addFiles = (evidenceId: string, fileList: FileList | null) => {
    const currentFiles = selectedFilesByEvidence[evidenceId] ?? [];
    const acceptedFiles: File[] = [];
    let error = "";
    const acceptedExtensions = new Set(["pdf", "docx", "xlsx", "jpg", "jpeg", "png"]);
    for (const file of Array.from(fileList ?? [])) {
      const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
      if (!acceptedExtensions.has(extension)) {
        error = `${file.name} no tiene un formato permitido.`;
        continue;
      }
      if (file.size > 20 * 1024 * 1024) {
        error = `${file.name} supera el límite de 20 MB.`;
        continue;
      }
      if (currentFiles.length + acceptedFiles.length >= 5) {
        error = "Puedes seleccionar hasta 5 archivos por espacio de evidencia.";
        continue;
      }
      acceptedFiles.push(file);
    }
    if (acceptedFiles.length) {
      const localFiles = acceptedFiles.map((file) => {
        const url = URL.createObjectURL(file);
        fileUrls.current.add(url);
        return { file, url };
      });
      setSelectedFilesByEvidence((current) => ({ ...current, [evidenceId]: [...(current[evidenceId] ?? []), ...localFiles] }));
      setReviewStatusByEvidence((current) => ({ ...current, [evidenceId]: undefined }));
    }
    setFileErrors((current) => ({ ...current, [evidenceId]: error }));
  };
  const removeFile = (evidenceId: string, index: number) => {
    const removedFile = selectedFilesByEvidence[evidenceId]?.[index];
    if (removedFile) {
      URL.revokeObjectURL(removedFile.url);
      fileUrls.current.delete(removedFile.url);
    }
    setSelectedFilesByEvidence((current) => ({ ...current, [evidenceId]: (current[evidenceId] ?? []).filter((_, fileIndex) => fileIndex !== index) }));
    setReviewStatusByEvidence((current) => ({ ...current, [evidenceId]: undefined }));
    setFileErrors((current) => ({ ...current, [evidenceId]: "" }));
  };
  const reviewEvidence = (evidenceId: string, status: ReviewStatus) => {
    setReviewStatusByEvidence((current) => ({ ...current, [evidenceId]: status }));
  };
  const submitPaymentProof = (payment: PaymentKind) => {
    const evidenceId = paymentEvidenceId(payment);
    if (!(selectedFilesByEvidence[evidenceId] ?? []).length) return;
    setPaymentSubmittedByKind((current) => ({ ...current, [payment]: true }));
    setReviewStatusByEvidence((current) => ({ ...current, [evidenceId]: undefined }));
    setReviewNotesByEvidence((current) => ({ ...current, [evidenceId]: "" }));
  };
  const reopenEvidence = (evidenceId: string) => {
    setReviewStatusByEvidence((current) => ({ ...current, [evidenceId]: undefined }));
  };
  const evidenceStatus = (evidenceId: string) => reviewStatusByEvidence[evidenceId] ?? ((selectedFilesByEvidence[evidenceId] ?? []).length ? "En revisión" : "Pendiente");
  const paymentStatusLabel = (payment: PaymentKind) => {
    const evidenceId = paymentEvidenceId(payment);
    if (!(selectedFilesByEvidence[evidenceId] ?? []).length) return "Sin comprobante";
    if (!paymentSubmittedByKind[payment]) return "Borrador local";
    return evidenceStatus(evidenceId) === "En revisión" ? "En revisión CBDB" : evidenceStatus(evidenceId);
  };
  const addTariffRange = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const minimumRevenue = Number(tariffRangeDraft.minimumRevenue);
    const maximumRevenue = tariffRangeDraft.maximumRevenue === "" ? null : Number(tariffRangeDraft.maximumRevenue);
    if (maximumRevenue !== null && maximumRevenue <= minimumRevenue) {
      setTariffError("El límite superior debe ser mayor que el inferior.");
      return;
    }
    const overlaps = tariffRanges.some((range) => minimumRevenue <= (range.maximumRevenue ?? Infinity) && (maximumRevenue ?? Infinity) >= range.minimumRevenue);
    if (overlaps) {
      setTariffError("Este rango se cruza con otro tramo configurado.");
      return;
    }
    const range: TariffRange = {
      id: crypto.randomUUID(),
      minimumRevenue,
      maximumRevenue,
      applicationFee: Number(tariffRangeDraft.applicationFee),
      annualCertificationFee: Number(tariffRangeDraft.annualCertificationFee),
    };
    setTariffRanges((current) => [...current, range].sort((a, b) => a.minimumRevenue - b.minimumRevenue));
    setTariffRangeDraft(emptyTariffRangeDraft);
    setTariffError("");
  };
  const formatTariffAmount = (amount: number) => `$ ${new Intl.NumberFormat("es").format(amount)} ${tariffCurrency}`;
  const sendEvidenceMessage = (evidenceId: string) => {
    const text = (messageDraftsByEvidence[evidenceId] ?? "").trim();
    if (!text) return;
    setMessagesByEvidence((current) => ({
      ...current,
      [evidenceId]: [...(current[evidenceId] ?? []), { id: crypto.randomUUID(), author: activeRole, sentAt: new Date().toISOString(), text }],
    }));
    setMessageDraftsByEvidence((current) => ({ ...current, [evidenceId]: "" }));
  };
  const evidenceConversation = (evidenceId: string) => {
    const messages = messagesByEvidence[evidenceId] ?? [];
    const draft = messageDraftsByEvidence[evidenceId] ?? "";
    return <details className="evidence-conversation"><summary>Conversación de revisión <span>{messages.length}</span></summary><div className="evidence-conversation-body">{messages.length ? <ol className="evidence-message-list">{messages.map((message) => <li className={`evidence-message ${message.author === "Auditor" ? "from-auditor" : "from-company"}`} key={message.id}><div><strong>{message.author}</strong><time dateTime={message.sentAt}>{new Date(message.sentAt).toLocaleString("es", { dateStyle: "short", timeStyle: "short" })}</time></div><p>{message.text}</p></li>)}</ol> : <p className="conversation-empty">Aún no hay mensajes para esta evidencia.</p>}<label htmlFor={`message-${evidenceId}`}>Escribe un mensaje</label><textarea id={`message-${evidenceId}`} className="conversation-input" rows={2} maxLength={1000} value={draft} onChange={(event) => setMessageDraftsByEvidence((current) => ({ ...current, [evidenceId]: event.target.value }))} placeholder="Pregunta o comparte una aclaración sobre esta evidencia…"/><button type="button" className="primary-button small" disabled={!draft.trim()} onClick={() => sendEvidenceMessage(evidenceId)}>Enviar mensaje como {activeRole}</button></div></details>;
  };
  const requirementStatus = (item: (typeof requirements)[number]) => {
    const slots = evidenceSlotsFor(item, additionalSupportCountFor(item));
    const requiredSlots = slots.filter((slot) => slot.type === "Evidencia del requisito");
    if (requiredSlots.every((slot) => (selectedFilesByEvidence[slot.id] ?? []).length > 0 && reviewStatusByEvidence[slot.id] === "Aprobado")) return "Aprobado";
    if (requiredSlots.some((slot) => reviewStatusByEvidence[slot.id] === "Observado")) return "Observado";
    if (slots.some((slot) => (selectedFilesByEvidence[slot.id] ?? []).length > 0)) return "En revisión";
    return "Pendiente";
  };

  return (
    <div className="portal-shell">
      <aside className={`portal-sidebar ${mobileOpen ? "is-open" : ""}`}>
        <div className="brand-lockup">
          <div className="brand-mark">B</div>
          <div><div className="brand-name">Con B de Bienestar</div><div className="brand-caption">Portal de certificación</div></div>
          <button className="icon-button sidebar-close" aria-label="Cerrar menú" onClick={() => setMobileOpen(false)}><IconX size={18} /></button>
        </div>
        <div className="workspace-label">ESPACIO DE DEMOSTRACIÓN</div>
        <div className="org-switcher"><span className="org-avatar">E</span><span className="org-switcher-copy"><strong>Empresa de ejemplo</strong><small>{activeRole === "Auditor" ? "Vista de auditor" : activeRole === "Administración" ? "Pagos y baremos" : "Expediente demostrativo"}</small></span><IconChevronRight size={15} /></div>
        <div className="demo-role-switcher"><label htmlFor="demo-role">Perfil disponible</label><select id="demo-role" value={activeRole} onChange={(event) => switchRole(event.target.value as DemoRole)}>{availableRoles.map((role) => <option key={role}>{role}</option>)}</select></div>
        <div className="nav-section-label">{activeRole === "Auditor" ? "REVISIÓN" : activeRole === "Administración" ? "ADMINISTRACIÓN" : "PORTAL DE EMPRESA"}</div>
        <nav className="side-nav" aria-label="Navegación de demostración">
          {companyNavigation.map((section) => {
            const Icon = sectionIcons[section];
            return <button key={section} className={`nav-item ${activeSection === section ? "active" : ""}`} aria-current={activeSection === section ? "page" : undefined} onClick={() => selectSection(section)}><Icon size={19} stroke={1.7} /><span>{section}</span>{section === "Expediente" && <span className="nav-badge">{requirements.length}</span>}</button>;
          })}
        </nav>
        <div className="sidebar-bottom"><div className="help-card"><div className="help-icon"><IconLock size={18} /></div><strong>Demostración local</strong><p>Los archivos y revisiones solo viven en esta sesión del navegador.</p></div></div>
      </aside>

      <main className="portal-main">
        <header className="topbar">
          <button className="icon-button mobile-menu" aria-label="Abrir menú" onClick={() => setMobileOpen(true)}><IconMenu2 size={20} /></button>
          <div className="breadcrumbs"><span>Demostración</span><IconChevronRight size={15} /><strong>{activeSection}</strong></div>
          <div className="topbar-actions"><span className="updated-pill">DATOS FICTICIOS</span><a className="topbar-account" href="/sign-in">Ir al acceso</a></div>
        </header>
        <div className="page-content">
          <div className="welcome-row"><div><div className="eyebrow">VISTA DE DEMOSTRACIÓN · PERFIL {activeRole.toUpperCase()}</div><h1>{activeSection === "Inicio" ? "Bienvenida a tu espacio" : activeSection}<span className="title-period">.</span></h1><p className="page-intro">{activeSection === "Baremos" ? "Configura moneda y rangos de ingresos antes de publicar los importes oficiales." : "Explora cómo se organiza y revisa el expediente de la empresa."}</p></div><div className="updated-pill"><span className="live-dot" /> {evidenceSlotsWithFiles} espacios con archivos locales</div></div>

          {activeSection === "Inicio" && <>
            <section className="status-banner"><div className="status-icon"><IconClock size={21} /></div><div className="status-copy"><div className="status-heading">Expediente en preparación <span className="status-tag">Borrador</span></div><p>El reconocimiento aún no ha sido otorgado. La decisión corresponde al proceso de evaluación de CBDB.</p></div><button className="text-action" onClick={() => selectSection("Expediente")}>Ver expediente <IconArrowRight size={16} /></button></section>
            <div className="metrics-grid">
              <article className="metric-card"><span className="metric-icon metric-green"><IconFileText size={19} /></span><span className="metric-label">REQUISITOS DEL CATÁLOGO</span><strong>{requirements.length}</strong><small>En {areas.length - 1} áreas de impacto</small></article>
              <article className="metric-card"><span className="metric-icon metric-amber"><IconFileCheck size={19} /></span><span className="metric-label">ARCHIVOS LOCALES</span><strong>{totalSelectedFiles}</strong><small>No enviados al servidor</small></article>
              <article className="metric-card"><span className="metric-icon metric-blue"><IconCreditCard size={19} /></span><span className="metric-label">PAGO DE APLICACIÓN</span><strong className="metric-state">No habilitado</strong><small>Verificación manual por CBDB</small></article>
              <article className="metric-card"><span className="metric-icon metric-violet"><IconShieldCheck size={19} /></span><span className="metric-label">RECONOCIMIENTO</span><strong className="metric-state">No otorgado</strong><small>Requiere evaluación y aprobación</small></article>
            </div>
            <section className="content-grid"><div className="panel requirements-panel"><div className="panel-heading"><div><div className="eyebrow">EXPEDIENTE POR ÁREA</div><h2>Checklist de documentos</h2><p>Los requisitos y soportes se agrupan por área.</p></div><button className="outline-button" onClick={() => selectSection("Expediente")}>Ver expediente <IconArrowRight size={15} /></button></div><div className="checklist-preview">{requirements.slice(0, 3).map((item) => <div className="preview-row" key={item.code}><div className="file-icon"><IconFileText size={17} /></div><div className="preview-copy"><strong>{item.title}</strong><small>{item.area} · {item.code}</small></div><span className="pending-state">{requirementStatus(item)}</span></div>)}</div><button className="panel-footer-link" onClick={() => selectSection("Expediente")}>Explorar checklist <IconArrowRight size={15} /></button></div><div className="right-column"><div className="panel next-panel"><div className="eyebrow">SIGUIENTE PASO</div><div className="next-icon"><IconFileText size={20} /></div><h2>Prepara las evidencias</h2><p>Cada documento tiene su espacio de carga; los soportes complementarios se agregan cuando hacen falta.</p><button className="primary-button small" onClick={() => selectSection("Expediente")}>Ir al expediente <IconArrowRight size={16} /></button></div><div className="privacy-note"><IconLock size={17} /><p><strong>Revisión de auditor</strong><br />Cambia el perfil de demostración para revisar estados.</p></div></div></section>
          </>}

          {activeSection === "Expediente" && activeRole === "Empresa" && <>
            <div className="dossier-summary"><div><span className="eyebrow">ORGANIZACIÓN</span><strong>Empresa de ejemplo</strong></div><div><span className="eyebrow">ESTADO</span><strong className="neutral-status"><IconClock size={16} /> Borrador</strong></div><div><span className="eyebrow">CHECKLIST</span><strong>{totalSelectedFiles} archivos <span className="muted">en {requirementsWithFiles} de {requirements.length} requisitos</span></strong></div></div>
            <div className="catalog-toolbar"><div className="search-box"><IconSearch size={17} /><input aria-label="Buscar requisito" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar por título, área o código…" /></div><div className="select-wrap"><select aria-label="Área desplegada" value={expandedArea ?? "Gobernanza"} onChange={(event) => { const area = event.target.value as Area; setActiveArea(area); setExpandedArea(area); }}>{areas.slice(1).map((area) => <option key={area}>{area}</option>)}</select><IconChevronDown size={15} /></div></div>
            <div className="area-requirement-groups">{requirementGroups.map((group) => <section className="area-requirement-group" key={group.area}><button type="button" className="area-accordion-heading" aria-expanded={expandedArea === group.area} onClick={() => { setActiveArea(group.area); setExpandedArea((current) => current === group.area ? null : group.area); }}><span className={`area-badge ${areaColors[group.area]}`}>{group.area}</span><span>{group.items.length} requisito(s)</span><IconChevronDown className={expandedArea === group.area ? "area-accordion-chevron is-open" : "area-accordion-chevron"} size={16} /></button>{expandedArea === group.area && <div className="area-group-requirements">{group.items.map((item) => {
              const additionalSupportCount = additionalSupportCountFor(item);
              const slots = evidenceSlotsFor(item, additionalSupportCount);
              const filesInRequirement = slots.reduce((total, slot) => total + (selectedFilesByEvidence[slot.id] ?? []).length, 0);
              const status = requirementStatus(item);
              return <details key={item.code} className="requirement-card" open><summary><div className="requirement-main"><strong>{item.title}</strong><span>{item.code} · {filesInRequirement} archivo(s)</span></div><span className={`requirement-pending ${status === "Aprobado" ? "review-approved" : status === "Observado" ? "review-observed" : ""}`}><span />{status}</span><IconChevronDown className="requirement-chevron" size={17} /></summary><div className="requirement-details"><p>Completa la evidencia solicitada. Puedes agregar los soportes complementarios que necesites.</p>{supportRequestsByArea[item.area] > 0 && <p className="support-request-note">El auditor solicitó soportes adicionales para esta área.</p>}<div className="evidence-slots">{slots.map((slot) => {
                const files = selectedFilesByEvidence[slot.id] ?? [];
                const slotStatus = evidenceStatus(slot.id);
                return <article className="evidence-slot" key={slot.id}><div className="evidence-slot-heading"><div><span className="evidence-type">{slot.type}</span><strong>{slot.title}</strong></div><span className={`review-status ${slotStatus === "Aprobado" ? "review-approved" : slotStatus === "Observado" ? "review-observed" : files.length ? "review-inbox" : ""}`}>{slotStatus}</span></div><p className="evidence-slot-hint">{slot.type === "Evidencia del requisito" ? "Carga aquí la evidencia específica de este requisito." : supportRequestsByArea[item.area] > 0 ? "El auditor solicitó soportes complementarios para esta área." : "Carga aquí los archivos que complementan esta respuesta."}</p><label className="file-select-button" htmlFor={`files-${slot.id}`}>{files.length ? "Añadir archivo" : "Seleccionar archivo(s)"}</label><input className="file-picker-input" id={`files-${slot.id}`} type="file" accept=".pdf,.docx,.xlsx,.jpg,.jpeg,.png" multiple onChange={(event) => { addFiles(slot.id, event.currentTarget.files); event.currentTarget.value = ""; }} />{fileErrors[slot.id] && <p className="file-error" role="alert">{fileErrors[slot.id]}</p>}{files.length > 0 && <ul className="file-list">{files.map((evidence, fileIndex) => <li key={`${evidence.file.name}-${fileIndex}`}><span><a href={evidence.url} target="_blank" rel="noreferrer">{evidence.file.name}</a> · {(evidence.file.size / (1024 * 1024)).toFixed(2)} MB</span><button type="button" className="file-remove-button" onClick={() => removeFile(slot.id, fileIndex)}>Quitar</button></li>)}</ul>}{reviewStatusByEvidence[slot.id] && <div className={`review-feedback ${reviewStatusByEvidence[slot.id] === "Aprobado" ? "review-approved" : "review-observed"}`}><strong>{reviewStatusByEvidence[slot.id]}</strong><p>{reviewNotesByEvidence[slot.id] || "El auditor no añadió un comentario."}</p></div>}{evidenceConversation(slot.id)}</article>;
              })}</div><button type="button" className="additional-support-trigger" onClick={() => setAdditionalSupportsByRequirement((current) => ({ ...current, [item.code]: (current[item.code] ?? 0) + 1 }))}>Agregar otro soporte</button></div></details>;
            })}</div>}</section>)}{requirementGroups.length === 0 && <div className="no-results">No hay requisitos que coincidan con la búsqueda.</div>}</div>
          </>}

          {activeSection === "Revisión auditor" && activeRole === "Auditor" && <>
            <section className="status-banner"><div className="status-icon"><IconShieldCheck size={21} /></div><div className="status-copy"><div className="status-heading">Bandeja de revisión <span className="status-tag">Demo local</span></div><p>Revisa cada documento y los soportes por separado. Las decisiones solo cambian el estado de esta demo en el navegador.</p></div><button className="text-action" onClick={() => switchRole("Empresa")}>Volver a empresa <IconArrowRight size={16} /></button></section>
            <div className="dossier-summary"><div><span className="eyebrow">ORGANIZACIÓN</span><strong>Empresa de ejemplo</strong></div><div><span className="eyebrow">ARCHIVOS LOCALES</span><strong>{totalSelectedFiles}</strong></div><div><span className="eyebrow">ESPACIOS CON ARCHIVOS</span><strong>{evidenceSlotsWithFiles}</strong></div></div>
            <div className="auditor-review-list">{groupsFor(requirements).map((group) => <section className="area-requirement-group" key={group.area}><div className="area-group-heading"><span className={`area-badge ${areaColors[group.area]}`}>{group.area}</span><span>{group.items.length} requisito(s)</span>{supportRequestsByArea[group.area] > 0 && <span className="support-request-note">{supportRequestsByArea[group.area]} solicitud(es) enviada(s)</span>}<button type="button" className="outline-button small support-area-action" onClick={() => setSupportRequestsByArea((current) => ({ ...current, [group.area]: (current[group.area] ?? 0) + 1 }))}>Solicitar otro soporte del área</button></div>{group.items.map((item) => <article className="panel auditor-review-card" key={item.code}><div className="auditor-card-heading"><div className="auditor-document-title"><strong>{item.title}</strong><small>{item.code} · Estado: {requirementStatus(item)}</small></div><span className={`review-status ${requirementStatus(item) === "Aprobado" ? "review-approved" : requirementStatus(item) === "Observado" ? "review-observed" : "review-inbox"}`}>{requirementStatus(item)}</span></div><div className="auditor-evidence-slots">{evidenceSlotsFor(item, additionalSupportCountFor(item)).map((slot) => {
              const files = selectedFilesByEvidence[slot.id] ?? [];
              const status = evidenceStatus(slot.id);
              return <div className="auditor-evidence-slot" key={slot.id}><div className="evidence-slot-heading"><div><span className="evidence-type">{slot.type}</span><strong>{slot.title}</strong></div><span className={`review-status ${status === "Aprobado" ? "review-approved" : status === "Observado" ? "review-observed" : files.length ? "review-inbox" : ""}`}>{status}</span></div>{files.length ? <ul className="auditor-file-list">{files.map((evidence, index) => <li key={`${evidence.file.name}-${index}`}><IconFileText size={17} /><div><strong>{evidence.file.name}</strong><small>{(evidence.file.size / (1024 * 1024)).toFixed(2)} MB</small></div><a href={evidence.url} target="_blank" rel="noreferrer">Abrir archivo</a></li>)}</ul> : <p className="auditor-empty">Sin archivo para este espacio.</p>}<label className="review-note-label" htmlFor={`review-note-${slot.id}`}>Comentario del auditor</label><textarea id={`review-note-${slot.id}`} className="review-note-input" value={reviewNotesByEvidence[slot.id] ?? ""} onChange={(event) => setReviewNotesByEvidence((current) => ({ ...current, [slot.id]: event.target.value }))} placeholder="Escribe una observación para este documento…" /><div className="review-actions"><button type="button" className="primary-button small" disabled={!files.length} onClick={() => reviewEvidence(slot.id, "Aprobado")}>Aprobar documento</button><button type="button" className="outline-button small" disabled={!files.length} onClick={() => reviewEvidence(slot.id, "Observado")}>Solicitar corrección</button>{reviewStatusByEvidence[slot.id] && <button type="button" className="panel-footer-link" onClick={() => reopenEvidence(slot.id)}>Reabrir revisión</button>}</div>{evidenceConversation(slot.id)}</div>;
            })}</div></article>)}</section>)}</div>
          </>}

          {activeSection === "Baremos" && activeRole === "Administración" && <>
            <section className="status-banner"><div className="status-icon"><IconCreditCard size={21} /></div><div className="status-copy"><div className="status-heading">Configuración de baremos <span className="status-tag">Demo local</span></div><p>Los importes se mantendrán como borrador en esta sesión. No se mostrarán a las empresas ni se guardarán en la base de datos.</p></div></section>
            <div className="tariff-settings-grid">
              <section className="panel tariff-configuration-panel"><div className="panel-heading"><div><div className="eyebrow">CRITERIO DE CLASIFICACIÓN</div><h2>Ingresos anuales</h2><p>Define la moneda y los tramos que aprobará CBDB.</p></div></div>
                <form className="tariff-form" onSubmit={addTariffRange}>
                  <label>Moneda (código ISO 4217)<input disabled={tariffRanges.length > 0} required minLength={3} maxLength={3} pattern="[A-Za-z]{3}" value={tariffCurrency} onChange={(event) => setTariffCurrency(event.target.value.toUpperCase())} placeholder="Código de moneda" /></label>
                  {tariffRanges.length > 0 && <p className="tariff-field-hint">Para cambiar la moneda, elimina primero los tramos existentes.</p>}
                  <div className="tariff-field-grid">
                    <label>Ingreso anual desde<div className="tariff-amount-input"><span aria-hidden="true">$</span><input type="number" min="0" step="0.01" required value={tariffRangeDraft.minimumRevenue} onChange={(event) => setTariffRangeDraft((current) => ({ ...current, minimumRevenue: event.target.value }))} placeholder="Mínimo del tramo" /></div></label>
                    <label>Ingreso anual hasta<div className="tariff-amount-input"><span aria-hidden="true">$</span><input type="number" min={tariffRangeDraft.minimumRevenue || "0"} step="0.01" value={tariffRangeDraft.maximumRevenue} onChange={(event) => setTariffRangeDraft((current) => ({ ...current, maximumRevenue: event.target.value }))} placeholder="Sin límite superior" /></div></label>
                    <label>Arancel de aplicación<div className="tariff-amount-input"><span aria-hidden="true">$</span><input type="number" min="0" step="0.01" required value={tariffRangeDraft.applicationFee} onChange={(event) => setTariffRangeDraft((current) => ({ ...current, applicationFee: event.target.value }))} placeholder="Importe por definir" /></div></label>
                    <label>Certificación anual<div className="tariff-amount-input"><span aria-hidden="true">$</span><input type="number" min="0" step="0.01" required value={tariffRangeDraft.annualCertificationFee} onChange={(event) => setTariffRangeDraft((current) => ({ ...current, annualCertificationFee: event.target.value }))} placeholder="Importe por definir" /></div></label>
                  </div>
                  {tariffError && <p className="file-error" role="alert">{tariffError}</p>}
                  <button type="submit" className="primary-button small" disabled={!tariffCurrency}>Agregar tramo</button>
                </form>
              </section>
              <section className="panel tariff-ranges-panel"><div className="panel-heading"><div><div className="eyebrow">BORRADOR ACTUAL</div><h2>Tramos de ingresos <span className="muted">{tariffRanges.length}</span></h2></div></div>
                {tariffRanges.length ? <ul className="tariff-range-list">{tariffRanges.map((range) => <li className="tariff-range-card" key={range.id}><div><strong>{formatTariffAmount(range.minimumRevenue)} — {range.maximumRevenue === null ? "Sin límite superior" : formatTariffAmount(range.maximumRevenue)}</strong><span>Aplicación: {formatTariffAmount(range.applicationFee)}</span><span>Certificación anual: {formatTariffAmount(range.annualCertificationFee)}</span></div><button type="button" className="file-remove-button" aria-label="Eliminar tramo" onClick={() => setTariffRanges((current) => current.filter((item) => item.id !== range.id))}>Eliminar</button></li>)}</ul> : <div className="tariff-empty-state"><IconCreditCard size={24} /><strong>Aún no hay tramos configurados</strong><p>Agrega aquí los rangos e importes cuando CBDB defina el baremo oficial.</p></div>}
              </section>
            </div>
            <section className="panel tariff-publish-location"><div><div className="eyebrow">DESTINO DEL BAREMO PUBLICADO</div><h2>Portal de Empresa <span>→</span> Pagos</h2><p>Los importes oficiales se mostrarán allí según el tramo de ingresos anuales de la organización.</p></div><button type="button" className="outline-button small" onClick={() => { switchRole("Empresa"); selectSection("Pagos"); }}>Ver ubicación en Pagos</button></section>
          </>}

          {activeSection === "Pagos" && activeRole === "Administración" && <><section className="status-banner"><div className="status-icon"><IconCreditCard size={21} /></div><div className="status-copy"><div className="status-heading">Revisión manual de comprobantes <span className="status-tag">Demo local</span></div><p>Revisa los comprobantes enviados por la empresa. Aprobarlos no registra ni confirma un pago real.</p></div></section><div className="payment-review-list">{paymentTypes.map((payment) => {
            const evidenceId = paymentEvidenceId(payment.id);
            const files = selectedFilesByEvidence[evidenceId] ?? [];
            const submitted = paymentSubmittedByKind[payment.id];
            const status = evidenceStatus(evidenceId);
            return <article className="panel payment-review-card" key={payment.id}><div className="panel-heading"><div><div className="eyebrow">COMPROBANTE</div><h2>{payment.label}</h2></div><span className={`review-status ${status === "Aprobado" ? "review-approved" : status === "Observado" ? "review-observed" : submitted ? "review-inbox" : ""}`}>{submitted ? status === "En revisión" ? "Pendiente de revisión" : status : "Sin envío"}</span></div>{submitted && files.length ? <><ul className="auditor-file-list payment-review-files">{files.map((evidence, index) => <li key={`${evidence.file.name}-${index}`}><IconFileText size={17} /><div><strong>{evidence.file.name}</strong><small>{(evidence.file.size / (1024 * 1024)).toFixed(2)} MB</small></div><a href={evidence.url} target="_blank" rel="noreferrer">Abrir</a></li>)}</ul><label className="review-note-label" htmlFor={`payment-review-note-${payment.id}`}>Comentario de CBDB</label><textarea id={`payment-review-note-${payment.id}`} className="review-note-input" value={reviewNotesByEvidence[evidenceId] ?? ""} onChange={(event) => setReviewNotesByEvidence((current) => ({ ...current, [evidenceId]: event.target.value }))} placeholder="Agrega una observación para la empresa…"/><div className="review-actions"><button type="button" className="primary-button small" onClick={() => { reviewEvidence(evidenceId, "Aprobado"); setReviewNotesByEvidence((current) => ({ ...current, [evidenceId]: current[evidenceId] ?? "" })); }}>Aprobar comprobante</button><button type="button" className="outline-button small" disabled={!reviewNotesByEvidence[evidenceId]?.trim()} onClick={() => reviewEvidence(evidenceId, "Observado")}>Solicitar corrección</button></div></> : <p className="auditor-empty">{submitted ? "El envío no tiene un archivo disponible en esta sesión." : "Aún no hay un comprobante enviado para este concepto."}</p>}</article>;
          })}</div></>}

          {activeSection === "Pagos" && activeRole === "Empresa" && <><section className="panel published-tariff-panel"><div className="panel-heading"><div><div className="eyebrow">BAREMO VIGENTE</div><h2>Importes de referencia</h2><p>Los importes oficiales aparecerán aquí cuando CBDB publique una versión.</p></div><span className="status-tag">Pendiente de publicación</span></div><div className="published-tariff-values"><div><span>Arancel de aplicación</span><strong>—</strong><small>Según ingresos anuales</small></div><div><span>Certificación anual</span><strong>—</strong><small>Según ingresos anuales</small></div></div></section><div className="payment-flow-card"><div className="payment-flow-head"><div className="metric-icon metric-amber"><IconCreditCard size={20} /></div><div><h2>Comprobantes y revisión manual</h2><p>El personal autorizado de CBDB verificaría cada comprobante antes de cambiar el estado.</p></div></div><div className="human-review-note"><IconLock size={17} /><p><strong>La recepción del comprobante no confirma el pago.</strong><br />Esta demo usa archivos locales y no registra ni confirma pagos reales.</p></div><div className="payment-steps"><div><span>01</span><strong>Arancel de aplicación</strong><small>Importe definido por el baremo vigente.</small></div><div><span>02</span><strong>Comprobante privado</strong><small>Pendiente de conexión segura.</small></div><div><span>03</span><strong>Revisión CBDB</strong><small>Decisión humana con historial.</small></div></div></div><section className="panel payment-proof-panel"><div className="panel-heading"><div><div className="eyebrow">ENVÍO A REVISIÓN</div><h2>Comprobantes de pago</h2><p>Elige el concepto, adjunta el archivo y envíalo para revisión manual.</p></div><span className="status-tag">Archivos locales</span></div><div className="payment-proof-list">{paymentTypes.map((payment) => {
            const evidenceId = paymentEvidenceId(payment.id);
            const files = selectedFilesByEvidence[evidenceId] ?? [];
            const submitted = paymentSubmittedByKind[payment.id];
            const status = evidenceStatus(evidenceId);
            const canEdit = !submitted || status === "Observado";
            return <article className="payment-proof-card" key={payment.id}><div className="payment-proof-heading"><div><span className="evidence-type">{payment.label}</span><strong>{paymentStatusLabel(payment.id)}</strong></div><span className={`review-status ${status === "Aprobado" ? "review-approved" : status === "Observado" ? "review-observed" : submitted ? "review-inbox" : ""}`}>{paymentStatusLabel(payment.id)}</span></div>{status === "Observado" && reviewNotesByEvidence[evidenceId] && <p className="payment-review-comment"><strong>Observación de CBDB:</strong> {reviewNotesByEvidence[evidenceId]}</p>}{files.length > 0 && <ul className="payment-proof-files">{files.map((evidence, index) => <li key={`${evidence.file.name}-${index}`}><span><IconFileText size={16}/>{evidence.file.name}</span>{(!submitted || status === "Observado") && <button type="button" className="file-remove-button" onClick={() => { removeFile(evidenceId, index); setPaymentSubmittedByKind((current) => ({ ...current, [payment.id]: false })); }}>Quitar</button>}</li>)}</ul>}{canEdit && <div className="payment-proof-actions"><label className="file-select-button" htmlFor={`payment-proof-${payment.id}`}>{files.length ? "Añadir archivo" : "Seleccionar comprobante"}</label><input className="file-picker-input" id={`payment-proof-${payment.id}`} type="file" accept=".pdf,.docx,.xlsx,.jpg,.jpeg,.png" multiple onChange={(event) => { addFiles(evidenceId, event.currentTarget.files); if (event.currentTarget.files?.length) setPaymentSubmittedByKind((current) => ({ ...current, [payment.id]: false })); event.currentTarget.value = ""; }} />{files.length > 0 && !submitted && <button type="button" className="primary-button small" onClick={() => submitPaymentProof(payment.id)}>Enviar a revisión</button>}</div>}{fileErrors[evidenceId] && <p className="file-error" role="alert">{fileErrors[evidenceId]}</p>}</article>;
          })}</div><p className="payment-demo-note">Demo local: los archivos no se guardan en el servidor; usa documentos de prueba.</p></section><div className="dossier-summary payment-status-row"><div><span className="eyebrow">APLICACIÓN</span><strong>{paymentStatusLabel("application")}</strong></div><div><span className="eyebrow">CERTIFICACIÓN ANUAL</span><strong>{paymentStatusLabel("annualCertification")}</strong></div><div><span className="eyebrow">VERIFICACIÓN</span><strong>Manual por CBDB</strong></div></div></>}

          {activeSection === "Certificación" && activeRole === "Empresa" && <><div className="empty-panel certification-empty"><div className="cert-seal"><IconShieldCheck size={27} /></div><span className="eyebrow">RECONOCIMIENTO AÚN NO OTORGADO</span><h2>El proceso todavía no ha finalizado</h2><p>La certificación requiere evaluación satisfactoria, evidencias aceptadas, clasificación económica, pagos verificados y aprobación formal de CBDB. La evaluación de Bítaca por sí sola no otorga el reconocimiento.</p><button className="outline-button" onClick={() => selectSection("Expediente")}>Revisar expediente <IconArrowRight size={15} /></button></div><div className="renewal-info"><IconClock size={18} /><span>La vigencia prevista es de tres años desde el otorgamiento formal. El pago anual no renueva por sí solo esa vigencia.</span></div><div className="payment-steps"><div><span>01</span><strong>Evaluación</strong><small>Pendiente de completar</small></div><div><span>02</span><strong>Aprobación CBDB</strong><small>No otorgada</small></div><div><span>03</span><strong>Vigencia</strong><small>Comienza tras la aprobación formal</small></div></div></>}

          {activeSection === "Perfil institucional" && activeRole === "Empresa" && <><div className="empty-panel profile-empty"><div className="empty-icon"><IconBuilding size={23} /></div><span className="eyebrow">DIRECTORIO PÚBLICO</span><h2>Perfil aún no publicado</h2><p>La organización de ejemplo no aparece en ningún directorio. CBDB tendría que aprobar la publicación después de cumplir las condiciones del reconocimiento.</p><span className="locked-tag"><IconLock size={13} /> Publicación bloqueada</span></div><div className="dossier-summary"><div><span className="eyebrow">NOMBRE VISIBLE</span><strong>Empresa de ejemplo</strong></div><div><span className="eyebrow">ESTADO</span><strong>No publicado</strong></div><div><span className="eyebrow">EDICIÓN</span><strong>No disponible en esta demo</strong></div></div></>}

          <div className="footer-note">Demo interactiva <span>·</span> Archivos y decisiones son locales; no se envían ni persisten.</div>
        </div>
      </main>
      {mobileOpen && <button className="mobile-backdrop" aria-label="Cerrar menú" onClick={() => setMobileOpen(false)} />}
    </div>
  );
}
