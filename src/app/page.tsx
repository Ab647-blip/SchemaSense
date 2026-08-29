"use client";

import { useEffect, useRef, useState } from "react";

type Turn = {
  id: number;
  question: string;
  answer?: string;
  sql?: string;
  rowCount?: number;
  error?: string;
  pending?: boolean;
};

const SUGGESTIONS = [
  "What tables exist and how many rows does each have?",
  "Show me the 5 most recent records",
  "Which columns could be used to join these tables?",
];

export default function Home() {
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [loading, setLoading] = useState(false);
  const [openSql, setOpenSql] = useState<number | null>(null);
  const nextId = useRef(0);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [turns, loading]);

  async function submit(text: string) {
    const q = text.trim();
    if (!q || loading) return;

    const id = ++nextId.current;
    setQuestion("");
    setLoading(true);
    setTurns((prev) => [...prev, { id, question: q, pending: true }]);

    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q }),
      });
      const data = await res.json();
      setTurns((prev) =>
        prev.map((t) =>
          t.id === id
            ? res.ok
              ? { ...t, pending: false, answer: data.answer, sql: data.sql, rowCount: data.rowCount }
              : { ...t, pending: false, error: data.error || "Something went wrong." }
            : t
        )
      );
    } catch {
      setTurns((prev) =>
        prev.map((t) =>
          t.id === id ? { ...t, pending: false, error: "Could not reach the server." } : t
        )
      );
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit(question);
    }
  }

  return (
    <div className="flex h-screen flex-col">
      <header className="border-b border-[var(--border)] px-6 py-4">
        <div className="mx-auto flex max-w-3xl items-center justify-between">
          <div>
            <h1 className="text-base font-semibold tracking-tight">Database Query Agent</h1>
            <p className="text-xs text-[var(--muted)]">
              Plain English in, real SQL out, read-only every time
            </p>
          </div>
          <span className="rounded-full border border-[var(--border)] px-2.5 py-1 text-[11px] text-[var(--muted)]">
            PostgreSQL
          </span>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto px-6">
        <div className="mx-auto flex max-w-3xl flex-col gap-6 py-8">
          {turns.length === 0 && (
            <div className="flex flex-col gap-4 pt-10">
              <p className="text-sm text-[var(--muted)]">
                Ask anything about the connected database. The schema is discovered at runtime, so
                no table names are hardcoded.
              </p>
              <div className="flex flex-col gap-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    onClick={() => submit(s)}
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-left text-sm transition hover:border-[var(--muted)]"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {turns.map((turn) => (
            <div key={turn.id} className="flex flex-col gap-3">
              <div className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-[var(--accent)] px-4 py-2.5 text-sm text-[var(--background)]">
                  {turn.question}
                </div>
              </div>

              {turn.pending && (
                <div className="flex items-center gap-1.5 px-1 text-[var(--muted)]">
                  <span className="dot text-lg leading-none">.</span>
                  <span className="dot text-lg leading-none [animation-delay:0.2s]">.</span>
                  <span className="dot text-lg leading-none [animation-delay:0.4s]">.</span>
                </div>
              )}

              {turn.error && (
                <div
                  className="max-w-[85%] rounded-2xl rounded-bl-sm border px-4 py-2.5 text-sm"
                  style={{
                    background: "var(--danger-bg)",
                    color: "var(--danger-fg)",
                    borderColor: "var(--danger-border)",
                  }}
                >
                  {turn.error}
                </div>
              )}

              {turn.answer && (
                <div className="flex max-w-[85%] flex-col gap-2">
                  <div className="rounded-2xl rounded-bl-sm border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap">
                    {turn.answer}
                  </div>
                  {turn.sql && (
                    <div>
                      <button
                        onClick={() => setOpenSql(openSql === turn.id ? null : turn.id)}
                        className="text-xs text-[var(--muted)] underline underline-offset-2 hover:text-[var(--foreground)]"
                      >
                        {openSql === turn.id ? "Hide SQL" : "Show SQL"}
                        {typeof turn.rowCount === "number" &&
                          ` · ${turn.rowCount} row${turn.rowCount === 1 ? "" : "s"}`}
                      </button>
                      {openSql === turn.id && (
                        <pre className="mt-2 overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--background)] p-3 font-mono text-xs text-[var(--muted)]">
                          {turn.sql}
                        </pre>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
          <div ref={endRef} />
        </div>
      </main>

      <footer className="border-t border-[var(--border)] px-6 py-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit(question);
          }}
          className="mx-auto flex max-w-3xl items-end gap-2"
        >
          <textarea
            ref={inputRef}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={onKeyDown}
            rows={1}
            placeholder="Ask a question about your data…"
            disabled={loading}
            className="max-h-40 flex-1 resize-none rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm outline-none transition focus:border-[var(--muted)] disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={loading || !question.trim()}
            className="rounded-xl bg-[var(--accent)] px-4 py-3 text-sm font-medium text-[var(--background)] transition disabled:opacity-30"
          >
            {loading ? "Asking…" : "Ask"}
          </button>
        </form>
        <p className="mx-auto mt-2 max-w-3xl text-[11px] text-[var(--muted)]">
          Every generated query is validated as a single read-only SELECT before it runs.
        </p>
      </footer>
    </div>
  );
}
