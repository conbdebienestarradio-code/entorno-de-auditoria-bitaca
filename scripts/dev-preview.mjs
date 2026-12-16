import "dotenv/config";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const env = { ...process.env, AGENT_NATIVE_SSR_CACHE: "off" };
const databaseUrl = env.DATABASE_URL?.trim();
if (databaseUrl && URL.canParse(databaseUrl)) {
  const pooler = new URL(databaseUrl);
  if ((pooler.protocol === "postgres:" || pooler.protocol === "postgresql:") &&
    pooler.hostname.endsWith(".pooler.supabase.com") && (!pooler.port || pooler.port === "5432")) {
    pooler.port = "6543";
    env.DATABASE_URL = pooler.toString();
  }
}

const cli = fileURLToPath(new URL("../node_modules/@agent-native/core/bin/agent-native.js", import.meta.url));
const server = spawn(process.execPath, [cli, "dev", ...process.argv.slice(2)], { env, stdio: "inherit" });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.kill(signal));
server.on("error", (error) => {
  console.error(error.message);
  process.exitCode = 1;
});
server.on("exit", (code, signal) => { process.exitCode = code ?? (signal === "SIGINT" ? 130 : 143); });
