const FORBIDDEN = [
  "insert", "update", "delete", "drop", "alter", "create", "truncate",
  "grant", "revoke", "comment", "copy", "vacuum", "call", "do",
  "merge", "reindex", "refresh", "listen", "notify", "set", "reset",
];

export type ValidationResult = { ok: true; sql: string } | { ok: false; reason: string };

function stripFences(sql: string): string {
  return sql
    .replace(/^```(?:sql)?/i, "")
    .replace(/```$/, "")
    .trim();
}

function stripComments(sql: string): string {
  return sql.replace(/--[^\n]*/g, " ").replace(/\/\*[\s\S]*?\*\//g, " ");
}

export function isSafeSelect(sql: string): ValidationResult {
  const cleaned = stripFences(sql);
  if (!cleaned) return { ok: false, reason: "The generated query was empty." };

  const bare = stripComments(cleaned).trim().replace(/;\s*$/, "");

  if (bare.includes(";")) {
    return { ok: false, reason: "The generated query contained more than one statement." };
  }

  if (!/^(select|with)\b/i.test(bare)) {
    return { ok: false, reason: "The generated query was not a SELECT statement." };
  }

  const words = bare.toLowerCase().match(/[a-z_]+/g) ?? [];
  const hit = words.find((w) => FORBIDDEN.includes(w));
  if (hit) {
    return { ok: false, reason: `The generated query contained a disallowed keyword: ${hit}.` };
  }

  return { ok: true, sql: bare };
}
