import { createError, defineEventHandler, getRequestHeader, getRouterParam, readFormData, setResponseHeader } from "h3";
import { eq } from "drizzle-orm";

import { getDb, schema } from "../../../../db";
import { getSupabaseSession, isSameOriginAuthRequest } from "../../../../supabase-auth";
import { getPortalRoles } from "../../../../portal-roles";

const MAX_PDF_SIZE = 8 * 1024 * 1024;
const MAX_REQUEST_SIZE = MAX_PDF_SIZE + 512 * 1024;

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "private, no-store");
  if (!isSameOriginAuthRequest(event)) throw createError({ statusCode: 403, statusMessage: "Solicitud no válida." });

  const session = await getSupabaseSession(event);
  const email = session?.email;
  if (!session?.emailVerified || !email) throw createError({ statusCode: 401, statusMessage: "Inicia sesión para cargar el PDF del RIF." });

  const organizationId = getRouterParam(event, "organizationId");
  if (!organizationId) throw createError({ statusCode: 400, statusMessage: "Falta la organización." });

  const db = getDb();
  const [organization] = await db.select({ id: schema.organizations.id, ownerEmail: schema.organizations.ownerEmail, hasRif: schema.organizations.hasRif }).from(schema.organizations).where(eq(schema.organizations.id, organizationId)).limit(1);
  if (!organization) throw createError({ statusCode: 404, statusMessage: "No se encontró la organización." });

  const roles = await getPortalRoles({ authUserId: session.authUserId, email });
  if (organization.ownerEmail.toLowerCase() !== email.toLowerCase() && !roles.includes("admin")) {
    throw createError({ statusCode: 403, statusMessage: "No tienes permiso para cargar documentos en este expediente." });
  }
  if (!organization.hasRif) throw createError({ statusCode: 409, statusMessage: "Registra primero que la organización cuenta con RIF." });

  const contentLength = Number(getRequestHeader(event, "content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_SIZE) {
    throw createError({ statusCode: 413, statusMessage: "El PDF del RIF no puede superar 8 MB." });
  }

  const formData = await readFormData(event);
  const file = formData.get("rif");
  if (!(file instanceof File) || file.size === 0 || file.size > MAX_PDF_SIZE) {
    throw createError({ statusCode: 400, statusMessage: "Adjunta un PDF del RIF de hasta 8 MB." });
  }

  const pdfBuffer = Buffer.from(await file.arrayBuffer());
  if (pdfBuffer.subarray(0, 5).toString("ascii") !== "%PDF-") {
    throw createError({ statusCode: 400, statusMessage: "El archivo seleccionado no es un PDF válido." });
  }

  const fileName = file.name.replace(/[^\p{L}\p{N}._-]+/gu, "_").slice(0, 120) || "rif.pdf";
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
