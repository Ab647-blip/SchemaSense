# Agentic Data Assistant — Project & Build Prompt (Consolidated)

**One document. Everything needed: what it is, how it's structured, and the exact prompt to give an AI coding agent to build it — scoped for speed, not scale.**

---

## 0. Scope Decision — Read This First

You are short on time. This document deliberately cuts the project down to the **smallest version that still proves all four required concepts**: data retrieval, query generation, pipeline orchestration, and RAG. Anything not needed to prove those four things has been removed or marked optional.

**Cut from the earlier version, and why:**
- ❌ Conversation memory / multi-turn context table — nice-to-have, not required to prove the core concepts. Marked as an optional stretch goal at the very end, only if time remains.
- ❌ Separate ingestion API route — replaced with a single one-time script, run once, not a maintained feature.
- ❌ Elaborate error-handling matrix — reduced to the minimum needed so a demo doesn't crash.
- ❌ Multi-day phased rollout — collapsed into a single linear build sequence meant to be completed in one to two focused sessions.

**What stays, because it's the actual point of the project:**
- ✅ One SQL tool (data retrieval + query generation, against your existing Supabase DB)
- ✅ One RAG tool (embeddings + pgvector retrieval)
- ✅ One orchestrator (pipeline orchestration — Gemini decides which tool to call)
- ✅ One simple chat UI

---

## 1. Project Description

A natural-language assistant that answers questions using two sources of truth:
1. **Structured data** — your existing Supabase Postgres database (queried via dynamically generated SQL).
2. **Unstructured reference text** — a handful of small documents, embedded and searched via pgvector (RAG).

A user types a question. An agent (Gemini function calling) decides which source to use, retrieves the answer, and responds in plain English.

**Why this is enough to demonstrate the four required concepts:**
| Concept | Where it lives |
|---|---|
| Data retrieval | SQL tool reads real rows from your existing Supabase tables |
| Query generation | The agent writes the SQL itself at runtime, not hardcoded |
| Pipeline orchestration | The orchestrator's decide → execute → synthesize loop, visible and logged |
| RAG | Embedding + pgvector similarity search over seed documents |

---

## 2. Architecture

```
User (browser)
     |
     v
Chat UI (single Next.js page)
     |
     v
POST /api/ask
     |
     v
Orchestrator (decide -> execute tool -> synthesize answer)
     |
     |---- SQL Tool -----> existing Supabase Postgres (read-only role, SELECT only)
     |
     |---- RAG Tool -----> embeddings table (pgvector) in the SAME Supabase DB
     |
     v
Natural-language answer returned to Chat UI
```

One database. No new infrastructure. No new hosting decisions beyond what you'd already use for a Next.js app.

---

## 3. Project Structure (minimum viable)

```
agentic-data-assistant/
├── PROJECT.md                    # this file
├── .env.local                    # existing Supabase vars go here + GEMINI_API_KEY
├── .env.example
│
├── src/
│   ├── app/
│   │   ├── page.tsx               # chat UI (single file, no component splitting needed)
│   │   └── api/ask/route.ts       # the only API route
│   │
│   ├── lib/
│   │   ├── pg.ts                  # read-only pg client for the SQL tool
│   │   ├── gemini.ts              # Gemini client
│   │   └── embeddings.ts          # embed() helper, used by ingest script and RAG tool
│   │
│   └── agent/
│       ├── orchestrator.ts        # decide -> execute -> synthesize
│       ├── sqlTool.ts
│       ├── ragTool.ts
│       └── toolDefinitions.ts     # Gemini function-calling schemas
│
├── scripts/
│   └── ingest.ts                  # run once: chunk + embed seed docs into pgvector
│
└── data/seed-docs/                # 2-3 short text files, enough to demo RAG
```

**Database additions (only one new table needed for the core version):**
```sql
create extension if not exists vector;

create table embeddings (
  id uuid primary key default gen_random_uuid(),
  content text not null,
  embedding vector(768) not null,
  source text not null
);
```

That's it. No `conversations` table for the core build — add it later only if time allows (see Section 7).

---

## 4. Build Sequence (single linear pass, no multi-day phases)

Each step states exactly what to do and what "done" looks like. Work top to bottom in one sitting where possible.

1. **Scaffold** — `npx create-next-app@latest` (TypeScript, App Router, Tailwind). Confirm your existing Supabase env var names (`DATABASE_URL`, etc. — from your other project) and add `GEMINI_API_KEY` to `.env.local`.
   *Done when:* `npm run dev` runs with no errors.

2. **Connect to existing DB** — Install `pg` and the Gemini SDK. Write `src/lib/pg.ts` using a **read-only** connection (create a read-only role in the Supabase SQL editor first: `create role readonly_agent login password '...'; grant select on all tables in schema public to readonly_agent;`).
   *Done when:* a quick script runs `SELECT 1` successfully.

3. **Enable pgvector + create the `embeddings` table** — run the SQL from Section 3 in the Supabase SQL editor.
   *Done when:* the table exists and accepts a manual test insert.

4. **Write `embeddings.ts` and `ingest.ts`** — a function that embeds a string via Gemini, and a script that reads `data/seed-docs/`, splits each file into a couple of chunks, embeds them, and inserts into `embeddings`.
   *Done when:* running the script once populates the table with a non-zero row count.

5. **Write `sqlTool.ts`** — takes a SQL string, rejects anything not starting with `SELECT`, executes via the read-only client, returns rows.
   *Done when:* manually calling it with `SELECT count(*) FROM <a real table>` returns a result, and calling it with a `DROP` or `DELETE` is rejected.

6. **Write `ragTool.ts`** — embeds the incoming query, runs a pgvector cosine-similarity query (`ORDER BY embedding <=> $1 LIMIT 3`), returns top chunks.
   *Done when:* asking it something that matches a seed document returns the right chunk.

7. **Write `toolDefinitions.ts` and `orchestrator.ts`** — define both tools in Gemini's function-calling schema, then write the loop: send question + tools to Gemini → if it calls a tool, execute it and send the result back → get final answer.
   *Done when:* one SQL-type question and one RAG-type question both produce correct, tool-grounded answers — verify by logging which tool was called each time.

8. **Wire `/api/ask/route.ts`** — POST endpoint that calls the orchestrator and returns `{ answer }`.
   *Done when:* `curl`/Postman round-trips a question successfully.

9. **Build `page.tsx`** — a single-file chat UI: input box, message list, loading state, calls `/api/ask` on submit.
   *Done when:* you can hold a short conversation in the browser.

10. **Deploy to Vercel** — push to GitHub, connect repo, set env vars (including the read-only DB URL and `GEMINI_API_KEY`).
    *Done when:* the live URL behaves the same as local.

11. **Write a short README** — what it does, the architecture diagram from Section 2, setup steps, 2 example questions.
    *Done when:* someone else could clone and run it from the README alone.

That's the entire core build — 11 steps, no separate "phases," meant to be done as fast as your Gemini API responses and your own review time allow.

---

## 5. Agent Build Prompt (paste this into Claude Code)

```
You are acting as a senior full-stack engineer building a small, time-boxed
project called the "Agentic Data Assistant." I am short on time — this must
be built as the SMALLEST working version that still proves four things:
data retrieval, query generation, pipeline orchestration, and RAG. Do not
add features, abstractions, or polish beyond what's needed to prove those
four things. If you're about to build something "nice to have," stop and
ask me first instead of assuming I want it.

PROJECT SUMMARY
A user asks a plain-English question. An agent (Gemini function calling)
decides whether to (a) query my existing Postgres database via dynamically
generated SQL, or (b) semantically search a small set of embedded documents
via pgvector (RAG), then answers in natural language.

EXISTING INFRASTRUCTURE — DO NOT RECREATE
I already have a Supabase Postgres database with its connection details
saved as environment variables from a separate prior project. Before writing
any connection code:
  - Ask me to confirm the exact existing environment variable names.
  - Never invent credentials or create a new database.
  - Treat all EXISTING tables as read-only — never modify or drop them.
  - The only new thing you may add to this database is a single `embeddings`
    table (with the pgvector extension enabled), as defined in PROJECT.md.

TECH STACK — FIXED, DO NOT SUBSTITUTE
  - Next.js (App Router) + TypeScript, Tailwind for a bare-minimum UI
  - Raw `pg` client for the SQL tool (not Prisma — we don't have time to
    model a schema we didn't design; Prisma is not needed for this scope)
  - Google Gemini API for both reasoning (function calling) and embeddings
  - Vercel for deployment
  - No LangChain, LangGraph, CrewAI, or any other agent framework. Write the
    orchestrator loop by hand using the native Gemini SDK — it is only a
    few dozen lines and a framework would cost more time than it saves here.

SCOPE — BUILD ONLY THIS, IN THIS ORDER
Follow the 11-step build sequence in PROJECT.md exactly, in order, without
skipping ahead or adding steps. Do not build conversation memory, multi-file
component splitting, elaborate error handling, or any feature not listed in
those 11 steps. If something in the 11 steps is ambiguous, ask me — do not
guess and do not gold-plate.

WORKING STYLE (apply to every file and every commit)
  - Code should read like a competent engineer wrote it quickly but
    carefully — clear names, no dead code, no unused scaffolding left from
    create-next-app.
  - Every file gets a 1-2 line comment at the top stating its responsibility.
    Every non-trivial function gets a short comment explaining WHY it exists,
    not a line-by-line narration. No filler comments.
  - After each of the 11 steps, actually run it and show me the real output
    before moving to the next step. Do not claim something works without
    showing the result.
  - Commit after each step (not each file, not one giant commit for
    everything). Commit messages must read like a real engineer wrote them
    quickly at the end of a task: lowercase or sentence case, imperative,
    specific to what changed. Examples of GOOD messages:
      "connect read-only pg client to existing supabase db"
      "add embeddings table and enable pgvector"
      "write sql tool with select-only validation"
      "wire orchestrator to call sql and rag tools via gemini function calling"
    Examples of BAD messages (never use): "update code", "fixes", "wip",
    "implement comprehensive solution", anything mentioning AI or "as
    requested." Never bundle unrelated changes into one commit.
  - Never let the SQL tool execute anything other than a single SELECT
    statement, and always use the read-only database role for it, never the
    full-access connection string.
  - If you're unsure whether something is in scope, assume it is NOT — ask
    before adding it. Speed and a working demo beat completeness here.

Confirm you've read this, ask me for the existing Supabase env var names,
then wait for me to say "go" before writing any code. Work through the 11
steps from PROJECT.md one at a time, showing real output at each step.
```

---

## 6. Definition of Done (core scope only)

- [ ] Existing Supabase data untouched — only the new `embeddings` table was added.
- [ ] SQL tool only ever runs `SELECT`, via a read-only role.
- [ ] A RAG-type question returns an answer grounded in an actual retrieved chunk.
- [ ] A SQL-type question returns an answer grounded in an actual executed query.
- [ ] Chat UI works end-to-end in a browser.
- [ ] Deployed on Vercel, behaves the same as local.
- [ ] README explains setup and includes the architecture diagram.
- [ ] Git log reads as a short, believable, human sequence of commits (roughly 8-11 commits, matching the 11 steps).

---

## 7. Optional Stretch Goals (only if core is done early — do not start these first)

1. Conversation memory (a `conversations` table + session-based context) — adds multi-turn coherence, not required to prove the four core concepts.
2. A short demo recording (60 seconds) showing both tool paths triggering correctly.
3. Tailoring the README's framing toward a specific application/use case you're targeting.

Do not touch this section until every item in Section 6 is checked off.
