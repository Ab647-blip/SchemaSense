import { Pool } from "pg";

let pool: Pool | null = null;

function readOnlyConnectionString(): string {
  const url = process.env.READONLY_DATABASE_URL;
  if (!url) {
    throw new Error(
      "READONLY_DATABASE_URL is not set. Agent queries must run through the read-only role."
    );
  }
  return url;
}

export function getPool(): Pool {
  if (!pool) {
    pool = new Pool({
      connectionString: readOnlyConnectionString(),
      max: 3,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 10_000,
      ssl: process.env.PGSSL === "disable" ? undefined : { rejectUnauthorized: false },
    });
  }
  return pool;
}

export async function runReadOnlyQuery(sql: string) {
  const client = await getPool().connect();
  try {
    await client.query("begin transaction read only");
    const result = await client.query({ text: sql, rowMode: "array" });
    await client.query("commit");
    return {
      fields: result.fields.map((f) => f.name),
      rows: result.rows as unknown[][],
    };
  } catch (err) {
    try {
      await client.query("rollback");
    } catch {}
    throw err;
  } finally {
    client.release();
  }
}
