import postgres from "postgres";
import { loadEnv } from "@agent-native/core/scripts";

loadEnv();

const applicationTables = [
  "cbdb_certification_organizations",
  "cbdb_certification_requirements",
  "cbdb_portal_user_roles",
  "cbdb_certification_dossiers",
  "cbdb_payment_mail_settings",
  "cbdb_certification_payment_proofs",
  "cbdb_bita_reports",
  "cbdb_rif_documents",
  "cbdb_certification_dossier_requirements",
  "cbdb_certification_tariffs",
  "cbdb_certification_manuals",
];

const sourceUrl = process.env.DATABASE_URL;
const targetUrl = process.env.SUPABASE_DATABASE_URL;

if (!sourceUrl || !targetUrl) {
  throw new Error(
    "Set DATABASE_URL and SUPABASE_DATABASE_URL in the execution environment before running this read-only check.",
  );
}

function getHost(value: string): string {
  try {
    return new URL(value).hostname;
  } catch {
    throw new Error("A database URL is invalid; its value was not displayed.");
  }
}

const sourceHost = getHost(sourceUrl);
const targetHost = getHost(targetUrl);

if (sourceHost === targetHost) {
  throw new Error("Source and target resolve to the same database host.");
}

if (!targetHost.includes("supabase")) {
  throw new Error("SUPABASE_DATABASE_URL does not point to a Supabase host.");
}

async function inspectDatabase(url: string) {
  const client = postgres(url, {
    connect_timeout: 10,
    idle_timeout: 1,
    max: 1,
    prepare: false,
  });

  try {
    return await client.begin(async (transaction) => {
      await transaction.unsafe("SET TRANSACTION READ ONLY");

      const [identity] = await transaction.unsafe(
        "select current_database() as database_name, current_schema() as schema_name",
      );
      const tables = await transaction.unsafe<{ table_name: string }[]>(
        "select table_name from information_schema.tables where table_schema = $1 and table_type = $2 and table_name = any($3::text[])",
        ["public", "BASE TABLE", applicationTables],
      );
      const presentTables = new Set(tables.map(({ table_name }) => table_name));
      const rowCounts: Record<string, string | null> = {};

      for (const table of applicationTables) {
        if (!presentTables.has(table)) {
          rowCounts[table] = null;
          continue;
        }

        const [result] = await transaction.unsafe<{ count: string }[]>(
          `select count(*)::text as count from public."${table}"`,
        );
        rowCounts[table] = result?.count ?? "0";
      }

      const [migrationTable] = await transaction.unsafe<{ exists: boolean }[]>(
        "select to_regclass($1) is not null as exists",
        ["drizzle.__drizzle_migrations"],
      );
      let appliedMigrations: string | null = null;

      if (migrationTable?.exists) {
        const [result] = await transaction.unsafe<
          { count: string; latest: string | null }[]
        >(
          "select count(*)::text as count, max(created_at)::text as latest from drizzle.__drizzle_migrations",
        );
        appliedMigrations = `${result?.count ?? "0"}; latest timestamp ${result?.latest ?? "none"}`;
      }

      return {
        database: identity?.database_name,
        schema: identity?.schema_name,
        rowCounts,
        appliedMigrations,
      };
    });
  } finally {
    await client.end({ timeout: 3 });
  }
}

const [source, target] = await Promise.all([
  inspectDatabase(sourceUrl),
  inspectDatabase(targetUrl),
]);

const comparison = applicationTables.map((table) => ({
  table,
  sourceRows: source.rowCounts[table],
  targetRows: target.rowCounts[table],
  targetTableExists: target.rowCounts[table] !== null,
}));

console.log(
  JSON.stringify(
    {
      mode: "read-only",
      source: {
        host: sourceHost,
        database: source.database,
        schema: source.schema,
        appliedMigrations: source.appliedMigrations,
      },
      target: {
        host: targetHost,
        database: target.database,
        schema: target.schema,
        appliedMigrations: target.appliedMigrations,
      },
      comparison,
    },
    null,
    2,
  ),
);
