import { createError, defineEventHandler } from "h3";

import { schema } from "../../../../db";
import { readOrganizationPdf, requireOrganizationDocumentUpload } from "../../../../portal-organizations";

export default defineEventHandler(async (event) => {
  const { db, organizationId, email, hasRif } = await requireOrganizationDocumentUpload(event);
  if (!hasRif) throw createError({ statusCode: 409, statusMessage: "Registra primero que la organización cuenta con RIF." });

  const { pdfBuffer, fileName } = await readOrganizationPdf(event, "rif");
  const [document] = await db.insert(schema.rifDocuments).values({
    id: crypto.randomUUID(),
    organizationId,
    fileName,
    pdfBase64: pdfBuffer.toString("base64"),
    uploadedBy: email,
  }).onConflictDoNothing().returning({ id: schema.rifDocuments.id, fileName: schema.rifDocuments.fileName, uploadedAt: schema.rifDocuments.uploadedAt });

  if (!document) throw createError({ statusCode: 409, statusMessage: "El PDF del RIF ya fue cargado y no puede reemplazarse." });
  return { document };
});
