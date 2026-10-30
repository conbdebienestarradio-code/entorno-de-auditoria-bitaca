import { signInJourneyInlineScript } from "@agent-native/core/shared";
import { createAuthPlugin } from "@agent-native/core/server";

import { getSupabaseSession } from "../supabase-auth";

export default createAuthPlugin({
  getSession: async (event) => {
    const session = await getSupabaseSession(event);
    return session?.emailVerified ? session : null;
  },
  rootAuth: false,
  publicPaths: ["/", "/baremos", "/empresas-certificadas", "/manual-de-marca", "/api/auth/supabase/login", "/api/auth/supabase/logout"],
  workspaceAppPublicPaths: ["/", "/baremos", "/empresas-certificadas", "/manual-de-marca"],
  loginHtml: `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Acceso · Empresa Con B de Bienestar</title>
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f4f7f2;color:#183d32;font-family:Inter,ui-sans-serif,system-ui,sans-serif}.wrap{width:min(100% - 32px,460px);padding:40px;background:white;border:1px solid #dce7de;border-radius:20px;box-shadow:0 24px 70px #173d3212}.mark{display:flex;align-items:center;gap:12px;margin-bottom:32px}.symbol{width:40px;height:40px;display:grid;place-items:center;border-radius:13px;background:#0e2c55;color:white;font-weight:800;font-size:20px}.eyebrow{font-size:11px;letter-spacing:.13em;text-transform:uppercase;color:#638075;font-weight:700}.title{font-size:28px;letter-spacing:-.04em;margin:8px 0}.sub{color:#65786f;font-size:14px;line-height:1.6;margin:0 0 26px}label{display:block;font-size:13px;font-weight:650;margin:16px 0 7px}input{width:100%;height:46px;border:1px solid #d4e0d7;border-radius:10px;padding:0 13px;font:inherit;outline:none}input:focus{border-color:#0e2c55;box-shadow:0 0 0 3px #0e2c551c}button{width:100%;height:46px;border:0;border-radius:10px;background:#f8b333;color:#0e2c55;font:inherit;font-weight:700;margin-top:22px;cursor:pointer}button:hover{background:#e5a126}.error{min-height:20px;color:#ac3f38;font-size:13px;margin-top:12px}.signin-hint{font-size:12px;line-height:1.5;color:#75857c;text-align:center;margin:14px 0 0}.foot{border-top:1px solid #e9eee9;margin-top:24px;padding-top:18px;font-size:12px;color:#75857c}
.public-links{display:grid;gap:8px;padding:14px 0;border-bottom:1px solid #e7ece9}.public-links a{color:#0e2c55;font-size:12px;font-weight:650;text-decoration:none}.public-links a:hover{text-decoration:underline}
</style>
</head><body><main class="wrap"><div class="mark"><div class="symbol">B</div><div><div class="eyebrow">Con B de Bienestar</div><div style="font-size:13px;font-weight:700;margin-top:3px">Portal de certificación</div></div></div><div class="eyebrow" id="modeLabel">BIENVENIDA DE NUEVO</div><h1 class="title" id="heading">Inicia sesión</h1><p class="sub">Accede de forma segura al expediente de tu organización y continúa con tu proceso.</p><form id="form"><label for="email">Correo electrónico</label><input id="email" type="email" autocomplete="email" required><label for="password">Contraseña</label><input id="password" type="password" autocomplete="current-password" required><button id="submit" type="submit">Entrar al portal</button><div class="error" id="error" role="alert"></div></form><nav class="public-links" aria-label="Navegación"><a href="/">Inicio</a></nav><p class="signin-hint">Usa las credenciales creadas para este portal; son independientes de Bítaca. Los permisos se asignan en este espacio.</p><div class="foot">Tus datos y documentos de certificación son privados y solo accesibles a usuarios autorizados.</div></main>
<script>${signInJourneyInlineScript()}</script><script>
var journey=__anCreateSignInJourney("","/portal");var resumeHref=journey.journeyForLocation(window.location).resumeHref;
var form=document.getElementById("form"),error=document.getElementById("error");
form.addEventListener("submit",async function(event){event.preventDefault();error.textContent="";var email=document.getElementById("email").value;var password=document.getElementById("password").value;var button=document.getElementById("submit");button.disabled=true;try{var response=await fetch("/api/auth/supabase/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:email,password:password})});var result=await response.json();if(!result.ok)throw new Error(result.error||"No se pudo completar el acceso.");window.location.replace(resumeHref)}catch(e){error.textContent=e.message||"No se pudo completar el acceso."}finally{button.disabled=false}});
</script></body></html>`,
});
