import { createHash } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { z } from "zod";

import { schema } from "./db";

export const invitationToken = z.string().regex(/^[a-f0-9]{64}$/);
export const invitationEmail = z.string().trim().toLowerCase().max(254).email();

export function hashInvitationToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function pendingInvitation(token: string, email: string, now = new Date().toISOString()) {
  const invites = schema.dossierInvitations;
  return and(eq(invites.tokenHash, hashInvitationToken(token)), eq(invites.email, email.trim().toLowerCase()), isNull(invites.acceptedBy), gt(invites.expiresAt, now));
}
