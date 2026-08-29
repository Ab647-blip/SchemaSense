import { getSchemaDescription } from "@/lib/schema";
import { generate } from "@/lib/gemini";
import { runReadOnlyQuery } from "@/lib/pg";
import { isSafeSelect } from "./sqlValidator";

const MAX_ROWS = 200;

export type AgentResult = {
  answer: string;
  sql?: string;
  rowCount?: number;
  rejected?: boolean;
};

function sqlPrompt(schema: string, question: string): string {
  return `You are a PostgreSQL expert. Using only the schema below, write one SQL query that answers the question.

Schema:
${schema}

Question: ${question}

Rules:
- Return only the SQL query. No explanation, no markdown, no code fences.
- Use a single SELECT statement. Never write to the database.
- Only reference tables and columns that appear in the schema.
- Add a LIMIT of at most ${MAX_ROWS} unless the query already aggregates to a few rows.`;
}

function answerPrompt(question: string, sql: string, result: string): string {
  return `Answer the user's question in plain English using only the query result below.

Question: ${question}

SQL that was run:
${sql}

Result:
${result}

Rules:
- Be direct and factual. Two or three sentences at most.
- Use only the numbers and values present in the result.
- Round long decimals to two places and format large numbers readably.
- If the result is empty, say that no matching rows were found.
- This system can only read data. Never state or imply that anything was
  created, changed, deleted, or saved. If the question asked for a change,
  say plainly that the agent can only read from the database.`;
}

function formatResult(fields: string[], rows: unknown[][]): string {
  if (rows.length === 0) return "(no rows)";
  const capped = rows.slice(0, MAX_ROWS);
  const lines = capped.map((row) =>
    fields.map((f, i) => `${f}=${String(row[i] ?? "null")}`).join(", ")
  );
  if (rows.length > capped.length) {
    lines.push(`(${rows.length - capped.length} more rows not shown)`);
  }
  return lines.join("\n");
}

export async function answerQuestion(question: string): Promise<AgentResult> {
  const schema = await getSchemaDescription();
  const raw = await generate(sqlPrompt(schema, question));

  const validation = isSafeSelect(raw);
  if (!validation.ok) {
    return {
      answer: `Query rejected: ${validation.reason} Nothing was run against the database.`,
      rejected: true,
    };
  }

  const sql = validation.sql;
  const { fields, rows } = await runReadOnlyQuery(sql);
  const answer = await generate(answerPrompt(question, sql, formatResult(fields, rows)));

  return { answer, sql, rowCount: rows.length };
}
