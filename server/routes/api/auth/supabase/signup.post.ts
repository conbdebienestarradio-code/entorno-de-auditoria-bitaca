import { assertBodySize, defineEventHandler, readBody, setResponseHeader, setResponseStatus } from "h3";

import { accountSignupFields, isSameOriginAuthRequest, signUpWithSupabase } from "../../../../supabase-auth";

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "no-store");
  if (!isSameOriginAuthRequest(event)) {
    setResponseStatus(event, 403);
    return { error: "Solicitud no válida." };
  }
  assertBodySize(event, 4096);
  const parsed = accountSignupFields.safeParse(await readBody(event));
  if (!parsed.success) {
    setResponseStatus(event, 400);
    return { error: "Ingresa un correo válido y una contraseña de 8 a 128 caracteres con mayúscula, minúscula, número y símbolo." };
  }

  try {
    const { email, password } = parsed.data;
    const result = await signUpWithSupabase(email, password, "/sign-in");
    if (result.ok || result.errorCode === "user_already_exists" || result.errorCode === "email_exists") return { ok: true };
    if (result.status === 429) {
      setResponseStatus(event, 429);
      return { error: "Se alcanzó el límite de solicitudes. Intenta nuevamente en unos minutos." };
    }
  } catch {
    setResponseStatus(event, 503);
    return { error: "El servicio de acceso no está disponible temporalmente." };
  }

  setResponseStatus(event, 503);
  return { error: "No se pudo iniciar el registro. Si ya tienes una cuenta, inicia sesión o recupera tu contraseña." };
});
