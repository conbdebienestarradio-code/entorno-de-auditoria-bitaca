import { and, eq, ne, type SQL } from "drizzle-orm";
import { createError, setResponseHeader, type H3Event } from "h3";
import { z } from "zod";

import { getDb, schema } from "./db";
import { acceptedInvitationsForAccount } from "./dossier-invitations";
import { getPortalRoles } from "./portal-roles";
import { getSupabaseSession, isSameOriginAuthRequest } from "./supabase-auth";

export const evidenceScope = z.object({ organizationId: z.uuid(), dossierId: z.uuid(), requirementId: z.string().min(1).max(160) });

export function evidenceRound(dossierId: string, requirementId: string, round: number) {
  const evidence = schema.dossierEvidence;
  return and(eq(evidence.dossierId, dossierId), eq(evidence.requirementId, requirementId), eq(evidence.round, round));
}

export async function requireEvidenceAccess(event: H3Event, scope: z.infer<typeof evidenceScope>, mode: "read" | "upload" | "comment" = "read") {
  setResponseHeader(event, "Cache-Control", "private, no-store");
  if (mode !== "read" && !isSameOriginAuthRequest(event)) throw createError({ statusCode: 403, statusMessage: "Solicitud no válida." });
  const session = await getSupabaseSession(event);
  if (!session?.emailVerified) throw createError({ statusCode: 401, statusMessage: "Inicia sesión para acceder a las evidencias." });
  const { dossiers, organizations, dossierInvitations } = schema;
  const db = getDb();
  const [dossier] = await db.select({ ownerEmail: organizations.ownerEmail, member: dossierInvitations.id })
    .from(dossiers).innerJoin(organizations, eq(organizations.id, dossiers.organizationId))
    .leftJoin(dossierInvitations, and(eq(dossierInvitations.dossierId, dossiers.id), acceptedInvitationsForAccount(session.email, session.authUserId)))
    .where(and(eq(dossiers.id, scope.dossierId), eq(dossiers.organizationId, scope.organizationId))).limit(1);
  if (dossier) {
    const isCompany = dossier.ownerEmail.toLowerCase() === session.email.toLowerCase() || Boolean(dossier.member);
    if (isCompany && mode !== "comment") return { ...session, authorRole: "empresa" as const };
    if (mode !== "upload") {
      const roles = await getPortalRoles(session);
      if (roles.includes("auditor") || roles.includes("admin")) return { ...session, authorRole: "auditoria" as const };
    }
    if (isCompany) return { ...session, authorRole: "empresa" as const };
  }
  throw createError({ statusCode: 404, statusMessage: "No se encontró un expediente accesible." });
}

function reviewableAssignment() {
  const { dossierRequirements, requirements } = schema;
  return and(eq(dossierRequirements.required, true), ne(dossierRequirements.updatedBy, "system-migration"), eq(requirements.active, true));
}

export function activeAssignment(dossierId: string, requirementId: string) {
  const { dossierRequirements } = schema;
  return and(eq(dossierRequirements.dossierId, dossierId), eq(dossierRequirements.requirementId, requirementId), reviewableAssignment());
}

export async function requireEvidenceReviewer(event: H3Event, write = false) {
  setResponseHeader(event, "Cache-Control", "private, no-store");
  if (write && !isSameOriginAuthRequest(event)) throw createError({ statusCode: 403, statusMessage: "Solicitud no válida." });
  const session = await getSupabaseSession(event);
  if (!session?.emailVerified) throw createError({ statusCode: 401, statusMessage: "Inicia sesión para acceder a la revisión de evidencias." });
  const roles = await getPortalRoles(session);
  if (!roles.includes("auditor") && !roles.includes("admin")) throw createError({ statusCode: 403, statusMessage: "No tienes permiso para revisar evidencias." });
  return session;
}

export function reviewableEvidence(condition?: SQL, db: Pick<ReturnType<typeof getDb>, "select"> = getDb()) {
  const { dossierEvidence: evidence, dossierRequirements: assignments, requirements, dossiers, organizations } = schema;
  return db.select({
    id: evidence.id,
    dossierId: evidence.dossierId,
    requirementId: evidence.requirementId,
    fileName: evidence.fileName,
    round: evidence.round,
    uploadedAt: evidence.uploadedAt,
    requirementCode: requirements.code,
    requirementTitle: requirements.title,
    area: requirements.area,
    organizationId: dossiers.organizationId,
    organizationName: organizations.name,
  }).from(evidence)
    .innerJoin(assignments, and(eq(assignments.dossierId, evidence.dossierId), eq(assignments.requirementId, evidence.requirementId)))
    .innerJoin(requirements, eq(requirements.id, assignments.requirementId))
    .innerJoin(dossiers, eq(dossiers.id, evidence.dossierId))
    .innerJoin(organizations, eq(organizations.id, dossiers.organizationId))
    .where(and(reviewableAssignment(), condition));
}

export function matchesEvidenceFormat(extension: string, bytes: Buffer) {
  if (extension === "pdf") return bytes.subarray(0, 5).toString("ascii") === "%PDF-";
  if (extension === "png") return bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"));
  if (extension === "jpg" || extension === "jpeg") return bytes.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex"));
  if (extension === "docx" || extension === "xlsx") return bytes.subarray(0, 4).equals(Buffer.from("504b0304", "hex"))
    && bytes.includes(Buffer.from("[Content_Types].xml"))
    && bytes.includes(Buffer.from(extension === "docx" ? "word/document.xml" : "xl/workbook.xml"));
  return false;
}
