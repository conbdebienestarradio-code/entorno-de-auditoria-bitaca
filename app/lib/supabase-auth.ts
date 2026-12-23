import { signOut } from "@agent-native/core/client";

export async function signOutFromPortal() {
  const response = await fetch("/api/auth/supabase/logout", {
    method: "POST",
    credentials: "include",
    signal: AbortSignal.timeout(15_000),
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  if (!response.ok) throw new Error("No se pudo cerrar la sesión.");
  await signOut();
}
