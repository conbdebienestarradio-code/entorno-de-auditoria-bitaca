import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { expect, it, vi } from "vitest";

import * as schema from "../drizzle/schema";
import action from "./apply-bita-requirements";

const stubs = vi.hoisted(() => ({ getDb: vi.fn(), getPortalRoles: vi.fn(), requireAccessibleOrganization: vi.fn() }));
vi.mock("../server/db.js", async () => ({ schema: await import("../drizzle/schema"), getDb: stubs.getDb }));
vi.mock("../server/portal-roles.js", () => ({ getPortalRoles: stubs.getPortalRoles }));
vi.mock("../server/portal-organizations.js", () => ({ requireAccessibleOrganization: stubs.requireAccessibleOrganization }));
vi.mock("@agent-native/core/server/request-context", () => ({ getRequestContext: () => ({ userEmail: "auditor@example.test" }) }));

it("writes an additive, atomic, idempotent batch only for an authorized auditor and the right registration type", async () => {
  const client = new PGlite();
  const dossierId = "9c3dd844-2255-4f75-9c32-f75fd15308ff";
  try {
    await client.exec(`
      CREATE TABLE cbdb_certification_dossiers (id text PRIMARY KEY, organization_id text);
      CREATE TABLE cbdb_certification_requirements (id text PRIMARY KEY, code text UNIQUE, active boolean);
      CREATE TABLE cbdb_certification_dossier_requirements (
        dossier_id text, requirement_id text, required boolean, updated_by text, updated_at text, PRIMARY KEY(dossier_id, requirement_id)
      );
      INSERT INTO cbdb_certification_requirements VALUES
        ('manual', 'GOB-03', true), ('ethics', 'GOB-02', true), ('registration', 'GOB-13', true), ('act', 'GOB-01', true), ('inactive', 'TRA-04', false);
    `);
    const db = drizzle(client, { schema });
    stubs.getDb.mockReturnValue(db);
    stubs.requireAccessibleOrganization.mockResolvedValue({ entityType: "emprendimiento" });
    await client.query("INSERT INTO cbdb_certification_dossiers VALUES ($1, 'demo-org')", [dossierId]);
    await client.query("INSERT INTO cbdb_certification_dossier_requirements VALUES ($1, 'manual', true, 'prior-auditor', 'old'), ($1, 'ethics', false, 'prior-auditor', 'old')", [dossierId]);

    stubs.getPortalRoles.mockResolvedValue([]);
    await expect(action.run({ dossierId, codes: ["GOB-02"], entityType: "emprendimiento" })).rejects.toThrow("No tienes permisos");
    expect(stubs.requireAccessibleOrganization).not.toHaveBeenCalled();
    stubs.getPortalRoles.mockResolvedValue(["auditor"]);
    await expect(action.run({ dossierId, codes: ["GOB-01"], entityType: "empresa" })).rejects.toThrow("tipo de organización");
    await expect(action.run({ dossierId, codes: ["GOB-02", "TRA-04"], entityType: "emprendimiento" })).rejects.toThrow("no está activo");
    await expect(action.run({ dossierId, codes: ["GOB-02"], entityType: "emprendimiento" })).rejects.toThrow("documento de registro obligatorio");
    const before = await db.select().from(schema.dossierRequirements);
    expect(before).toHaveLength(2);
    expect(before.find(({ requirementId }) => requirementId === "ethics")?.required).toBe(false);

    const selected = { dossierId, codes: ["GOB-13", "GOB-02", "GOB-02"] as ("GOB-13" | "GOB-02")[], entityType: "emprendimiento" as const };
    await expect(action.run(selected)).resolves.toEqual({ codes: ["GOB-13", "GOB-02"], addedCount: 2 });
    await expect(action.run(selected)).resolves.toEqual({ codes: ["GOB-13", "GOB-02"], addedCount: 0 });
    const after = await db.select().from(schema.dossierRequirements);
    expect(after).toHaveLength(3);
    expect(after).toEqual(expect.arrayContaining([
      expect.objectContaining({ requirementId: "manual", required: true, updatedBy: "prior-auditor", updatedAt: "old" }),
      expect.objectContaining({ requirementId: "ethics", required: true, updatedBy: "auditor@example.test" }),
      expect.objectContaining({ requirementId: "registration", required: true, updatedBy: "auditor@example.test" }),
    ]));
  } finally {
    await client.close();
  }
}, 12000);
