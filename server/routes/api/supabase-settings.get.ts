import { readAppSecret } from "@agent-native/core";
import { createError, defineEventHandler, setResponseHeader } from "h3";

import { requirePaymentActor } from "../../payment-access";
import { SUPABASE_PUBLISHABLE_KEY_SECRET, SUPABASE_SECRET_SCOPE_ID, SUPABASE_URL_SECRET } from "../../supabase-auth";

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "private, no-store");
  const { roles } = await requirePaymentActor(event);
  if (!roles.includes("admin")) throw createError({ statusCode: 403, statusMessage: "Solo Administración puede consultar esta configuración." });

  const [url, publishableKey] = await Promise.all([
    readAppSecret({ key: SUPABASE_URL_SECRET, scope: "workspace", scopeId: SUPABASE_SECRET_SCOPE_ID }),
    readAppSecret({ key: SUPABASE_PUBLISHABLE_KEY_SECRET, scope: "workspace", scopeId: SUPABASE_SECRET_SCOPE_ID }),
  ]);
  return { projectUrl: url?.value ?? "", publishableKeyConfigured: Boolean(publishableKey?.value), publishableKeyLast4: publishableKey?.last4 ?? "" };
});
