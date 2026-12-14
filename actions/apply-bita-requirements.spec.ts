import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { expect, it, vi } from "vitest";

import * as schema from "../drizzle/schema";
import action from "./apply-bita-requirements";
import deactivateLegacy from "./deactivate-legacy-dossier-requirements";
import notify from "./notify-dossier-requirements";
import setDossierRequirement from "./set-dossier-requirement";

const stubs = vi.hoisted(() => ({ getDb: vi.fn(), getPortalRoles: vi.fn(), requireAccessibleOrganization: vi.fn(), getPaymentMailConfiguration: vi.fn(), sendAuditRequirementsEmail: vi.fn(), readAppSecret: vi.fn() }));
vi.mock("../server/db.js", async () => ({ schema: await import("../drizzle/schema"), getDb: stubs.getDb }));
vi.mock("../server/portal-roles.js", () => ({ getPortalRoles: stubs.getPortalRoles }));
vi.mock("../server/portal-organizations.js", () => ({ requireAccessibleOrganization: stubs.requireAccessibleOrganization }));
vi.mock("../server/payment-mail.js", async (importOriginal) => ({ ...await importOriginal<typeof import("../server/payment-mail")>(), getPaymentMailConfiguration: stubs.getPaymentMailConfiguration, sendAuditRequirementsEmail: stubs.sendAuditRequirementsEmail }));
vi.mock("@agent-native/core", async (importOriginal) => ({ ...await importOriginal<typeof import("@agent-native/core")>(), readAppSecret: stubs.readAppSecret }));
vi.mock("@agent-native/core/server/request-context", () => ({ getRequestContext: () => ({ userEmail: "auditor@example.test" }) }));

it("writes an additive, atomic, idempotent batch only for an authorized auditor and the right registration type", async () => {
  const client = new PGlite();
  const dossierId = "9c3dd844-2255-4f75-9c32-f75fd15308ff";
  const organizationId = "0eb7ad1d-faf3-4d23-bb33-2f6d564e5f90";
  const otherDossierId = "25fc1c52-a2a9-4add-a6ea-f26cb78b0975";
  const otherOrganizationId = "b152c727-1671-4280-aca1-8e3892697782";
  const ui = { caller: "frontend" as const };
  const primaryDelivery = { requestId: crypto.randomUUID(), delivery: { mode: "primary" as const } };
  try {
    await client.exec(`
      CREATE TABLE cbdb_certification_dossiers (id text PRIMARY KEY, organization_id text);
      CREATE TABLE cbdb_certification_requirements (id text PRIMARY KEY, code text UNIQUE, active boolean, area text DEFAULT 'Gobernanza', title text DEFAULT 'Título', requested_evidence text DEFAULT 'Documento');
      CREATE TABLE cbdb_certification_dossier_requirements (
        dossier_id text, requirement_id text, required boolean, updated_by text, updated_at text, PRIMARY KEY(dossier_id, requirement_id)
      );
      INSERT INTO cbdb_certification_requirements (id, code, active) VALUES
        ('manual', 'GOB-03', true), ('ethics', 'GOB-02', true), ('registration', 'GOB-13', true), ('act', 'GOB-01', true), ('inactive', 'TRA-04', false),
        ('water', 'AMB-06', true), ('client', 'CLI-06', true), ('finance', 'GOB-08', true), ('training', 'TRA-05', true), ('donations', 'COM-08', true);
      UPDATE cbdb_certification_requirements SET area = 'Medio Ambiente', requested_evidence = '<img src=x> & agua' WHERE id = 'water';
    `);
    const db = drizzle(client, { schema });
    stubs.getDb.mockReturnValue(db);
    stubs.requireAccessibleOrganization.mockResolvedValue({ entityType: "emprendimiento", name: "Organización & Equipo", ownerEmail: "owner@example.test" });
    stubs.getPaymentMailConfiguration.mockResolvedValue({ senderEmail: "portal@example.test" });
    await client.query("INSERT INTO cbdb_certification_dossiers VALUES ($1, $2), ($3, $4)", [dossierId, organizationId, otherDossierId, otherOrganizationId]);
    await client.query("INSERT INTO cbdb_certification_dossier_requirements VALUES ($1, 'manual', true, 'prior-auditor', 'old'), ($1, 'ethics', false, 'prior-auditor', 'old')", [dossierId]);

    stubs.getPortalRoles.mockResolvedValue([]);
    await expect(deactivateLegacy.run({ organizationId, dossierId, confirmed: true })).rejects.toThrow("No tienes permisos");
    await expect(notify.run({ organizationId, dossierId, expectedCodes: ["GOB-03"], ...primaryDelivery }, ui)).rejects.toThrow("No tienes permisos");
    expect(deactivateLegacy.schema.safeParse({ organizationId, dossierId, confirmed: false }).success).toBe(false);
    await expect(action.run({ organizationId, dossierId, codes: ["GOB-02"], entityType: "emprendimiento" })).rejects.toThrow("No tienes permisos");
    expect(stubs.requireAccessibleOrganization).not.toHaveBeenCalled();
    stubs.getPortalRoles.mockResolvedValue(["auditor"]);
    const mismatched = { organizationId: otherOrganizationId, dossierId };
    await expect(setDossierRequirement.run({ ...mismatched, requirementId: "ethics", required: true })).rejects.toThrow("expediente de la empresa seleccionada");
    await expect(action.run({ ...mismatched, codes: ["GOB-02"] })).rejects.toThrow("expediente de la empresa seleccionada");
    await expect(deactivateLegacy.run({ ...mismatched, confirmed: true })).rejects.toThrow("expediente de la empresa seleccionada");
    await expect(notify.run({ ...mismatched, expectedCodes: ["GOB-03"], ...primaryDelivery }, ui)).rejects.toThrow("expediente de la empresa seleccionada");
    expect(stubs.requireAccessibleOrganization).not.toHaveBeenCalled();
    await expect(action.run({ organizationId, dossierId, codes: ["GOB-01"], entityType: "empresa" })).rejects.toThrow("tipo de organización");
    await expect(action.run({ organizationId, dossierId, codes: ["GOB-02", "TRA-04"], entityType: "emprendimiento" })).rejects.toThrow("no está activo");
    await expect(action.run({ organizationId, dossierId, codes: ["GOB-02"], entityType: "emprendimiento" })).rejects.toThrow("documento de registro obligatorio");
    const before = await db.select().from(schema.dossierRequirements);
    expect(before).toHaveLength(2);
    expect(before.find(({ requirementId }) => requirementId === "ethics")?.required).toBe(false);

    const codes = ["GOB-13", "GOB-02", "AMB-06", "CLI-06", "GOB-08", "TRA-05", "COM-08"];
    const selected = { organizationId, dossierId, codes: [...codes, "GOB-02"], entityType: "emprendimiento" as const };
    expect(action.schema.safeParse(selected).success).toBe(true);
    await expect(action.run(selected)).resolves.toEqual({ codes, addedCount: 7 });
    await expect(action.run(selected)).resolves.toEqual({ codes, addedCount: 0 });
    const after = await db.select().from(schema.dossierRequirements);
    expect(after).toHaveLength(8);
    expect(after).toEqual(expect.arrayContaining([
      expect.objectContaining({ requirementId: "manual", required: true, updatedBy: "prior-auditor", updatedAt: "old" }),
      expect.objectContaining({ requirementId: "ethics", required: true, updatedBy: "auditor@example.test" }),
      expect.objectContaining({ requirementId: "registration", required: true, updatedBy: "auditor@example.test" }),
    ]));

    await client.query("INSERT INTO cbdb_certification_dossier_requirements VALUES ($1, 'act', true, 'system-migration', 'old'), ($1, 'inactive', true, 'system-migration', 'old'), ($2, 'act', true, 'system-migration', 'old')", [dossierId, otherDossierId]);
    const expectedCodes = [...codes, "GOB-03"];
    const notification = { organizationId, dossierId, expectedCodes, ...primaryDelivery };
    await expect(notify.run(notification)).rejects.toMatchObject({ statusCode: 403 });
    await expect(notify.run(notification, ui)).rejects.toThrow("solicitudes heredadas");
    expect(stubs.sendAuditRequirementsEmail).not.toHaveBeenCalled();
    await expect(deactivateLegacy.run({ organizationId, dossierId, confirmed: true })).resolves.toEqual({ deactivatedCount: 1 });
    await expect(deactivateLegacy.run({ organizationId, dossierId, confirmed: true })).resolves.toEqual({ deactivatedCount: 0 });
    const cleaned = await db.select().from(schema.dossierRequirements);
    expect(cleaned).toEqual(expect.arrayContaining([
      expect.objectContaining({ dossierId, requirementId: "act", required: false, updatedBy: "auditor@example.test" }),
      expect.objectContaining({ dossierId, requirementId: "manual", required: true, updatedBy: "prior-auditor" }),
      expect.objectContaining({ dossierId, requirementId: "inactive", required: true, updatedBy: "system-migration" }),
      expect.objectContaining({ dossierId: otherDossierId, requirementId: "act", required: true, updatedBy: "system-migration" }),
    ]));

    await expect(notify.run({ ...notification, expectedCodes: codes }, ui)).rejects.toThrow("expediente cambió");
    expect(stubs.sendAuditRequirementsEmail).not.toHaveBeenCalled();
    const rejectedDelivery = { ...notification, delivery: { mode: "alternate", email: "value@example.test,other@example.test" } };
    expect(notify.schema.safeParse(rejectedDelivery).success).toBe(false);
    expect(notify.schema.safeParse({ ...notification, delivery: { mode: "both" } }).success).toBe(false);
    await expect(notify.run(notification, ui)).resolves.toEqual({ recipients: ["owner@example.test"], notifiedCount: 8 });
    expect(stubs.sendAuditRequirementsEmail).toHaveBeenCalledWith({
      from: "portal@example.test", to: ["owner@example.test"], requestId: notification.requestId, organizationName: "Organización & Equipo",
      requirements: [...expectedCodes.filter((code) => code !== "AMB-06").sort().map((code) => ({ code, area: "Gobernanza", title: "Título", requestedEvidence: "Documento" })), { code: "AMB-06", area: "Medio Ambiente", title: "Título", requestedEvidence: "<img src=x> & agua" }],
    });
    await expect(notify.run({ ...notification, delivery: { mode: "both", email: "OWNER@example.test" } }, ui)).resolves.toEqual({ recipients: ["owner@example.test"], notifiedCount: 8 });
    await expect(notify.run({ ...notification, delivery: { mode: "both", email: "alternate@example.test" } }, ui)).resolves.toEqual({ recipients: ["owner@example.test", "alternate@example.test"], notifiedCount: 8 });
    stubs.requireAccessibleOrganization.mockResolvedValueOnce({ name: "Organización simulada", ownerEmail: "" });
    await expect(notify.run({ ...notification, delivery: { mode: "alternate", email: "alternate@example.test" } }, ui)).resolves.toEqual({ recipients: ["alternate@example.test"], notifiedCount: 8 });
    const actualMail = await vi.importActual<typeof import("../server/payment-mail")>("../server/payment-mail");
    const resend = vi.fn();
    vi.stubGlobal("fetch", resend);
    stubs.readAppSecret.mockResolvedValueOnce(null);
    stubs.sendAuditRequirementsEmail.mockImplementationOnce(actualMail.sendAuditRequirementsEmail);
    await expect(notify.run(notification, ui)).rejects.toMatchObject({
      statusCode: 409,
      message: expect.stringContaining("No hay una clave API de Resend disponible"),
    });
    expect(stubs.readAppSecret).toHaveBeenCalledWith({ key: "CBDB_RESEND_API_KEY", scope: "workspace", scopeId: "cbdb-certification-portal" });
    expect(resend).not.toHaveBeenCalled();

    stubs.readAppSecret.mockResolvedValue({ value: "re_simulated_key" });
    const providerFailures = [
      [400, "validation_error", "API key is invalid.", "no autorizó el envío con la clave API guardada"],
      [401, "validation_error", "", "no autorizó el envío con la clave API guardada"],
      [403, "restricted_api_key", "", "no autorizó el envío con la clave API guardada"],
      [403, "validation_error", "The private.example.test domain is not verified.", "dominio del remitente no está verificado"],
      [403, "validation_error", "You can only send testing emails to your own email address.", "solo permite enviar correos de prueba"],
      [403, "validation_error", "Unexpected restrictions", "no permite enviar desde el remitente"],
      [429, "daily_quota_exceeded", "", "alcanzó un límite de envío"],
      [409, "concurrent_idempotent_requests", "", "Revisa el historial de envíos"],
      [503, "service_unavailable", "", "Revisa el historial de envíos"],
      [422, "missing_required_field", "", "rechazó la solicitud de envío (HTTP 422)"],
    ] as const;
    for (const [status, name, message, expected] of providerFailures) {
      stubs.sendAuditRequirementsEmail.mockImplementationOnce(actualMail.sendAuditRequirementsEmail);
      resend.mockResolvedValueOnce(Response.json({ name, message: `${message} detalle-privado` }, { status }));
      const failure = notify.run(notification, ui);
      await expect(failure).rejects.toMatchObject({ statusCode: 502, message: expect.stringContaining(expected) });
      await expect(failure).rejects.toMatchObject({ message: expect.not.stringContaining("detalle-privado") });
    }

    stubs.sendAuditRequirementsEmail.mockImplementationOnce(actualMail.sendAuditRequirementsEmail);
    resend.mockRejectedValueOnce(new TypeError("Simulated network failure"));
    await expect(notify.run(notification, ui)).rejects.toThrow("No se recibió respuesta de Resend");

    const requests: RequestInit[] = [];
    for (const input of [notification, notification, { ...notification, requestId: crypto.randomUUID() }]) {
      stubs.sendAuditRequirementsEmail.mockImplementationOnce(actualMail.sendAuditRequirementsEmail);
      resend.mockResolvedValueOnce(Response.json({ id: "simulated-message" }, { status: 200 }));
      await expect(notify.run(input, ui)).resolves.toEqual({ recipients: ["owner@example.test"], notifiedCount: 8 });
      expect(resend).toHaveBeenLastCalledWith("https://api.resend.com/emails", expect.objectContaining({ method: "POST" }));
      requests.push(resend.mock.lastCall?.[1]);
    }
    const keys = requests.map(({ headers }) => new Headers(headers).get("Idempotency-Key"));
    expect(keys[0]).toMatch(/^audit-requirements\//);
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[0]);
    const delivered = JSON.parse(String(requests[2].body));
    expect(delivered.to).toEqual(["owner@example.test"]);
    expect(delivered.text).toContain("Medio Ambiente\n• AMB-06");
    expect(delivered.text).toContain("Gobernanza\n• CLI-06");
    expect(delivered.html).toContain("Organización &amp; Equipo");
    expect(delivered.html).toContain("&lt;img src=x&gt; &amp; agua");
    expect(delivered.html).not.toContain("<img");
    for (const content of [delivered.html, delivered.text]) {
      expect(content).not.toMatch(/href=|Abrir expediente|\/portal\?|https?:\/\//i);
      expect(content).not.toContain(organizationId);
      expect(content).not.toContain(dossierId);
      expect(content).toContain("con tu propia cuenta");
      expect(content).toContain("no concede acceso");
    }

    await client.exec("UPDATE cbdb_certification_requirements SET active = false WHERE code = 'GOB-13'");
    await expect(action.run({ organizationId, dossierId, codes: ["AMB-06"] })).resolves.toEqual({ codes: ["AMB-06"], addedCount: 0 });
    stubs.requireAccessibleOrganization.mockResolvedValue({ entityType: null });
    await expect(action.run({ organizationId, dossierId, codes: ["GOB-01"] })).rejects.toThrow("tipo de organización");
    await expect(action.run({ organizationId, dossierId, codes: ["AMB-06"] })).resolves.toEqual({ codes: ["AMB-06"], addedCount: 0 });

    await setDossierRequirement.run({ organizationId: otherOrganizationId, dossierId: otherDossierId, requirementId: "ethics", required: false });
    await setDossierRequirement.run({ organizationId, dossierId, requirementId: "manual", required: false });
    const finalAssignments = await db.select().from(schema.dossierRequirements);
    expect(finalAssignments).toEqual(expect.arrayContaining([
      expect.objectContaining({ dossierId, requirementId: "ethics", required: true }),
      expect.objectContaining({ dossierId: otherDossierId, requirementId: "ethics", required: false }),
      expect.objectContaining({ dossierId, requirementId: "manual", required: false }),
    ]));
    expect(finalAssignments.filter((row) => row.dossierId === otherDossierId).map(({ requirementId, required }) => [requirementId, required]).sort()).toEqual([["act", true], ["ethics", false]]);
  } finally {
    vi.unstubAllGlobals();
    await client.close();
  }
}, 12000);
