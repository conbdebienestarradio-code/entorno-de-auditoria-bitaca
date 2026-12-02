import { createError, defineEventHandler, getRouterParam, setResponseHeader } from "h3";
import { getRuntimeDatabaseUrl } from "@agent-native/core/db";

import { getDb, schema } from "../../../../db";
import { requirePaymentActor } from "../../../../payment-access";

const tableColumns = {
  organizations: ["id", "name", "sector", "entity_type", "has_rif", "rif", "owner_email", "worker_count", "annual_revenue", "registration_details_completed", "revenue_verified", "status", "certification_status", "certification_approved_at", "certification_approved_by", "created_at", "updated_at"],
  dossiers: ["id", "organization_id", "status", "application_payment_status", "certification_payment_status", "created_at", "updated_at"],
  requirements: ["id", "code", "area", "title", "instructions", "requested_evidence", "requirement_type", "applicability", "bita_reference", "accepted_formats", "max_file_size_mb", "max_files", "period", "acceptance_criteria", "reviewer_role", "active"],
  dossierRequirements: ["dossier_id", "requirement_id", "required", "updated_by", "updated_at"],
  portalRoles: ["auth_user_id", "user_email", "role", "created_at"],
  bitaReports: ["id", "organization_id", "file_name", "pdf_base64", "extracted_score", "final_score", "score_status", "uploaded_by", "uploaded_at", "reviewed_by", "reviewed_at"],
} as const;

type ExportTable = keyof typeof tableColumns;

function csvCell(value: unknown) {
  const text = value === null || value === undefined
    ? ""
    : value instanceof Date
      ? value.toISOString()
      : typeof value === "object"
        ? JSON.stringify(value)
        : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "private, no-store");
  setResponseHeader(event, "X-Content-Type-Options", "nosniff");
  setResponseHeader(event, "Cross-Origin-Resource-Policy", "same-origin");

  const { roles } = await requirePaymentActor(event);
  if (!roles.includes("admin")) throw createError({ statusCode: 403, statusMessage: "Solo Administración puede exportar estos registros." });

  let databaseHost = "";
  try {
    databaseHost = new URL(getRuntimeDatabaseUrl()).hostname;
  } catch {}
  if (!databaseHost.endsWith(".neon.tech")) throw createError({ statusCode: 409, statusMessage: "La base conectada a este entorno no es Neon; no se exportaron datos." });

  const requestedTable = getRouterParam(event, "table");
  if (!requestedTable || !Object.prototype.hasOwnProperty.call(tableColumns, requestedTable)) throw createError({ statusCode: 404, statusMessage: "Tabla de exportación no disponible." });
  const table = requestedTable as ExportTable;

  const db = getDb();
  let rows: Record<string, unknown>[];
  switch (table) {
    case "organizations": rows = await db.select().from(schema.organizations); break;
    case "dossiers": rows = await db.select().from(schema.dossiers); break;
    case "requirements": rows = await db.select().from(schema.requirements); break;
    case "dossierRequirements": rows = await db.select().from(schema.dossierRequirements); break;
    case "portalRoles": rows = await db.select().from(schema.portalUserRoles); break;
    case "bitaReports": rows = await db.select().from(schema.bitaReports); break;
  }

  const columns = tableColumns[table] as readonly string[];
  const csv = [columns.map(csvCell).join(","), ...rows.map((row) => columns.map((column) => csvCell(row[column.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase())])).join(","))].join("\r\n");
  setResponseHeader(event, "Content-Type", "text/csv; charset=utf-8");
  setResponseHeader(event, "Content-Disposition", `attachment; filename="neon-${table}-${new Date().toISOString().slice(0, 10)}.csv"`);
  return `\uFEFF${csv}`;
});
