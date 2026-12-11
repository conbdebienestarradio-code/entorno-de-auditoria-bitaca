import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { expect, it, vi } from "vitest";

import * as schema from "../drizzle/schema";
import action from "./apply-bita-requirements";
import deactivateLegacy from "./deactivate-legacy-dossier-requirements";
import notify from "./notify-dossier-requirements";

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
  try {
    await client.exec(`
      CREATE TABLE cbdb_certification_dossiers (id text PRIMARY KEY, organization_id text);
      CREATE TABLE cbdb_certification_requirements (id text PRIMARY KEY, code text UNIQUE, active boolean, title text DEFAULT 'Título', requested_evidence text DEFAULT 'Documento');
      CREATE TABLE cbdb_certification_dossier_requirements (
        dossier_id text, requirement_id text, required boolean, updated_by text, updated_at text, PRIMARY KEY(dossier_id, requirement_id)
      );
      INSERT INTO cbdb_certification_requirements (id, code, active) VALUES
        ('manual', 'GOB-03', true), ('ethics', 'GOB-02', true), ('registration', 'GOB-13', true), ('act', 'GOB-01', true), ('inactive', 'TRA-04', false),
        ('water', 'AMB-06', true), ('client', 'CLI-06', true), ('finance', 'GOB-08', true), ('training', 'TRA-05', true), ('donations', 'COM-08', true);
    `);
    const db = drizzle(client, { schema });
    stubs.getDb.mockReturnValue(db);
    stubs.requireAccessibleOrganization.mockResolvedValue({ entityType: "emprendimiento", name: "Organización simulada", ownerEmail: "owner@example.test" });
    stubs.getPaymentMailConfiguration.mockResolvedValue({ senderEmail: "portal@example.test" });
    await client.query("INSERT INTO cbdb_certification_dossiers VALUES ($1, 'demo-org')", [dossierId]);
    await client.query("INSERT INTO cbdb_certification_dossier_requirements VALUES ($1, 'manual', true, 'prior-auditor', 'old'), ($1, 'ethics', false, 'prior-auditor', 'old')", [dossierId]);

    stubs.getPortalRoles.mockResolvedValue([]);
    await expect(deactivateLegacy.run({ dossierId, confirmed: true })).rejects.toThrow("No tienes permisos");
    await expect(notify.run({ dossierId, expectedCodes: ["GOB-03"] })).rejects.toThrow("No tienes permisos");
    expect(deactivateLegacy.schema.safeParse({ dossierId, confirmed: false }).success).toBe(false);
    await expect(action.run({ dossierId, codes: ["GOB-02"], entityType: "emprendimiento" })).rejects.toThrow("No tienes permisos");
    expect(stubs.requireAccessibleOrganization).not.toHaveBeenCalled();
    stubs.getPortalRoles.mockResolvedValue(["auditor"]);
    await expect(action.run({ dossierId, codes: ["GOB-01"], entityType: "empresa" })).rejects.toThrow("tipo de organización");
    await expect(action.run({ dossierId, codes: ["GOB-02", "TRA-04"], entityType: "emprendimiento" })).rejects.toThrow("no está activo");
    await expect(action.run({ dossierId, codes: ["GOB-02"], entityType: "emprendimiento" })).rejects.toThrow("documento de registro obligatorio");
    const before = await db.select().from(schema.dossierRequirements);
    expect(before).toHaveLength(2);
    expect(before.find(({ requirementId }) => requirementId === "ethics")?.required).toBe(false);

    const codes = ["GOB-13", "GOB-02", "AMB-06", "CLI-06", "GOB-08", "TRA-05", "COM-08"];
    const selected = { dossierId, codes: [...codes, "GOB-02"], entityType: "emprendimiento" as const };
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

    await client.query("INSERT INTO cbdb_certification_dossier_requirements VALUES ($1, 'act', true, 'system-migration', 'old'), ($1, 'inactive', true, 'system-migration', 'old'), ('another-dossier', 'act', true, 'system-migration', 'old')", [dossierId]);
    const expectedCodes = [...codes, "GOB-03"];
    await expect(notify.run({ dossierId, expectedCodes })).rejects.toThrow("solicitudes heredadas");
    expect(stubs.sendAuditRequirementsEmail).not.toHaveBeenCalled();
    await expect(deactivateLegacy.run({ dossierId, confirmed: true })).resolves.toEqual({ deactivatedCount: 1 });
    await expect(deactivateLegacy.run({ dossierId, confirmed: true })).resolves.toEqual({ deactivatedCount: 0 });
    const cleaned = await db.select().from(schema.dossierRequirements);
    expect(cleaned).toEqual(expect.arrayContaining([
      expect.objectContaining({ dossierId, requirementId: "act", required: false, updatedBy: "auditor@example.test" }),
      expect.objectContaining({ dossierId, requirementId: "manual", required: true, updatedBy: "prior-auditor" }),
      expect.objectContaining({ dossierId, requirementId: "inactive", required: true, updatedBy: "system-migration" }),
      expect.objectContaining({ dossierId: "another-dossier", requirementId: "act", required: true, updatedBy: "system-migration" }),
    ]));

    await expect(notify.run({ dossierId, expectedCodes: codes })).rejects.toThrow("expediente cambió");
    expect(stubs.sendAuditRequirementsEmail).not.toHaveBeenCalled();
    await expect(notify.run({ dossierId, expectedCodes })).resolves.toEqual({ recipient: "owner@example.test", notifiedCount: 8 });
    expect(stubs.sendAuditRequirementsEmail).toHaveBeenCalledWith({
      from: "portal@example.test", to: "owner@example.test", dossierId, organizationName: "Organización simulada",
      requirements: [...expectedCodes].sort().map((code) => ({ code, title: "Título", requestedEvidence: "Documento" })),
    });
    const actualMail = await vi.importActual<typeof import("../server/payment-mail")>("../server/payment-mail");
    stubs.readAppSecret.mockResolvedValueOnce(null);
    stubs.sendAuditRequirementsEmail.mockImplementationOnce(actualMail.sendAuditRequirementsEmail);
    await expect(notify.run({ dossierId, expectedCodes })).rejects.toMatchObject({
      statusCode: 409,
      message: expect.stringContaining("No hay una clave API de Resend disponible"),
    });
    expect(stubs.readAppSecret).toHaveBeenCalledWith({ key: "CBDB_RESEND_API_KEY", scope: "workspace", scopeId: "cbdb-certification-portal" });
    stubs.sendAuditRequirementsEmail.mockRejectedValueOnce(new Error("Fallo simulado"));
    await expect(notify.run({ dossierId, expectedCodes })).rejects.toMatchObject({
      statusCode: 502,
      message: expect.stringContaining("no confirmó el envío"),
    });

    await client.exec("UPDATE cbdb_certification_requirements SET active = false WHERE code = 'GOB-13'");
    await expect(action.run({ dossierId, codes: ["AMB-06"] })).resolves.toEqual({ codes: ["AMB-06"], addedCount: 0 });
    stubs.requireAccessibleOrganization.mockResolvedValue({ entityType: null });
    await expect(action.run({ dossierId, codes: ["GOB-01"] })).rejects.toThrow("tipo de organización");
    await expect(action.run({ dossierId, codes: ["AMB-06"] })).resolves.toEqual({ codes: ["AMB-06"], addedCount: 0 });
  } finally {
    await client.close();
  }
}, 12000);
