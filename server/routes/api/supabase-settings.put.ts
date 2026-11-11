import { readAppSecret, writeAppSecret } from "@agent-native/core";
import { createError, defineEventHandler, readBody, setResponseHeader } from "h3";

import { requirePaymentActor } from "../../payment-access";
import { isSupabasePublishableKey, normalizeSupabaseProjectUrl, SUPABASE_PUBLISHABLE_KEY_SECRET, SUPABASE_SECRET_SCOPE_ID, SUPABASE_URL_SECRET } from "../../supabase-auth";

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "private, no-store");
  const { roles } = await requirePaymentActor(event, true);
  if (!roles.includes("admin")) throw createError({ statusCode: 403, statusMessage: "Solo Administración puede cambiar esta configuración." });

  const body = await readBody(event) as { projectUrl?: unknown; publishableKey?: unknown } | null;
  const projectUrl = typeof body?.projectUrl === "string" ? normalizeSupabaseProjectUrl(body.projectUrl) : null;
  const publishableKey = typeof body?.publishableKey === "string" ? body.publishableKey.trim() : "";
  if (!projectUrl) throw createError({ statusCode: 400, statusMessage: "Ingresa el origen HTTPS válido del proyecto Supabase." });
  if (publishableKey && !isSupabasePublishableKey(publishableKey)) throw createError({ statusCode: 400, statusMessage: "La clave publicable de Supabase no tiene un formato válido." });

  const [currentUrl, currentKey] = await Promise.all([
    readAppSecret({ key: SUPABASE_URL_SECRET, scope: "workspace", scopeId: SUPABASE_SECRET_SCOPE_ID }),
    readAppSecret({ key: SUPABASE_PUBLISHABLE_KEY_SECRET, scope: "workspace", scopeId: SUPABASE_SECRET_SCOPE_ID }),
  ]);
  if (!publishableKey && !currentKey?.value) throw createError({ statusCode: 400, statusMessage: "Ingresa una clave publicable para completar la configuración inicial." });
  if (!publishableKey && currentUrl?.value !== projectUrl) throw createError({ statusCode: 400, statusMessage: "Al cambiar de proyecto también debes ingresar su clave publicable." });

  await writeAppSecret({ key: SUPABASE_URL_SECRET, value: projectUrl, scope: "workspace", scopeId: SUPABASE_SECRET_SCOPE_ID, description: "Origen del proyecto Supabase compartido por el portal" });
  if (publishableKey) await writeAppSecret({ key: SUPABASE_PUBLISHABLE_KEY_SECRET, value: publishableKey, scope: "workspace", scopeId: SUPABASE_SECRET_SCOPE_ID, description: "Clave publicable de Supabase compartida por el portal" });

  const savedKey = publishableKey || currentKey?.value || "";
  return { projectUrl, publishableKeyConfigured: Boolean(savedKey), publishableKeyLast4: savedKey.slice(-4) };
});
