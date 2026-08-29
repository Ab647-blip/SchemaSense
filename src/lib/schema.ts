import { getPool } from "./pg";

type ColumnRow = {
  table_name: string;
  column_name: string;
  data_type: string;
  is_nullable: string;
};

let cached: string | null = null;

export async function getSchemaDescription(): Promise<string> {
  if (cached) return cached;

  const { rows } = await getPool().query<ColumnRow>(
    `select table_name, column_name, data_type, is_nullable
       from information_schema.columns
      where table_schema = 'public'
      order by table_name, ordinal_position`
  );

  if (rows.length === 0) {
    throw new Error("No tables found in the public schema of the connected database.");
  }

  const tables = new Map<string, string[]>();
  for (const row of rows) {
    const columns = tables.get(row.table_name) ?? [];
    const nullable = row.is_nullable === "NO" ? " not null" : "";
    columns.push(`${row.column_name} ${row.data_type}${nullable}`);
    tables.set(row.table_name, columns);
  }

  cached = [...tables.entries()]
    .map(([table, columns]) => `Table: ${table} (${columns.join(", ")})`)
    .join("\n");

  return cached;
}
