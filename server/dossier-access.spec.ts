import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { and, eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { H3 } from "h3";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { actaEvidenceLimitMb, actaRequirementId, evidenceBytesPerMb, evidencePartBytes, evidenceRequestBytes } from "../app/lib/dossier-evidence";
import dashboard from "../actions/get-certification-dashboard";
import createOrganization from "../actions/create-organization";
import accountRoles from "../actions/get-current-user-roles";
import manageInvitation from "../actions/manage-dossier-invitation";
import reviewBitaReport from "../actions/review-bita-report";
import saveCertificationTariffs from "../actions/save-certification-tariffs";
import publishCertificationTariffs from "../actions/publish-certification-tariffs";
import getPublishedCertificationTariffs from "../actions/get-published-certification-tariffs";
import getPublishedCertifiedCompanies from "../actions/get-published-certified-companies";
import directoryProfile from "./routes/api/organizations/[organizationId]/directory-profile";
import certificationStatus from "./routes/api/organizations/[organizationId]/certification-status.put";
import directoryLogo from "./routes/api/directory-logo.get";
import * as schema from "../drizzle/schema";
import invitedSignup from "./routes/api/auth/supabase/invited-signup.post";
import publicSignup from "./routes/api/auth/supabase/signup.post";
import { hashInvitationToken } from "./dossier-invitations";
import { directoryProfileSchema } from "./directory-profile-schema";
import accept from "./routes/api/dossier-invitation-accept.post";
import notifications from "./routes/api/dossier-invitation-notifications.get";
import evidenceNotifications from "./routes/api/dossier-evidence-notifications.get";
import markEvidenceSeen from "./routes/api/dossier-evidence-notifications.post";
import reviewEvidence from "./routes/api/dossier-evidence-review.post";
import listComments from "./routes/api/dossier-comments.get";
import sendComment from "./routes/api/dossier-comments.post";
import portalAccount from "./routes/api/portal-account.get";
import portalDossier from "./routes/api/portal-dossier.get";
import download from "./routes/api/dossier-evidence.get";
import upload from "./routes/api/dossier-evidence.post";
import openBitaReport from "./routes/api/organizations/[organizationId]/bita-report.get";
import submitBitaReport from "./routes/api/organizations/[organizationId]/bita-report.post";
import openRifDocument from "./routes/api/organizations/[organizationId]/rif-document.get";
import submitRifDocument from "./routes/api/organizations/[organizationId]/rif-document.post";
import listPayments from "./routes/api/organizations/[organizationId]/payment-proofs.get";
import uploadPayment from "./routes/api/organizations/[organizationId]/payment-proofs.post";
import enablePayment from "./routes/api/organizations/[organizationId]/payment-availability.put";
import downloadPayment from "./routes/api/payment-proofs/[proofId].get";
import reviewPayment from "./routes/api/payment-proofs/[proofId]/review.post";

const mocks = vi.hoisted(() => ({ db: vi.fn(), session: vi.fn(), actor: vi.fn(), signup: vi.fn(), send: vi.fn(), sendPayment: vi.fn() }));
vi.mock("./db", async () => ({ getDb: mocks.db, schema: await import("../drizzle/schema") }));
vi.mock("@agent-native/core/server/request-context", () => ({ getRequestContext: mocks.actor, getRequestUserEmail: () => mocks.actor()?.userEmail }));
vi.mock("./supabase-auth", async (original) => ({ ...await original<typeof import("./supabase-auth")>(), getSupabaseSession: mocks.session, signUpWithSupabase: mocks.signup }));
vi.mock("./payment-mail", async (original) => ({ ...await original<typeof import("./payment-mail")>(), getPaymentMailConfiguration: async () => ({ senderEmail: "sender@example.test", recipientEmail: "billing@example.test" }), sendDossierInvitationEmail: mocks.send, sendPaymentProofEmail: mocks.sendPayment }));

const org = "d2d9a5dd-fd45-47d7-8e31-f49c5877b08e";
const otherOrg = "68222be0-065f-4664-956f-5fbf4225fcfc";
const dossier = "ca540988-7bc9-4ae5-96e8-fa8297900e34";
const otherDossier = "20b00cbc-b0e6-4f69-a6fc-27825d932ab3";
const email = "member@example.test";
const auditor = { authUserId: "auditor-1", userEmail: "audit@example.test" };
const administrator = { authUserId: "admin-1", userEmail: "admin@example.test" };
const member = { authUserId: "member-1", userEmail: email };
const fixture = "%PDF-1.7\nfixture\n";
const ui = { caller: "frontend" as const };

const client = new PGlite();
const db = drizzle(client, { schema });
const api = new H3().post("/signup", invitedSignup).post("/register", publicSignup).post("/accept", accept).get("/notifications", notifications).post("/file", upload).get("/file", download).get("/account", portalAccount).get("/dossier", portalDossier)
  .get("/payments/:organizationId", listPayments).post("/payments/:organizationId", uploadPayment).put("/payments/:organizationId", enablePayment)
  .get("/proof/:proofId", downloadPayment).post("/proof/:proofId/review", reviewPayment)
  .get("/bita/:organizationId", openBitaReport).post("/bita/:organizationId", submitBitaReport)
  .get("/rif/:organizationId", openRifDocument).post("/rif/:organizationId", submitRifDocument)
  .get("/evidence-notifications", evidenceNotifications).post("/evidence-notifications", markEvidenceSeen)
  .post("/evidence-review", reviewEvidence)
  .get("/comments", listComments).post("/comments", sendComment)
  .get("/profile/:organizationId", directoryProfile).put("/profile/:organizationId", directoryProfile)
  .put("/certify/:organizationId", certificationStatus).get("/directory-logo", directoryLogo);

function identity(actor: typeof member | null, emailVerified = true) {
  mocks.actor.mockReturnValue(actor);
  mocks.session.mockResolvedValue(actor ? { userId: actor.authUserId, authUserId: actor.authUserId, email: actor.userEmail, emailVerified } : null);
}

function post(path: string, body: Record<string, string | number> | File, site = "same-origin") {
  const isFile = body instanceof File;
  return api.fetch(new Request(`http://portal.example.test${path}`, { method: "POST", body: isFile ? body : JSON.stringify(body), headers: { "sec-fetch-site": site, ...(isFile ? { "X-Evidence-Name": encodeURIComponent(body.name) } : { "Content-Type": "application/json" }) } }));
}

function get(path: string) {
  return api.fetch(new Request(`http://portal.example.test${path}`));
}

function listNotifications() {
  return get("/notifications");
}

function evidencePath(organizationId = org, dossierId = dossier, requirementId = "fixture") {
  return `/file?${new URLSearchParams({ organizationId, dossierId, requirementId })}`;
}

function pdf(content = fixture) {
  return new File([content], "documento.pdf", { type: "application/pdf" });
}

function bitaPdf(score: string) {
  const content = `BT /F1 12 Tf 20 100 Td (Puntaje obtenido: ${score}) Tj ET\n`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}endstream`,
  ];
  let source = "%PDF-1.7\n";
  const offsets = objects.map((object, index) => {
    const offset = Buffer.byteLength(source);
    source += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(offset).padStart(10, "0")} 00000 n `;
  });
  const xref = Buffer.byteLength(source);
  return pdf(`${source}xref\n0 6\n0000000000 65535 f \n${offsets.join("\n")}\ntrailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
}

function submitProfilePdf(organizationId: string, field: "report" | "rif", file: File, site = "same-origin") {
  const body = new FormData();
  body.set(field, file);
  return api.fetch(new Request(`http://portal.example.test/${field === "report" ? "bita" : "rif"}/${organizationId}`, { method: "POST", headers: { "sec-fetch-site": site }, body }));
}

beforeAll(async () => {
  mocks.db.mockReturnValue(db);
  mocks.send.mockResolvedValue(undefined);
  mocks.signup.mockResolvedValue({ ok: true });
  const journal = JSON.parse(readFileSync("drizzle/migrations/meta/_journal.json", "utf8")) as { entries: { tag: string }[] };
  for (const { tag } of journal.entries) {
    if (tag === "0020_dossier_in_progress") {
      await db.insert(schema.organizations).values([{ id: org, name: "Empresa A", ownerEmail: "owner-a@example.test", annualRevenue: "100000" }, { id: otherOrg, name: "Empresa B", ownerEmail: "owner-b@example.test" }]);
      await db.insert(schema.dossiers).values([{ id: dossier, organizationId: org, status: "borrador" }, { id: otherDossier, organizationId: otherOrg, status: "en_revision" }]);
    }
    await client.exec(readFileSync(`drizzle/migrations/${tag}.sql`, "utf8"));
  }
  await db.insert(schema.portalUserRoles).values([
    { authUserId: auditor.authUserId, userEmail: auditor.userEmail, role: "auditor" },
    { authUserId: administrator.authUserId, userEmail: administrator.userEmail, role: "admin" },
  ]);
  await db.insert(schema.requirements).values(["fixture", "not-requested", "legacy"].map((id) => ({ id, code: id, area: "Gobernanza", title: id, instructions: "Adjunta", requestedEvidence: "Documento", maxFiles: 1 })));
  await db.insert(schema.dossierRequirements).values([
    { dossierId: dossier, requirementId: "fixture", required: true, updatedBy: auditor.userEmail },
    { dossierId: dossier, requirementId: "not-requested", required: false, updatedBy: auditor.userEmail },
    { dossierId: dossier, requirementId: "legacy", required: true, updatedBy: "system-migration" },
    { dossierId: otherDossier, requirementId: "fixture", required: true, updatedBy: auditor.userEmail },
  ]);
}, 20_000);
afterAll(() => client.close());

describe("private certification dossier", () => {
  const legacyToken = "a".repeat(64);

  it("moves only draft dossiers to in progress and rejects future drafts", async () => {
    identity(auditor);
    expect(await dashboard.run({ organizationId: org })).toMatchObject({ dossier: { id: dossier, status: "en_curso" } });
    expect(await dashboard.run({ organizationId: otherOrg })).toMatchObject({ dossier: { id: otherDossier, status: "en_revision" } });
    await expect(client.query("update cbdb_certification_dossiers set status = 'borrador' where id = $1", [dossier]))
      .rejects.toMatchObject({ code: "23514", constraint: "cbdb_certification_dossiers_no_draft_check" });
  });

  it("keeps the auditor's company list and roles across dossier selections", async () => {
    identity(auditor);
    const organizations = [{ id: org, name: "Empresa A" }, { id: otherOrg, name: "Empresa B" }];
    expect(await accountRoles.run({ include: "organizations" })).toMatchObject({ roles: ["auditor"], organizations });
    expect(await dashboard.run({ organizationId: org })).toMatchObject({ roles: ["auditor"], organizations, dossier: { id: dossier, organizationId: org }, isDossierGuest: false });
    expect(await dashboard.run({ organizationId: otherOrg })).toMatchObject({ roles: ["auditor"], organizations, dossier: { id: otherDossier, organizationId: otherOrg }, isDossierGuest: false });
    expect(await dashboard.run({ organizationId: "0b535765-5e14-419b-aa62-70bbe31845fc" })).toMatchObject({ roles: ["auditor"], organizations, organization: null, dossier: null });
  });

  it("returns the administrator's full list only to authorized accounts", async () => {
    identity(administrator);
    expect(await (await get("/account")).json()).toMatchObject({ email: administrator.userEmail, userId: administrator.authUserId, roles: ["admin"], organizations: [{ id: org }, { id: otherOrg }] });
    identity({ ...administrator, authUserId: "different-verified-account" });
    expect(await (await get("/account")).json()).toMatchObject({ email: administrator.userEmail, userId: "different-verified-account", roles: [], organizations: [] });
    expect(await (await get(`/dossier?organizationId=${org}`)).json()).toMatchObject({ roles: [], dossier: null });
    identity({ authUserId: "owner-a", userEmail: "owner-a@example.test" });
    expect(await accountRoles.run({ include: "organizations" })).toMatchObject({ email: "owner-a@example.test", roles: [], organizations: [{ id: org }] });
    expect(await dashboard.run({ organizationId: otherOrg })).toMatchObject({ organization: null, dossier: null });
  });

  it("does not grant access to a recipient who only knows the dossier's organization identifier", async () => {
    const path = `/dossier?organizationId=${org}`;
    identity(administrator);
    const adminResponse = await get(path);
    expect(adminResponse.headers.get("cache-control")).toBe("private, no-store");
    expect(await adminResponse.json()).toMatchObject({ email: administrator.userEmail, roles: ["admin"], dossier: { id: dossier } });
    identity(null);
    expect((await get(path)).status).toBe(401);
    expect((await get("/account")).status).toBe(401);
    identity({ authUserId: "mail-recipient", userEmail: "mail-recipient@example.test" });
    expect(await (await get(`${path}&email=${administrator.userEmail}`)).json()).toMatchObject({ email: "mail-recipient@example.test", roles: [], organizations: [], organization: null, dossier: null, evidenceFiles: [] });
    expect(await (await get("/account")).json()).toMatchObject({ email: "mail-recipient@example.test", roles: [], organizations: [] });
  });

  it("sends only an auditor-authorized invitation tied to the selected dossier", async () => {
    const invitation = { organizationId: org, dossierId: dossier, email, operation: "invite" as const };
    identity(member);
    await expect(manageInvitation.run(invitation, ui)).rejects.toMatchObject({ statusCode: 403 });
    identity(auditor);
    await expect(manageInvitation.run(invitation)).rejects.toMatchObject({ statusCode: 403 });
    await expect(manageInvitation.run({ ...invitation, organizationId: otherOrg }, ui)).rejects.toMatchObject({ statusCode: 404 });
    expect(mocks.send).not.toHaveBeenCalled();
    await expect(manageInvitation.run(invitation, ui)).resolves.toEqual({ email });
    const delivered = mocks.send.mock.lastCall?.[0];
    expect(delivered).toMatchObject({ to: email, organizationName: "Empresa A" });
    const link = new URL(delivered.invitationUrl);
    expect(link.pathname).toBe("/portal");
    expect(link.searchParams.get("notificaciones")).toBe("1");
    expect(link.hash).toBe("");
  });

  it("keeps older token links restricted to the verified invitee and grants only the matching dossier", async () => {
    await db.update(schema.dossierInvitations).set({ tokenHash: hashInvitationToken(legacyToken) }).where(eq(schema.dossierInvitations.email, email));
    const token = legacyToken;
    identity(null);
    const password = "Fixture-password-123!";
    expect((await post("/signup", { token, email, password }, "cross-site")).status).toBe(403);
    expect((await post("/signup", { token, email: "different@example.test", password })).status).toBe(409);
    expect(mocks.signup).not.toHaveBeenCalled();
    expect((await post("/signup", { token, email, password })).status).toBe(200);
    expect(mocks.signup).toHaveBeenCalledWith(email, password);
    identity(member, false);
    expect((await post("/accept", { token })).status).toBe(401);
    identity({ authUserId: "other-user", userEmail: "different@example.test" });
    expect((await post("/accept", { token })).status).toBe(409);
    identity(member);
    expect((await dashboard.run({})).organizations).toEqual([]);
    expect(await accountRoles.run({ include: "organizations" })).toMatchObject({ roles: [], organizations: [] });
    expect((await post("/accept", { token }, "cross-site")).status).toBe(403);
    const accepted = await post("/accept", { token });
    expect(await accepted.json()).toEqual({ organizationId: org });
    expect((await post("/accept", { token })).status).toBe(409);
    const data = await dashboard.run({ organizationId: org });
    expect(data.organizations).toEqual([{ id: org, name: "Empresa A" }]);
    expect(data.organization).toMatchObject({ ownerEmail: "", annualRevenue: null });
    expect(data).toMatchObject({ isDossierGuest: true, canManageRequirements: false, invitations: [] });
    expect(data.requirements.map(({ id }) => id)).toEqual(["fixture"]);
    expect(await dashboard.run({ organizationId: otherOrg })).toMatchObject({
      roles: [], organizations: [{ id: org, name: "Empresa A" }], organization: null, dossier: null, requirements: [], evidenceFiles: [], invitations: [],
    });
  });

  it("lets the company upload to active requests and the auditor download for review", async () => {
    identity(member);
    expect((await post(evidencePath(otherOrg, otherDossier), pdf())).status).toBe(404);
    expect((await post(evidencePath(otherOrg, dossier), pdf())).status).toBe(404);
    expect((await post(evidencePath(org, dossier, "not-requested"), pdf())).status).toBe(404);
    expect((await post(evidencePath(org, dossier, "legacy"), pdf())).status).toBe(404);
    expect((await post(evidencePath(), pdf("invalid document"))).status).toBe(400);
    expect((await post(evidencePath(), pdf(), "cross-site")).status).toBe(403);
    const submissions = await Promise.all([post(evidencePath(), pdf()), post(evidencePath(), pdf())]);
    expect(submissions.map(({ status }) => status).sort()).toEqual([200, 409]);
    const [file] = (await dashboard.run({ organizationId: org })).evidenceFiles;
    expect(file).toMatchObject({ fileName: "documento.pdf" });
    expect(file).not.toHaveProperty("fileBase64");
    const fileUrl = `http://portal.example.test${evidencePath()}&id=${file.id}`;
    identity({ authUserId: "other-user", userEmail: "owner-b@example.test" });
    expect((await api.fetch(new Request(fileUrl))).status).toBe(404);
    identity(auditor);
    const response = await api.fetch(new Request(fileUrl));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("content-disposition")).toMatch(/^attachment;/);
    expect(await response.text()).toBe(fixture);
    await db.update(schema.dossierRequirements).set({ required: false }).where(and(eq(schema.dossierRequirements.dossierId, dossier), eq(schema.dossierRequirements.requirementId, "fixture")));
    expect((await api.fetch(new Request(fileUrl))).status).toBe(404);
    await manageInvitation.run({ organizationId: org, dossierId: dossier, email, operation: "revoke" }, ui);
    identity(member);
    expect((await dashboard.run({})).organizations).toEqual([]);
    expect((await post(evidencePath(), pdf())).status).toBe(404);
  });

  it("accepts evidence at the size limit and rejects empty PDFs and files over either limit", async () => {
    const requirementId = "evidence-size-fixture";
    const smallerRequirementId = "evidence-size-small-fixture";
    await db.insert(schema.requirements).values([requirementId, smallerRequirementId].map((id) => ({
      id, code: id, area: "Gobernanza", title: "Acta constitutiva", instructions: "Adjunta el acta", requestedEvidence: "PDF", maxFileSizeMb: id === requirementId ? 20 : 1,
    })));
    await db.insert(schema.dossierRequirements).values([requirementId, smallerRequirementId].map((id) => ({
      dossierId: dossier, requirementId: id, required: true, updatedBy: auditor.userEmail,
    })));
    const fourMb = 4 * 1024 * 1024;
    const sizedPdf = (size: number) => new File([fixture, new Uint8Array(size - fixture.length)], "acta.pdf", { type: "application/pdf" });
    const path = evidencePath(org, dossier, requirementId);
    identity({ authUserId: "owner-a", userEmail: "owner-a@example.test" });
    expect((await post(path, pdf(""))).status).toBe(400);
    expect((await post(path, sizedPdf(fourMb + 1))).status).toBe(413);
    expect((await post(evidencePath(org, dossier, smallerRequirementId), sizedPdf(1024 * 1024 + 1))).status).toBe(413);
    expect((await post(path, sizedPdf(fourMb))).status).toBe(200);
    const { evidenceFiles } = await (await get(`/dossier?organizationId=${org}`)).json();
    expect(evidenceFiles.filter((file: { requirementId: string }) => [requirementId, smallerRequirementId].includes(file.requirementId))).toMatchObject([
      { requirementId, fileName: "acta.pdf" },
    ]);
    identity(auditor);
    const notices = await (await get(`/evidence-notifications?organizationId=${org}`)).json();
    expect(notices.files).toEqual(expect.arrayContaining([expect.objectContaining({ requirementId, fileName: "acta.pdf" })]));
    await db.delete(schema.dossierRequirements).where(inArray(schema.dossierRequirements.requirementId, [requirementId, smallerRequirementId]));
    await db.delete(schema.requirements).where(inArray(schema.requirements.id, [requirementId, smallerRequirementId]));
  });

  it("counts each accepted evidence upload per company and marks it seen only for the reviewing account", async () => {
    const path = "/evidence-notifications";
    const companyPath = `${path}?organizationId=${org}`;
    const requirementId = "notification-fixture";
    await db.insert(schema.requirements).values({ id: requirementId, code: "G-NOTICE", title: "Documentos de auditoría", area: "Gobernanza", instructions: "Adjunta", requestedEvidence: "Documento", maxFiles: 2 });
    await db.insert(schema.dossierRequirements).values([dossier, otherDossier].map((dossierId) => ({ dossierId, requirementId, required: true, updatedBy: auditor.userEmail })));
    identity(null);
    expect((await get(path)).status).toBe(401);
    identity(auditor, false);
    expect((await get(path)).status).toBe(401);
    identity(auditor);
    expect(await (await get(path)).json()).toMatchObject({ companies: [], files: [] });
    identity({ authUserId: "owner-a", userEmail: "owner-a@example.test" });
    const uploadA = evidencePath(org, dossier, requirementId);
    expect((await post(uploadA, pdf())).status).toBe(200);
    expect((await post(uploadA, new File([fixture], "segundo.pdf"))).status).toBe(200);
    expect((await post(uploadA, pdf())).status).toBe(409);
    expect((await get(companyPath)).status).toBe(403);
    identity({ authUserId: "owner-b", userEmail: "owner-b@example.test" });
    expect((await post(evidencePath(otherOrg, otherDossier, requirementId), pdf())).status).toBe(200);
    identity(auditor);
    const inbox = await get(companyPath);
    expect(inbox.status).toBe(200);
    expect(inbox.headers.get("cache-control")).toBe("private, no-store");
    const notices = await inbox.json();
    expect(notices).toMatchObject({ email: auditor.userEmail, organizationId: org, companies: [{ id: org, name: "Empresa A", pending: 2 }, { id: otherOrg, name: "Empresa B", pending: 1 }] });
    expect(notices.files).toHaveLength(2);
    expect(notices.files).toEqual(expect.arrayContaining([
      expect.objectContaining({ fileName: "documento.pdf", dossierId: dossier, requirementId, requirementCode: "G-NOTICE", area: "Gobernanza" }),
      expect.objectContaining({ fileName: "segundo.pdf", dossierId: dossier }),
    ]));
    expect(notices.files[0]).not.toHaveProperty("fileBase64");
    const evidenceId = notices.files[0].id;
    identity(member);
    expect((await get(companyPath)).status).toBe(403);
    expect((await post(path, { evidenceId })).status).toBe(403);
    identity(auditor);
    expect((await post(path, { evidenceId }, "cross-site")).status).toBe(403);
    expect((await post(path, { evidenceId: crypto.randomUUID() })).status).toBe(404);
    expect((await post(path, { evidenceId })).status).toBe(200);
    expect((await post(path, { evidenceId })).status).toBe(200);
    expect(await (await get(companyPath)).json()).toMatchObject({ companies: [{ id: org, pending: 1 }, { id: otherOrg, pending: 1 }], files: [{ id: notices.files[1].id }] });
    expect((await get(`${uploadA}&id=${evidenceId}`)).status).toBe(200);
    identity({ authUserId: "owner-a", userEmail: "owner-a@example.test" });
    expect((await (await get(`/dossier?organizationId=${org}`)).json()).requirements).toContainEqual(
      expect.objectContaining({ id: requirementId, evidenceReview: { status: "en_revision", round: 0, note: null } }),
    );
    identity(administrator);
    expect(await (await get(companyPath)).json()).toMatchObject({ companies: [{ id: org, pending: 2 }, { id: otherOrg, pending: 1 }] });
    const otherInbox = await (await get(`${path}?organizationId=${otherOrg}`)).json();
    expect(otherInbox.files).toMatchObject([{ dossierId: otherDossier }]);
    await db.update(schema.dossierRequirements).set({ required: false }).where(and(eq(schema.dossierRequirements.requirementId, requirementId), eq(schema.dossierRequirements.dossierId, otherDossier)));
    expect(await (await get(`${path}?organizationId=${otherOrg}`)).json()).toMatchObject({ companies: [{ id: org, pending: 2 }], files: [] });
  });

  it("shares unlimited paginated comments and attachments only with authorized participants without affecting review or score", async () => {
    const requirementId = "comment-fixture";
    const invitee = { authUserId: "comment-member", userEmail: "comment@example.test" };
    const invitationId = crypto.randomUUID();
    await db.insert(schema.dossierInvitations).values({ id: invitationId, dossierId: dossier, email: invitee.userEmail, tokenHash: "comment-test", expiresAt: new Date(Date.now() + 60_000).toISOString(), invitedBy: auditor.userEmail });
    await db.insert(schema.requirements).values({ id: requirementId, code: "G-CHAT", title: "Conversación", area: "Gobernanza", instructions: "Adjunta", requestedEvidence: "Documento", maxFiles: 1 });
    await db.insert(schema.dossierRequirements).values([dossier, otherDossier].map((dossierId) => ({ dossierId, requirementId, required: true, updatedBy: auditor.userEmail })));
    await db.insert(schema.dossierEvidenceReviews).values({ dossierId: dossier, requirementId, round: 2, status: "aprobado" });
    const paths = (organizationId = org, dossierId = dossier, id = requirementId) => `/comments?${new URLSearchParams({ organizationId, dossierId, requirementId: id })}`;
    const path = paths();
    const send = (message: string, attachment?: File, route = path, site = "same-origin") => {
      const body = new FormData();
      body.set("message", message);
      if (attachment) body.set("attachment", attachment);
      return api.fetch(new Request(`http://portal.example.test${route}`, { method: "POST", body, headers: { "sec-fetch-site": site } }));
    };
    const dossierPath = `/dossier?organizationId=${org}`;
    const inboxPath = `/evidence-notifications?organizationId=${org}`;
    identity(null);
    expect((await get(path)).status).toBe(401);
    identity(invitee, false);
    expect((await send("Sin verificar")).status).toBe(401);
    identity(invitee);
    expect((await get(path)).status).toBe(404);
    expect((await send("Invitación pendiente")).status).toBe(404);
    expect((await post("/accept", { invitationId })).status).toBe(200);
    expect((await send("Cruce", undefined, path, "cross-site")).status).toBe(403);
    expect((await send("   ")).status).toBe(400);
    expect((await send("a".repeat(4001))).status).toBe(400);
    expect((await send("Adjunto inválido", new File(["no es pdf"], "falso.pdf"))).status).toBe(400);
    expect((await send("Adjunto excesivo", new File([new Uint8Array(evidenceRequestBytes + 1)], "grande.pdf"))).status).toBe(413);
    expect((await send("Sin solicitar", undefined, paths(org, dossier, "not-requested"))).status).toBe(404);
    expect((await send("Heredado", undefined, paths(org, dossier, "legacy"))).status).toBe(404);
    identity(auditor);
    const before = await (await get(dossierPath)).json();
    const beforeInbox = await (await get(inboxPath)).json();
    expect((await send(" Adjunta una aclaración complementaria. ")).status).toBe(200);
    identity(invitee);
    const history = await get(path);
    expect(history.headers.get("cache-control")).toBe("private, no-store");
    expect(await history.json()).toMatchObject({ comments: [{ authorRole: "auditoria", mine: false, message: "Adjunta una aclaración complementaria." }] });
    expect((await send("", pdf())).status).toBe(200);
    for (let i = 0; i < 16; i++) expect((await send(`Seguimiento ${i}`)).status).toBe(200);
    identity(administrator);
    const first = await (await get(path)).json();
    expect(first.comments).toHaveLength(15);
    expect(first.nextCursor).toEqual(expect.any(String));
    const older = await (await get(`${path}&cursor=${encodeURIComponent(first.nextCursor)}`)).json();
    const all = [...first.comments, ...older.comments];
    expect(new Set(all.map(({ id }) => id)).size).toBe(18);
    expect(older.nextCursor).toBeNull();
    const complement = all.find(({ fileName }) => fileName === "documento.pdf");
    expect(complement).toMatchObject({ authorRole: "empresa", mine: false, message: "" });
    expect(complement).not.toHaveProperty("fileBase64");
    expect(complement).not.toHaveProperty("authorId");
    const downloadPath = `${path}&attachment=${complement.id}`;
    const file = await get(downloadPath);
    expect(file.headers.get("content-disposition")).toContain("attachment;");
    expect(file.headers.get("cache-control")).toBe("private, no-store");
    expect(await file.text()).toBe(fixture);
    expect((await get(`${paths(org, dossier, "fixture")}&attachment=${complement.id}`)).status).toBe(404);
    expect((await get(`${paths(otherOrg, otherDossier)}&attachment=${complement.id}`)).status).toBe(404);
    identity(invitee);
    const own = await (await get(`${path}&cursor=${encodeURIComponent(first.nextCursor)}`)).json();
    expect(own.comments).toContainEqual(expect.objectContaining({ id: complement.id, mine: true }));
    identity({ authUserId: "owner-b", userEmail: "owner-b@example.test" });
    expect((await get(path)).status).toBe(404);
    expect((await get(downloadPath)).status).toBe(404);
    expect((await send("Otra empresa")).status).toBe(404);
    identity({ authUserId: "owner-a", userEmail: "owner-a@example.test" });
    expect((await get(downloadPath)).status).toBe(200);
    expect((await send("Gracias por la aclaración.")).status).toBe(200);
    identity(auditor);
    const after = await (await get(dossierPath)).json();
    expect(after.evidenceFiles).toEqual(before.evidenceFiles);
    expect(after.bitaReport).toEqual(before.bitaReport);
    expect(after.requirements.find(({ id }: { id: string }) => id === requirementId).evidenceReview).toEqual({ status: "aprobado", round: 2, note: null });
    expect(await (await get(inboxPath)).json()).toEqual(beforeInbox);
    await db.update(schema.dossierRequirements).set({ required: false }).where(and(eq(schema.dossierRequirements.dossierId, dossier), eq(schema.dossierRequirements.requirementId, requirementId)));
    expect((await get(downloadPath)).status).toBe(404);
    expect((await send("Ya no está solicitado")).status).toBe(404);
    await db.delete(schema.dossierInvitations).where(eq(schema.dossierInvitations.id, invitationId));
    await db.delete(schema.requirements).where(eq(schema.requirements.id, requirementId));
  });

  it("reviews each requirement independently and accepts new correction rounds until approval", async () => {
    const requirementId = "review-fixture";
    const secondRequirementId = "separate-review-fixture";
    const invitee = { authUserId: "correction-member", userEmail: "correction@example.test" };
    const invitationId = crypto.randomUUID();
    await db.insert(schema.dossierInvitations).values({ id: invitationId, dossierId: dossier, email: invitee.userEmail, tokenHash: "correction-test-hash", expiresAt: new Date(Date.now() + 60_000).toISOString(), invitedBy: auditor.userEmail });
    await db.insert(schema.requirements).values([requirementId, secondRequirementId].map((id) => ({ id, code: id, title: id, area: "Gobernanza", instructions: "Adjunta", requestedEvidence: "Documento", maxFiles: id === requirementId ? 1 : 2 })));
    await db.insert(schema.dossierRequirements).values([
      { dossierId: dossier, requirementId, required: true, updatedBy: auditor.userEmail },
      { dossierId: dossier, requirementId: secondRequirementId, required: true, updatedBy: auditor.userEmail },
      { dossierId: otherDossier, requirementId, required: true, updatedBy: auditor.userEmail },
    ]);
    const uploadPath = evidencePath(org, dossier, requirementId);
    const secondUpload = evidencePath(org, dossier, secondRequirementId);
    const dossierPath = `/dossier?organizationId=${org}`;
    const next = (status: string, round = 0, extra: Record<string, string | number> = {}, site?: string) => post("/evidence-review", {
      organizationId: org, dossierId: dossier, requirementId, status, round, fileCount: 1, ...extra,
    }, site);
    const state = async (id = requirementId, path = dossierPath) => (await (await get(path)).json()).requirements.find((item: { id: string }) => item.id === id).evidenceReview;

    identity(null);
    expect((await next("en_revision")).status).toBe(401);
    identity(auditor);
    expect((await next("en_revision")).status).toBe(409);
    expect((await next("en_revision", 0, { organizationId: otherOrg })).status).toBe(404);
    expect((await next("en_revision", 0, { requirementId: "legacy" })).status).toBe(404);
    expect((await next("en_revision", 0, {}, "cross-site")).status).toBe(403);

    identity(invitee);
    expect((await post("/accept", { invitationId })).status).toBe(200);
    expect((await post(`${uploadPath}&round=1`, pdf())).status).toBe(409);
    expect((await post(uploadPath, pdf())).status).toBe(200);
    expect((await post(secondUpload, pdf())).status).toBe(200);
    expect((await post(secondUpload, new File([fixture], "otro-documento.pdf"))).status).toBe(200);
    expect((await next("en_revision")).status).toBe(403);
    expect(await (await get(`/dossier?organizationId=${otherOrg}`)).json()).toMatchObject({ requirements: [], evidenceFiles: [] });
    const { evidenceFiles: originalFiles } = await (await get(dossierPath)).json();
    const original = originalFiles.find((file: { requirementId: string }) => file.requirementId === requirementId);
    expect(original).toMatchObject({ round: 0 });

    identity(auditor);
    expect((await next("aprobado")).status).toBe(409);
    expect((await next("en_revision", 0, { requirementId: secondRequirementId })).status).toBe(409);
    expect((await post("/evidence-notifications", { evidenceId: original.id })).status).toBe(200);
    expect(await state()).toEqual({ status: "en_revision", round: 0, note: null });
    identity(invitee);
    expect((await post(uploadPath, pdf())).status).toBe(409);
    identity(auditor);
    const correction = await next("correcciones", 0, { note: "  Adjunta el documento firmado.  " });
    expect(correction.status).toBe(200);
    expect(correction.headers.get("cache-control")).toBe("private, no-store");
    identity(invitee);
    expect(await state()).toEqual({ status: "correcciones", round: 0, note: "Adjunta el documento firmado." });
    expect(await state(secondRequirementId)).toBeNull();
    expect((await post(uploadPath, pdf())).status).toBe(409);
    expect((await post(`${uploadPath}&round=1`, new File([fixture], "correccion-1.pdf"))).status).toBe(200);
    expect(await state()).toEqual({ status: "cargado", round: 1, note: null });
    expect((await post(`${uploadPath}&round=1`, pdf())).status).toBe(409);

    identity(administrator);
    expect((await post("/evidence-notifications", { evidenceId: original.id })).status).toBe(200);
    expect(await state()).toEqual({ status: "cargado", round: 1, note: null });
    identity(auditor);
    const inbox = await (await get(`/evidence-notifications?organizationId=${org}`)).json();
    expect(inbox.files).toEqual(expect.arrayContaining([expect.objectContaining({ requirementId, round: 1, fileName: "correccion-1.pdf" })]));
    expect((await next("en_revision", 0)).status).toBe(409);
    const corrected = inbox.files.find((file: { requirementId: string; round: number }) => file.requirementId === requirementId && file.round === 1);
    expect((await post("/evidence-notifications", { evidenceId: corrected.id })).status).toBe(200);
    expect(await state()).toEqual({ status: "en_revision", round: 1, note: null });
    expect((await next("correcciones", 1)).status).toBe(200);
    identity(administrator);
    expect((await post("/evidence-notifications", { evidenceId: corrected.id })).status).toBe(200);
    expect(await state()).toEqual({ status: "correcciones", round: 1, note: null });
    identity(invitee);
    expect((await post(`${uploadPath}&round=2`, new File([fixture], "correccion-2.pdf"))).status).toBe(200);
    identity(administrator);
    expect((await next("en_revision", 2)).status).toBe(200);
    expect((await next("aprobado", 1)).status).toBe(409);
    expect((await next("aprobado", 2)).status).toBe(200);
    const approvedFile = (await (await get(dossierPath)).json()).evidenceFiles.find((file: { requirementId: string; round: number }) => file.requirementId === requirementId && file.round === 2);
    expect((await post("/evidence-notifications", { evidenceId: approvedFile.id })).status).toBe(200);
    expect(await state(requirementId, `/dossier?organizationId=${otherOrg}`)).toBeNull();
    identity(invitee);
    expect(await state()).toEqual({ status: "aprobado", round: 2, note: null });
    expect((await post(`${uploadPath}&round=2`, pdf())).status).toBe(409);
    expect(await (await get(`${uploadPath}&id=${original.id}`)).text()).toBe(fixture);
    const { evidenceFiles } = await (await get(dossierPath)).json();
    expect(evidenceFiles.filter((file: { requirementId: string }) => file.requirementId === requirementId)).toMatchObject([
      { round: 0, fileName: "documento.pdf" }, { round: 1, fileName: "correccion-1.pdf" }, { round: 2, fileName: "correccion-2.pdf" },
    ]);
    await db.delete(schema.requirements).where(inArray(schema.requirements.id, [requirementId, secondRequirementId]));
  });

  it("lists only my live pending invitations and grants access only after a verified acceptance", async () => {
    const invitee = { authUserId: "pending-member", userEmail: "pending@example.test" };
    const pendingId = "6c1f4970-0f56-4ceb-b7de-0b4fb1cb3c7f";
    const expiredId = "e748eadc-d355-4be8-9c10-947d59ba4aef";
    await db.insert(schema.dossierInvitations).values([
      { id: pendingId, dossierId: otherDossier, email: invitee.userEmail, tokenHash: "pending-test-hash", expiresAt: new Date(Date.now() + 60_000).toISOString(), invitedBy: auditor.userEmail },
      { id: expiredId, dossierId: dossier, email: invitee.userEmail, tokenHash: "expired-test-hash", expiresAt: new Date(0).toISOString(), invitedBy: auditor.userEmail },
    ]);
    identity(null);
    expect((await listNotifications()).status).toBe(401);
    identity(member);
    expect(await (await listNotifications()).json()).toEqual({ email: member.userEmail, userId: member.authUserId, invitations: [] });
    expect((await post("/accept", { invitationId: pendingId })).status).toBe(409);
    identity(invitee, false);
    expect((await listNotifications()).status).toBe(401);
    expect((await post("/accept", { invitationId: pendingId })).status).toBe(401);
    identity(invitee);
    expect((await post("/accept", { invitationId: expiredId })).status).toBe(409);
    expect((await post("/accept", { invitationId: pendingId }, "cross-site")).status).toBe(403);
    expect((await dashboard.run({})).organizations).toEqual([]);
    const inbox = await listNotifications();
    expect(inbox.headers.get("cache-control")).toBe("private, no-store");
    expect(await inbox.json()).toEqual({ email: invitee.userEmail, userId: invitee.authUserId, invitations: [{ id: pendingId, organizationName: "Empresa B" }] });
    const dossierUrl = `/dossier?organizationId=${otherOrg}`;
    expect(await (await get("/account")).json()).toMatchObject({ organizations: [] });
    expect(await (await get(dossierUrl)).json()).toMatchObject({ dossier: null, requirements: [] });
    expect((await post(evidencePath(otherOrg, otherDossier), pdf())).status).toBe(404);

    expect(await (await post("/accept", { invitationId: pendingId })).json()).toEqual({ organizationId: otherOrg });
    expect(await (await listNotifications()).json()).toEqual({ email: invitee.userEmail, userId: invitee.authUserId, invitations: [] });
    expect((await post("/accept", { invitationId: pendingId })).status).toBe(409);

    const organizations = [{ id: otherOrg, name: "Empresa B" }];
    mocks.actor.mockReturnValue({ userEmail: invitee.userEmail });
    const account = await get("/account");
    expect(account.headers.get("cache-control")).toBe("private, no-store");
    expect(await account.json()).toEqual({ email: invitee.userEmail, userId: invitee.authUserId, roles: [], organizations });
    const expediente = await get(dossierUrl);
    expect(expediente.headers.get("cache-control")).toBe("private, no-store");
    expect(await expediente.json()).toMatchObject({ email: invitee.userEmail, userId: invitee.authUserId, isDossierGuest: true, organizations, dossier: { id: otherDossier, organizationId: otherOrg }, requirements: [{ id: "fixture", required: true }] });
    expect(await (await get("/dossier")).json()).toMatchObject({ dossier: { id: otherDossier } });
    expect(await (await get(`/dossier?organizationId=${org}`)).json()).toMatchObject({ dossier: null, requirements: [] });
    expect((await post(evidencePath(otherOrg, otherDossier), pdf())).status).toBe(200);
    expect(await (await get(dossierUrl)).json()).toMatchObject({ evidenceFiles: [{ fileName: "documento.pdf" }] });

    for (const wrongIdentity of [{ ...invitee, authUserId: "different-account" }, { ...invitee, userEmail: "different@example.test" }]) {
      identity(wrongIdentity);
      expect(await (await get("/account")).json()).toMatchObject({ organizations: [] });
      expect(await (await get(dossierUrl)).json()).toMatchObject({ dossier: null, evidenceFiles: [] });
      expect((await post(evidencePath(otherOrg, otherDossier), pdf())).status).toBe(404);
    }
    for (const unverifiedIdentity of [null, invitee]) {
      identity(unverifiedIdentity, false);
      expect((await get("/account")).status).toBe(401);
      expect((await get(dossierUrl)).status).toBe(401);
    }
  });

  it("shares the detected score and audit status without exposing private reports or another company's status", async () => {
    const invitee = { authUserId: "score-viewer", userEmail: "score@example.test" };
    const invitationId = crypto.randomUUID();
    const dossierUrl = `/dossier?organizationId=${org}`;
    await db.insert(schema.dossierInvitations).values({ id: invitationId, dossierId: dossier, email: invitee.userEmail, tokenHash: "score-test-hash", expiresAt: new Date(Date.now() + 60_000).toISOString(), invitedBy: auditor.userEmail });
    const report = { fileName: "evaluacion.pdf", pdfBase64: Buffer.from(fixture).toString("base64"), uploadedBy: auditor.userEmail };
    const reportId = crypto.randomUUID();
    await db.insert(schema.bitaReports).values([
      { ...report, id: reportId, organizationId: org, extractedScore: "128.5" },
      { ...report, id: crypto.randomUUID(), organizationId: otherOrg, extractedScore: "88" },
    ]);
    identity(invitee);
    expect(await (await get(dossierUrl)).json()).toMatchObject({ organization: null, bitaScore: null, bitaAuditStatus: null, bitaReport: null });
    expect((await post("/accept", { invitationId })).status).toBe(200);
    const guestDashboard = await (await get(dossierUrl)).json();
    expect(guestDashboard.bitaScore).toEqual({ extractedScore: "128.5" });
    expect(guestDashboard).toMatchObject({ bitaAuditStatus: "pendiente_revision", bitaReport: null });
    expect(await (await get(`/dossier?organizationId=${otherOrg}`)).json()).toMatchObject({ organization: null, bitaScore: null, bitaAuditStatus: null, bitaReport: null });
    expect((await get(`/bita/${org}`)).status).toBe(403);
    await expect(reviewBitaReport.run({ reportId, finalScore: 125 })).rejects.toMatchObject({ statusCode: 403 });

    identity(auditor);
    await reviewBitaReport.run({ reportId, finalScore: 125 });
    expect(await (await get(`/dossier?organizationId=${otherOrg}`)).json()).toMatchObject({ bitaAuditStatus: "pendiente_revision" });
    expect((await get(`/bita/${org}`)).status).toBe(200);

    identity({ authUserId: "owner-a", userEmail: "owner-a@example.test" });
    expect(await (await get(dossierUrl)).json()).toMatchObject({ bitaScore: { extractedScore: "128.5" }, bitaAuditStatus: "validado", bitaReport: { extractedScore: "128.5", finalScore: "125" } });

    identity(invitee);
    const validatedDashboard = await (await get(dossierUrl)).json();
    expect(validatedDashboard.bitaScore).toEqual({ extractedScore: "128.5" });
    expect(validatedDashboard).toMatchObject({ bitaAuditStatus: "validado", bitaReport: null });
    expect(JSON.stringify(validatedDashboard)).not.toContain("evaluacion.pdf");
    expect((await get(`/bita/${org}`)).status).toBe(403);
    await db.update(schema.bitaReports).set({ extractedScore: null }).where(eq(schema.bitaReports.organizationId, org));
    expect(await (await get(dossierUrl)).json()).toMatchObject({ bitaScore: { extractedScore: null }, bitaAuditStatus: "validado", bitaReport: null });
    await db.delete(schema.bitaReports).where(eq(schema.bitaReports.organizationId, org));
    expect(await (await get(dossierUrl)).json()).toMatchObject({ bitaScore: null, bitaAuditStatus: null, bitaReport: null });
  });

  it("refreshes the same in-portal invitation even if the resend email fails", async () => {
    const invitee = { authUserId: "resend-member", userEmail: "resend@example.test" };
    const invitation = { organizationId: otherOrg, dossierId: otherDossier, email: invitee.userEmail, operation: "invite" as const };
    identity(auditor);
    await manageInvitation.run(invitation, ui);
    const [old] = await db.update(schema.dossierInvitations).set({ expiresAt: new Date(0).toISOString() }).where(eq(schema.dossierInvitations.email, invitee.userEmail)).returning({ id: schema.dossierInvitations.id });
    identity(invitee);
    expect(await (await listNotifications()).json()).toMatchObject({ invitations: [] });
    identity(auditor);
    mocks.send.mockRejectedValueOnce(new Error("Fixture delivery failure"));
    expect(await manageInvitation.run(invitation, ui)).toMatchObject({ email: invitee.userEmail, emailWarning: expect.any(String) });
    identity(invitee);
    expect(await (await listNotifications()).json()).toMatchObject({ invitations: [{ id: old.id, organizationName: "Empresa B" }] });
    expect(await (await post("/accept", { invitationId: old.id })).json()).toEqual({ organizationId: otherOrg });
  });

  it("lets an invited member see the applicable annual fee and submit a proof only for the invited company", async () => {
    const invitee = { authUserId: "billing-member", userEmail: "member-billing@example.test" };
    const invitationId = crypto.randomUUID();
    const paymentPath = `/payments/${org}`;
    const dossierPath = `/dossier?organizationId=${org}`;
    const submit = (organizationId = org, site = "same-origin") => {
      const body = new FormData();
      body.set("paymentType", "certification");
      body.set("proof", pdf());
      body.set("amount", "1");
      return api.fetch(new Request(`http://portal.example.test/payments/${organizationId}`, { method: "POST", headers: { "sec-fetch-site": site }, body }));
    };
    const enableCertification = () => api.fetch(new Request(`http://portal.example.test${paymentPath}`, { method: "PUT", headers: { "sec-fetch-site": "same-origin", "Content-Type": "application/json" }, body: JSON.stringify({ paymentType: "certification", enabled: true }) }));
    await db.insert(schema.dossierInvitations).values({ id: invitationId, dossierId: dossier, email: invitee.userEmail, tokenHash: "billing-test-hash", expiresAt: new Date(Date.now() + 60_000).toISOString(), invitedBy: auditor.userEmail });
    await db.update(schema.organizations).set({ rif: "J-123456789" }).where(eq(schema.organizations.id, org));
    await db.insert(schema.certificationTariffs).values({ id: "current", updatedBy: administrator.userEmail, publishedCurrency: "USD", publishedRanges: [
      { id: "lower", minimumRevenue: 0, maximumRevenue: 99_999.99, applicationFee: 50, annualCertificationFee: 240 },
      { id: "higher", minimumRevenue: 100_000, maximumRevenue: null, applicationFee: 90, annualCertificationFee: 640 },
    ] });

    identity(invitee);
    expect((await get(paymentPath)).status).toBe(403);
    expect((await submit()).status).toBe(403);
    expect((await post("/accept", { invitationId })).status).toBe(200);
    expect(await (await get(dossierPath)).json()).toMatchObject({
      organization: { id: org, rif: null, annualRevenue: null, ownerEmail: "" },
      paymentQuote: { currency: "USD", applicationFee: 90, annualCertificationFee: 640 },
      dossier: { certificationPaymentStatus: "no_habilitado" },
    });
    expect(await (await get(`/dossier?organizationId=${otherOrg}`)).json()).toMatchObject({ organization: null, paymentQuote: null });
    expect((await get(paymentPath)).headers.get("cache-control")).toBe("private, no-store");
    expect((await get(`/payments/${otherOrg}`)).status).toBe(403);
    expect((await submit(otherOrg)).status).toBe(403);
    expect((await submit(org, "cross-site")).status).toBe(403);
    expect((await submit()).status).toBe(409);
    expect((await enableCertification()).status).toBe(403);

    identity(administrator);
    expect((await enableCertification()).status).toBe(409);
    await db.update(schema.dossiers).set({ applicationPaymentStatus: "validado" }).where(eq(schema.dossiers.id, dossier));
    expect((await enableCertification()).status).toBe(200);
    identity(invitee);
    expect(await (await get(dossierPath)).json()).toMatchObject({ dossier: { certificationPaymentStatus: "pendiente_pago" } });
    const submissions = await Promise.all([submit(), submit()]);
    expect(submissions.map(({ status }) => status).sort()).toEqual([200, 409]);
    const { proof } = await submissions.find(({ ok }) => ok)!.json();
    expect(proof).toMatchObject({ fileName: "documento.pdf", amount: "640", status: "pendiente_revision" });
    expect(mocks.sendPayment).toHaveBeenCalledTimes(1);
    expect(mocks.sendPayment).toHaveBeenCalledWith(expect.objectContaining({ amount: "640", currency: "USD", organizationName: "Empresa A" }));
    expect(await (await get(dossierPath)).json()).toMatchObject({ dossier: { certificationPaymentStatus: "pendiente_revision" } });
    expect(await (await get(paymentPath)).json()).toMatchObject({ proofs: [{ id: proof.id, submittedBy: invitee.userEmail }] });
    const downloadPath = `/proof/${proof.id}`;
    expect(await (await get(downloadPath)).text()).toBe(fixture);
    expect((await post(`${downloadPath}/review`, { status: "validado", note: "" })).status).toBe(403);

    for (const otherIdentity of [member, { ...invitee, authUserId: "different-billing-user" }]) {
      identity(otherIdentity);
      expect((await get(paymentPath)).status).toBe(403);
      expect((await get(downloadPath)).status).toBe(403);
      expect((await submit()).status).toBe(403);
    }
    identity(invitee, false);
    expect((await get(paymentPath)).status).toBe(401);
    identity(auditor);
    expect((await get(downloadPath)).status).toBe(200);
    expect((await post(`${downloadPath}/review`, { status: "validado", note: "" })).status).toBe(200);
    identity(invitee);
    expect(await (await get(dossierPath)).json()).toMatchObject({ dossier: { certificationPaymentStatus: "validado" } });
    expect((await submit()).status).toBe(409);
    identity(auditor);
    await manageInvitation.run({ organizationId: org, dossierId: dossier, email: invitee.userEmail, operation: "revoke" }, ui);
    identity(invitee);
    expect((await get(paymentPath)).status).toBe(403);
    expect((await get(downloadPath)).status).toBe(403);
  });

  it("lets a verified invitee upload missing profile PDFs without granting private downloads or replacing documents", async () => {
    const invitee = { authUserId: "profile-invitee", userEmail: "profile-invitee@example.test" };
    const invitationId = crypto.randomUUID();
    await db.insert(schema.dossierInvitations).values({ id: invitationId, dossierId: dossier, email: invitee.userEmail, tokenHash: "profile-upload-hash", expiresAt: new Date(Date.now() + 60_000).toISOString(), invitedBy: auditor.userEmail });
    const report = bitaPdf("128,5");
    const submit = (field: "report" | "rif", organizationId = org, file = field === "report" ? report : pdf(), site = "same-origin") => submitProfilePdf(organizationId, field, file, site);
    identity(invitee);
    expect((await submit("report")).status).toBe(403);
    expect((await submit("rif")).status).toBe(403);
    expect((await post("/accept", { invitationId })).status).toBe(200);
    identity(invitee, false);
    expect((await submit("report")).status).toBe(401);
    identity({ ...invitee, authUserId: "another-account" });
    expect((await submit("rif")).status).toBe(403);
    identity(auditor);
    expect((await submit("report")).status).toBe(403);
    identity(invitee);
    expect((await submit("report", otherOrg)).status).toBe(403);
    expect((await submit("rif", otherOrg)).status).toBe(403);
    expect((await submit("report", org, pdf(), "cross-site")).status).toBe(403);
    expect((await submit("report", org, pdf("not a PDF"))).status).toBe(400);
    expect((await post(`/bita/${org}`, { report: "not multipart" })).status).toBe(400);
    const oversized = new File([fixture, new Uint8Array(9 * 1024 * 1024)], "grande.pdf", { type: "application/pdf" });
    expect((await submit("report", org, oversized)).status).toBe(413);
    expect((await submit("rif")).status).toBe(409);
    await db.update(schema.organizations).set({ hasRif: true, rif: "J-123456789" }).where(eq(schema.organizations.id, org));
    expect((await submit("rif", org, pdf("not a PDF"))).status).toBe(400);
    expect(await (await get(`/dossier?organizationId=${org}`)).json()).toMatchObject({ bitaScore: null, rifDocument: null, hasRifDocument: false });

    const reports = await Promise.all([submit("report"), submit("report")]);
    expect(reports.map(({ status }) => status).sort()).toEqual([200, 409]);
    const rif = await submit("rif");
    expect(rif.status).toBe(200);
    expect(rif.headers.get("cache-control")).toBe("private, no-store");
    expect((await submit("rif")).status).toBe(409);
    expect(await (await get(`/dossier?organizationId=${org}`)).json()).toMatchObject({ bitaReport: null, bitaScore: { extractedScore: "128.5" }, rifDocument: null, hasRifDocument: true, organization: { rif: null, annualRevenue: null } });
    expect((await get(`/bita/${org}`)).status).toBe(403);
    expect((await get(`/rif/${org}`)).status).toBe(403);
    expect(await (await get(`/dossier?organizationId=${otherOrg}`)).json()).toMatchObject({ organization: null, bitaScore: null, hasRifDocument: false });
    identity(auditor);
    expect(await (await get(`/bita/${org}`)).text()).toBe(await report.text());
    expect(await (await get(`/rif/${org}`)).text()).toBe(fixture);
    await manageInvitation.run({ organizationId: org, dossierId: dossier, email: invitee.userEmail, operation: "revoke" }, ui);
    identity(invitee);
    expect((await submit("report")).status).toBe(403);
    expect((await submit("rif")).status).toBe(403);
  });

  it("does not require documents to create another company and reflects the score after a later upload", async () => {
    identity({ authUserId: "new-profile-owner", userEmail: "new-profile-owner@example.test" });
    const { organizationId, status } = await createOrganization.run({ name: "Empresa nueva", entityType: "empresa", hasRif: true, rif: "J-345678901", workerCount: 3, annualRevenue: 100 });
    expect(status).toBe("en_curso");
    expect(await db.select().from(schema.directoryProfiles).where(eq(schema.directoryProfiles.organizationId, organizationId))).toEqual([]);
    const path = `/dossier?organizationId=${organizationId}`;
    expect(await (await get(path)).json()).toMatchObject({ organization: { id: organizationId, hasRif: true }, dossier: { status: "en_curso" }, bitaReport: null, bitaScore: null, hasRifDocument: false });
    expect((await submitProfilePdf(organizationId, "report", bitaPdf("85"))).status).toBe(200);
    expect(await (await get(path)).json()).toMatchObject({ bitaScore: { extractedScore: "85" }, hasRifDocument: false });
    expect((await submitProfilePdf(organizationId, "rif", pdf())).status).toBe(200);
    expect(await (await get(path)).json()).toMatchObject({ bitaScore: { extractedScore: "85" }, hasRifDocument: true });
    identity(auditor);
    expect(await (await get(`/dossier?organizationId=${org}`)).json()).toMatchObject({ bitaScore: { extractedScore: "128.5" } });
  });

  it("registers a company with its institutional draft without publishing it", async () => {
    identity({ authUserId: "new-institutional-owner", userEmail: "new-institutional-owner@example.test" });
    const draft = {
      website: "https://example.test",
      mission: "Apoyar a la comunidad",
      vision: "Ampliar el acceso",
      socials: [{ network: "instagram", url: "https://www.instagram.com/empresa" }],
      logo: { contentType: "image/png", base64: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l60AAAAASUVORK5CYII=" },
    };
    expect(directoryProfileSchema.safeParse({ ...draft, socials: [{ network: "instagram", url: "https://example.test/empresa" }] }).success).toBe(false);
    const { organizationId, dossierId, status } = await createOrganization.run({ name: "Empresa con ficha", entityType: "empresa", hasRif: false, workerCount: 4, annualRevenue: 200, directoryProfile: directoryProfileSchema.parse(draft) });
    expect(status).toBe("en_curso");
    expect(await (await get(`/profile/${organizationId}`)).json()).toEqual({ profile: draft });
    expect(await db.select().from(schema.directoryProfiles).where(eq(schema.directoryProfiles.organizationId, organizationId))).toEqual([{ organizationId, draft, published: null }]);
    expect((await (await get(`/dossier?organizationId=${organizationId}`)).json()).dossier.id).toBe(dossierId);
    expect(await getPublishedCertifiedCompanies.run({})).toEqual([]);
  });

  it("registers a public account without creating a session, role, or dossier membership", async () => {
    const email = "new-account@example.test";
    const password = "Aa0!bcdE";
    identity(null);
    mocks.signup.mockClear();
    expect((await post("/register", { email, password }, "cross-site")).status).toBe(403);
    expect((await post("/register", { email: "correoinvalido", password })).status).toBe(400);
    for (const invalid of ["Aa0!bcd", "aa0!bcde", "AA0!BCDE", "Aaa!bcdE", "Aa00bcdE"]) {
      expect((await post("/register", { email, password: invalid })).status).toBe(400);
    }
    expect(mocks.signup).not.toHaveBeenCalled();
    const response = await post("/register", { email: " NEW-ACCOUNT@example.test ", password, role: "admin" });
    expect(response.status).toBe(200);
    expect(response.headers.has("set-cookie")).toBe(false);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ ok: true });
    expect(mocks.signup).toHaveBeenCalledWith(email, password);
    identity({ authUserId: "new-account", userEmail: email });
    expect(await dashboard.run({})).toMatchObject({ organizations: [], canManageRequirements: false });

    mocks.signup.mockResolvedValueOnce({ ok: false, status: 422, errorCode: "user_already_exists" });
    const existing = await post("/register", { email, password });
    expect(existing.status).toBe(200);
    expect(await existing.json()).toEqual({ ok: true });

    mocks.signup.mockResolvedValueOnce({ ok: false, status: 429 });
    expect((await post("/register", { email, password })).status).toBe(429);
  });

  it("publishes only approved institutional data after payment and audit, and withdraws it on revocation", async () => {
    const id = crypto.randomUUID();
    const dossierId = crypto.randomUUID();
    const reportId = crypto.randomUUID();
    const owner = { userEmail: "directory-owner@example.test", authUserId: "directory-owner" };
    const guest = { userEmail: "directory-guest@example.test", authUserId: "directory-guest" };
    const invitationId = crypto.randomUUID();
    const profilePath = `/profile/${id}`;
    const logoPath = `/directory-logo?id=${id}`;
    const logo = { contentType: "image/png", base64: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l60AAAAASUVORK5CYII=" };
    const profile = { website: "https://example.test", mission: "Crear oportunidades", vision: "Crecer con impacto", socials: [{ network: "instagram", url: "https://www.instagram.com/empresa" }], logo };
    const put = (path: string, data: unknown, site = "same-origin") => api.fetch(new Request(`http://portal.example.test${path}`, { method: "PUT", body: JSON.stringify(data), headers: { "content-type": "application/json", "sec-fetch-site": site } }));
    const certify = (approved = true) => put(`/certify/${id}`, { approved });
    await db.insert(schema.organizations).values({ id, name: "Empresa Pública", ownerEmail: owner.userEmail, entityType: "empresa", sector: "Educación", rif: "J-123456789", annualRevenue: "45000" });
    await db.insert(schema.dossiers).values({ id: dossierId, organizationId: id, applicationPaymentStatus: "validado" });
    await db.insert(schema.dossierRequirements).values({ dossierId, requirementId: "fixture", required: true, updatedBy: auditor.userEmail });
    await db.insert(schema.bitaReports).values({ id: reportId, organizationId: id, fileName: "resultado-privado.pdf", pdfBase64: "cGRm", extractedScore: "95", uploadedBy: owner.userEmail });
    await db.insert(schema.dossierInvitations).values({ id: invitationId, dossierId, email: guest.userEmail, tokenHash: "directory-profile-test-hash", expiresAt: new Date(Date.now() + 60_000).toISOString(), invitedBy: auditor.userEmail });

    identity(member);
    expect((await get(profilePath)).status).toBe(403);
    expect((await put(profilePath, profile)).status).toBe(403);
    expect((await certify()).status).toBe(403);
    identity(owner);
    expect((await put(profilePath, profile, "cross-site")).status).toBe(403);
    expect((await put(profilePath, { ...profile, website: "javascript:alert(0)" })).status).toBe(400);
    expect((await put(profilePath, { ...profile, socials: [{ network: "instagram", url: "https://example.test/not-instagram" }] })).status).toBe(400);
    expect((await put(profilePath, { ...profile, logo: { ...logo, contentType: "image/jpeg" } })).status).toBe(400);
    expect(await (await put(profilePath, profile)).json()).toEqual({ profile });
    expect(await (await get(profilePath)).json()).toEqual({ profile });

    identity(guest);
    expect((await get(profilePath)).status).toBe(403);
    expect((await post("/accept", { invitationId })).status).toBe(200);
    const guestResponse = await get(profilePath);
    expect(guestResponse.headers.get("cache-control")).toBe("private, no-store");
    expect(await guestResponse.json()).toEqual({ profile });
    expect((await put(profilePath, profile)).status).toBe(403);
    expect((await get(`/profile/${otherOrg}`)).status).toBe(403);
    identity({ ...guest, authUserId: "another-account" });
    expect((await get(profilePath)).status).toBe(403);
    identity(null);
    expect((await get(profilePath)).status).toBe(401);
    expect(await getPublishedCertifiedCompanies.run({})).toEqual([]);
    expect((await get(logoPath)).status).toBe(404);

    identity(auditor);
    expect((await get(profilePath)).status).toBe(200);
    expect((await put(profilePath, profile)).status).toBe(403);
    expect(await (await certify()).json()).toMatchObject({ status: 409, message: expect.stringContaining("arancel") });
    await db.update(schema.dossiers).set({ certificationPaymentStatus: "validado" }).where(eq(schema.dossiers.id, dossierId));
    expect(await (await certify()).json()).toMatchObject({ status: 409, message: expect.stringContaining("puntaje final") });
    await reviewBitaReport.run({ reportId, finalScore: 64 });
    expect(await (await certify()).json()).toMatchObject({ status: 409, message: expect.stringContaining("requisitos pendientes") });
    await db.insert(schema.dossierEvidenceReviews).values({ dossierId, requirementId: "fixture", status: "aprobado" });
    const approved = await (await certify()).json();
    expect(approved).toMatchObject({ certificationStatus: "aprobada" });
    identity(null);
    const { logo: _logo, ...publicFields } = profile;
    expect(await getPublishedCertifiedCompanies.run({})).toEqual([{ id, profile: { ...publicFields, name: "Empresa Pública", sector: "Educación", entityType: "empresa", score: "64" }, hasLogo: true }]);
    const publishedLogo = await get(logoPath);
    expect(publishedLogo.headers.get("content-type")).toBe("image/png");
    expect(Buffer.from(await publishedLogo.arrayBuffer()).toString("base64")).toBe(logo.base64);

    const updatedProfile = { ...profile, mission: "Cambios en revisión", logo: null };
    identity(owner);
    expect((await put(profilePath, updatedProfile)).status).toBe(200);
    expect(await getPublishedCertifiedCompanies.run({})).toMatchObject([{ profile: { mission: profile.mission }, hasLogo: true }]);
    identity(guest);
    expect(await (await get(profilePath)).json()).toEqual({ profile: updatedProfile });
    identity(auditor);
    await manageInvitation.run({ organizationId: id, dossierId, email: guest.userEmail, operation: "revoke" }, ui);
    identity(guest);
    expect((await get(profilePath)).status).toBe(403);
    identity(auditor);
    expect(await (await certify()).json()).toEqual(approved);
    expect(await getPublishedCertifiedCompanies.run({})).toMatchObject([{ profile: { mission: "Cambios en revisión" }, hasLogo: false }]);
    expect((await certify(false)).status).toBe(403);
    identity(administrator);
    expect(await (await certify(false)).json()).toMatchObject({ certificationStatus: "revocada" });
    identity(null);
    expect(await getPublishedCertifiedCompanies.run({})).toEqual([]);
    expect((await get(logoPath)).status).toBe(404);
  });

  it("saves the open-ended tariff with a starting price without changing published costs", async () => {
    identity(administrator);
    const fixed = { id: crypto.randomUUID(), minimumRevenue: 0, maximumRevenue: 10_000_000, applicationFee: 2500, annualCertificationFee: 3500 };
    const last = { id: crypto.randomUUID(), minimumRevenue: 10_000_000.01, maximumRevenue: null, applicationFee: 3200, annualCertificationFee: 5000, annualCertificationFeeIsMinimum: true };
    await saveCertificationTariffs.run({ currency: "USD", ranges: [fixed] }, ui);
    await publishCertificationTariffs.run({}, ui);
    const published = await getPublishedCertificationTariffs.run({});
    expect(published).toMatchObject({ currency: "USD", ranges: [fixed] });

    const draft = await saveCertificationTariffs.run({ currency: "USD", ranges: [fixed, last] }, ui);
    expect(draft.tariffs.draftRanges).toEqual([fixed, last]);
    await expect(publishCertificationTariffs.run({}, ui)).rejects.toThrow("Define la tarifa anual definitiva");
    await expect(client.query("update cbdb_certification_tariffs set published_ranges = draft_ranges where id = 'current'"))
      .rejects.toMatchObject({ code: "23514", constraint: "cbdb_certification_tariffs_published_fixed_check" });
    expect(await getPublishedCertificationTariffs.run({})).toEqual(published);
  });

  it("accepts only complete actas up to 25 MB and lets auditors download every byte", async () => {
    const organizationId = crypto.randomUUID();
    const dossierId = crypto.randomUUID();
    const owner = { authUserId: "acta-owner", userEmail: "acta-owner@example.test" };
    await db.insert(schema.organizations).values({ id: organizationId, name: "Empresa de prueba del acta", ownerEmail: owner.userEmail, annualRevenue: "100000" });
    await db.insert(schema.dossiers).values({ id: dossierId, organizationId });
    await db.insert(schema.dossierRequirements).values([actaRequirementId, "fixture"].map((requirementId) => ({ dossierId, requirementId, required: true, updatedBy: auditor.userEmail })));
    const path = evidencePath(organizationId, dossierId, actaRequirementId);
    const size = actaEvidenceLimitMb * evidenceBytesPerMb;
    const bytes = Buffer.alloc(size, 0x2a);
    bytes.write(fixture);
    bytes.write("fin del acta", size - 12);
    const uploadId = crypto.randomUUID();
    function sendPart(part: number, { target = path, total = size, id = uploadId, round = 0 } = {}) {
      const offset = part * evidencePartBytes;
      return post(`${target}&uploadId=${id}&part=${part}&totalBytes=${total}&round=${round}`, new File([bytes.subarray(offset, Math.min(total, offset + evidencePartBytes))], "acta.pdf", { type: "application/pdf" }));
    }
    identity(owner);
    const statePath = `/dossier?organizationId=${organizationId}`;
    const before = await (await get(statePath)).json();
    expect(before.requirements).toContainEqual(expect.objectContaining({ id: actaRequirementId, maxFileSizeMb: 25 }));
    expect((await sendPart(0, { total: size + 1 })).status).toBe(413);
    expect((await sendPart(0, { target: evidencePath(organizationId, dossierId) })).status).toBe(413);
    expect((await sendPart(1)).status).toBe(409);
    expect((await sendPart(0)).status).toBe(200);
    expect((await sendPart(2)).status).toBe(409);
    expect((await (await get(statePath)).json()).evidenceFiles).toEqual([]);
    identity(auditor);
    const noticesPath = `/evidence-notifications?organizationId=${organizationId}`;
    expect((await (await get(noticesPath)).json()).files).toEqual([]);
    expect((await sendPart(1)).status).toBe(404);
    identity(owner);
    for (let part = 1; part * evidencePartBytes < size; part++) {
      expect((await sendPart(part)).status, `part ${part}`).toBe(200);
    }
    expect(await db.select().from(schema.dossierEvidenceUploads).where(eq(schema.dossierEvidenceUploads.dossierId, dossierId))).toEqual([]);
    const { evidenceFiles } = await (await get(statePath)).json();
    expect(evidenceFiles).toMatchObject([{ requirementId: actaRequirementId, fileName: "acta.pdf", round: 0 }]);
    const filePath = `${path}&id=${evidenceFiles[0].id}`;
    identity(member);
    expect((await get(`${filePath}&part=0`)).status).toBe(404);
    identity(auditor);
    expect((await (await get(noticesPath)).json()).files).toMatchObject([{ id: evidenceFiles[0].id, fileName: "acta.pdf" }]);
    expect((await get(filePath)).status).toBe(409);
    const digest = createHash("sha256");
    for (let part = 0; part * evidencePartBytes < size; part++) {
      const response = await get(`${filePath}&part=${part}`);
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      expect(response.headers.get("x-evidence-parts")).toBe(String(Math.ceil(size / evidencePartBytes)));
      const content = Buffer.from(await response.arrayBuffer());
      expect(content.length).toBeLessThanOrEqual(evidenceRequestBytes);
      digest.update(content);
    }
    expect(digest.digest("hex")).toBe(createHash("sha256").update(bytes).digest("hex"));

    const review = { organizationId, dossierId, requirementId: actaRequirementId, round: 0, fileCount: 1 };
    expect((await post("/evidence-review", { ...review, status: "en_revision" })).status).toBe(200);
    identity(owner);
    expect((await sendPart(0, { total: 10_240_000 })).status).toBe(409);
    identity(auditor);
    expect((await post("/evidence-review", { ...review, status: "correcciones" })).status).toBe(200);
    identity(owner);
    const correction = { total: 10_240_000, id: crypto.randomUUID(), round: 1 };
    for (let part = 0; part * evidencePartBytes < correction.total; part++) {
      expect((await sendPart(part, correction)).status).toBe(200);
    }
    const corrected = await (await get(statePath)).json();
    expect(corrected.evidenceFiles.map(({ round }: { round: number }) => round)).toEqual([0, 1]);
    expect(corrected.requirements).toContainEqual(expect.objectContaining({ id: actaRequirementId, evidenceReview: { status: "cargado", round: 1, note: null } }));
  }, 45_000);

  it("accepts a PDF for each active catalog requirement assigned to a company", async () => {
    const organizationId = crypto.randomUUID();
    const dossierId = crypto.randomUUID();
    const owner = { authUserId: "catalog-owner", userEmail: "catalog-owner@example.test" };
    const catalog = (await db.select({ id: schema.requirements.id, code: schema.requirements.code }).from(schema.requirements)
      .where(eq(schema.requirements.active, true))).filter(({ code }) => /^(GOB|TRA|CLI|COM|AMB)-\d+$/.test(code));
    expect(catalog.length).toBeGreaterThan(0);
    await db.insert(schema.organizations).values({ id: organizationId, name: "Empresa de prueba del catálogo", ownerEmail: owner.userEmail, annualRevenue: "100000" });
    await db.insert(schema.dossiers).values({ id: dossierId, organizationId });
    await db.insert(schema.dossierRequirements).values(catalog.map(({ id }) => ({ dossierId, requirementId: id, required: true, updatedBy: auditor.userEmail })));
    identity(owner);
    for (const { id, code } of catalog) {
      const response = await post(evidencePath(organizationId, dossierId, id), bitaPdf("64"));
      expect(response.status, code).toBe(200);
    }
    const { evidenceFiles } = await (await get(`/dossier?organizationId=${organizationId}`)).json();
    expect(evidenceFiles.map(({ requirementId }: { requirementId: string }) => requirementId).sort()).toEqual(catalog.map(({ id }) => id).sort());
    identity(auditor);
    const { companies } = await (await get(`/evidence-notifications?organizationId=${organizationId}`)).json();
    expect(companies).toContainEqual({ id: organizationId, name: "Empresa de prueba del catálogo", pending: catalog.length });
  }, 20_000);
});
