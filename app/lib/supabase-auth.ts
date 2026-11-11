import { signOut } from "@agent-native/core/client";

type SupabaseSharedSettings = { projectUrl: string; publishableKeyConfigured: boolean; publishableKeyLast4: string };

async function readSettingsResponse<T>(response: Response): Promise<T> {
  const payload = await response.json().catch(() => null) as (T & { statusMessage?: string }) | null;
  if (!response.ok || !payload) throw new Error(payload?.statusMessage ?? "No se pudo completar la operación.");
  return payload;
}

export async function getSupabaseSharedSettings() {
  return readSettingsResponse<SupabaseSharedSettings>(await fetch("/api/supabase-settings", { credentials: "same-origin", cache: "no-store" }));
}

export async function saveSupabaseSharedSettings(settings: { projectUrl: string; publishableKey: string }) {
  return readSettingsResponse<SupabaseSharedSettings>(await fetch("/api/supabase-settings", { method: "PUT", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(settings) }));
}

export async function signOutFromPortal() {
  const response = await fetch("/api/auth/supabase/logout", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  if (!response.ok) throw new Error("No se pudo cerrar la sesión.");
  await signOut();
}
