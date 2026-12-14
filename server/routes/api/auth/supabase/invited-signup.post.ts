import { assertBodySize, defineEventHandler, readBody, setResponseHeader, setResponseStatus } from "h3";
import { z } from "zod";

import { getDb, schema } from "../../../../db";
import { invitationEmail, invitationToken, pendingInvitation } from "../../../../dossier-invitations";
import { isSameOriginAuthRequest, signUpInvitedUser } from "../../../../supabase-auth";

const inputs = z.object({
  token: invitationToken, email: invitationEmail,
  password: z.string().min(12).max(128).regex(/\p{Lu}/u).regex(/\p{Ll}/u).regex(/\p{N}/u).regex(/[^\p{L}\p{N}\s]/u),
});

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "no-store");
  if (!isSameOriginAuthRequest(event)) {
    setResponseStatus(event, 403);
    return { error: "Solicitud no válida." };
  }
  assertBodySize(event, 4096);
  const parsed = inputs.safeParse(await readBody(event));
  if (!parsed.success) {
    setResponseStatus(event, 400);
    return { error: "Ingresa el correo invitado y una contraseña de al menos 12 caracteres con mayúscula, minúscula, número y símbolo." };
  }
  const body = parsed.data;
  const [invite] = await getDb().select({ id: schema.dossierInvitations.id }).from(schema.dossierInvitations).where(pendingInvitation(body.token, body.email));
  if (!invite) {
    setResponseStatus(event, 409);
    return { error: "La invitación no es válida para ese correo o ha vencido." };
  }
  try {
    const result = await signUpInvitedUser(body.email, body.password);
    if (result.ok) return { ok: true };
    setResponseStatus(event, result.status === 429 ? 429 : 503);
    return { error: "No se pudo enviar la confirmación de cuenta. Si ya tienes acceso, inicia sesión o recupera tu contraseña." };
  } catch {
    setResponseStatus(event, 503);
    return { error: "El servicio de acceso no está disponible temporalmente." };
  }
});
