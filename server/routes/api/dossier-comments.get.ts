import { and, desc, eq, sql } from "drizzle-orm";
import { createError, defineEventHandler, getValidatedQuery, setResponseHeader } from "h3";
import { z } from "zod";

import { getDb, schema } from "../../db";
import { activeAssignment, evidenceScope, requireEvidenceAccess } from "../../dossier-evidence";

const inputs = evidenceScope.extend({
  attachment: z.uuid().optional(),
  cursor: z.templateLiteral([z.iso.datetime(), "|", z.uuid()]).optional(),
});
const pageSize = 15;

export default defineEventHandler(async (event) => {
  const scope = await getValidatedQuery(event, inputs);
  const viewer = await requireEvidenceAccess(event, scope);
  const { dossierComments, dossierRequirements, requirements } = schema;
  const { dossierId, requirementId } = scope;
  const db = getDb();
  const [assignment] = await db.select({ id: dossierRequirements.requirementId }).from(dossierRequirements)
    .innerJoin(requirements, eq(requirements.id, dossierRequirements.requirementId))
    .where(activeAssignment(dossierId, requirementId)).limit(1);
  if (!assignment) throw createError({ statusCode: 404, statusMessage: "Este requisito no está solicitado en el expediente." });
  const thread = and(eq(dossierComments.dossierId, dossierId), eq(dossierComments.requirementId, requirementId));
  if (scope.attachment) {
    const [file] = await db.select({ name: dossierComments.fileName, contents: dossierComments.fileBase64 }).from(dossierComments)
      .where(and(thread, eq(dossierComments.id, scope.attachment))).limit(1);
    if (!file?.name || !file.contents) throw createError({ statusCode: 404, statusMessage: "No se encontró el adjunto." });
    setResponseHeader(event, "Content-Type", "application/octet-stream");
    setResponseHeader(event, "X-Content-Type-Options", "nosniff");
    setResponseHeader(event, "Cross-Origin-Resource-Policy", "same-origin");
    setResponseHeader(event, "Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`);
    return Buffer.from(file.contents, "base64");
  }
  const [before, beforeId] = scope.cursor?.split("|") ?? [];
  const rows = await db.select({
    id: dossierComments.id, authorRole: dossierComments.authorRole, message: dossierComments.message,
    fileName: dossierComments.fileName, createdAt: dossierComments.createdAt,
    mine: sql<boolean>`${dossierComments.authorId} = ${viewer.authUserId}`,
  }).from(dossierComments)
    .where(and(thread, before ? sql`(${dossierComments.createdAt}, ${dossierComments.id}) < (${before}, ${beforeId})` : undefined))
    .orderBy(desc(dossierComments.createdAt), desc(dossierComments.id)).limit(pageSize + 1);
  const comments = rows.slice(0, pageSize);
  const oldest = comments[comments.length - 1];
  return { comments, nextCursor: rows.length > pageSize && oldest ? `${oldest.createdAt}|${oldest.id}` : null };
});
