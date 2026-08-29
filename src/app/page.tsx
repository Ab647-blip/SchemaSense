"use client";

import { useState } from "react";

type Turn = {
  question: string;
  answer: string;
  sql?: string;
  error?: boolean;
};

export default function Home() {
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [loading, setLoading] = useState(false);

  async function ask(e: React.FormEvent) {
    e.preventDefault();
    const q = question.trim();
    if (!q || loading) return;

    setQuestion("");
    setLoading(true);

    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q }),
      });
      const data = await res.json();
      setTurns((prev) => [
        ...prev,
        res.ok
          ? { question: q, answer: data.answer, sql: data.sql }
          : { question: q, answer: data.error ?? "Something went wrong.", error: true },
      ]);
    } catch {
      setTurns((prev) => [
        ...prev,
        { question: q, answer: "Could not reach the server.", error: true },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-6 p-6">
      <header>
        <h1 className="text-xl font-semibold">Database Query Agent</h1>
        <p className="text-sm text-gray-500">
          Ask a question about the connected Postgres database.
        </p>
      </header>

      <div className="flex flex-1 flex-col gap-4">
        {turns.length === 0 && !loading && (
          <p className="text-sm text-gray-400">
            Try something like &ldquo;how many rows are in each table?&rdquo;
          </p>
        )}

        {turns.map((turn, i) => (
          <div key={i} className="flex flex-col gap-2">
            <div className="self-end rounded-lg bg-gray-900 px-3 py-2 text-sm text-white">
              {turn.question}
            </div>
            <div
              className={`self-start rounded-lg px-3 py-2 text-sm ${
                turn.error ? "bg-red-50 text-red-700" : "bg-gray-100 text-gray-900"
              }`}
            >
              {turn.answer}
              {turn.sql && (
                <pre className="mt-2 overflow-x-auto rounded bg-white p-2 text-xs text-gray-600">
                  {turn.sql}
                </pre>
              )}
            </div>
          </div>
        ))}

        {loading && <div className="self-start text-sm text-gray-400">Thinking…</div>}
      </div>

      <form onSubmit={ask} className="flex gap-2">
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask a question…"
          disabled={loading}
          className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-gray-900 disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="rounded-lg bg-gray-900 px-4 py-2 text-sm text-white disabled:opacity-40"
        >
          Ask
        </button>
      </form>
    </main>
  );
}
