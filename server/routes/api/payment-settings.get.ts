import { readAppSecret } from "@agent-native/core";
import { createError, defineEventHandler, setResponseHeader } from "h3";

import { requirePaymentActor } from "../../payment-access";
import { getPaymentMailConfiguration } from "../../payment-mail";

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "private, no-store");
  const { roles } = await requirePaymentActor(event);
  if (!roles.includes("admin")) throw createError({ statusCode: 403, statusMessage: "Solo Administración puede consultar esta configuración." });
  const settings = await getPaymentMailConfiguration();
  const resendApiKey = await readAppSecret({ key: "CBDB_RESEND_API_KEY", scope: "workspace", scopeId: "cbdb-certification-portal" });
  return { ...settings, apiKeyConfigured: Boolean(resendApiKey?.value) };
});
