# Database Query Agent — Project & Build Prompt (Consolidated)

**One document. Everything needed: what it is, how it works, how it's structured, and the exact prompt to give an AI coding agent to build it — scoped for speed.**

---

## 1. Project Description

A tool that connects to **any** PostgreSQL database and lets you ask questions about it in plain English.

You don't write SQL. You don't tell it what tables exist. You just point it at a database connection string, ask a question like *"how many orders were placed last month"*, and it:
1. Looks at the database itself to figure out what tables and columns exist.
2. Writes the actual SQL query needed to answer your question.
3. Safely runs that query (read-only, so nothing can be changed or deleted).
4. Turns the raw result back into a plain-English answer.

This is deliberately a **single-purpose, focused project** — no documents, no embeddings, no vector search. Just: connect a database, ask in English, get an answer in English. Simpler to build, simpler to explain, faster to finish.

---

## 2. How It Works (plain English walkthrough)

**Step 1 — You connect a database.**
You provide one Postgres connection string. It can be any database — not tied to any specific app or schema.

**Step 2 — The agent discovers the schema on its own.**
Before answering anything, the app queries Postgres's built-in `information_schema` to list every table and column that exists. No human tells it this in advance — it looks it up itself, the way a person would open a new database and check what's inside before writing a query.

**Step 3 — You ask a question in plain English.**
Example: *"How many employees joined this year?"*

**Step 4 — The AI decides how to answer and writes SQL.**
Your question, plus the schema discovered in Step 2, is sent to the Gemini model. It writes a real SQL query, using the actual table and column names it just discovered — not a query you pre-wrote.

**Step 5 — The query is checked before running.**
The generated SQL is inspected: does it start with `SELECT`? Does it try to sneak in extra statements? If it fails either check, it's rejected before it ever touches the database.

**Step 6 — The query runs with limited power.**
It executes using a database login that can only read data — never write, update, or delete, no matter what the query says.

**Step 7 — The real result comes back.**
Postgres returns actual rows, e.g. `{ count: 47 }` — real data, not something the AI guessed.

**Step 8 — The AI turns the result into a sentence.**
The raw result is sent back to Gemini, which responds: *"47 employees joined this year."*

**Step 9 — You see the answer.**
It's returned through the API and shown in a simple chat interface.

**One-sentence summary:** You ask → the agent figures out the database structure and writes the right query itself → it safely retrieves the real answer → it explains it back to you in plain English.

---

## 3. Concepts Used

| # | Concept | What it means here |
|---|---|---|
| 1 | **Schema Introspection** | The app discovers table/column names itself via `information_schema`, instead of being told in advance. |
| 2 | **Text-to-SQL / Query Generation** | The AI writes a new SQL query for every question, based on the real schema and the real question — not a hardcoded query. |
| 3 | **Function Calling / Structured Output** | The AI is asked to return its SQL in a structured, predictable format so the app can reliably extract and run it. |
| 4 | **Query Validation / Safety** | Every generated query is checked to ensure it's a single `SELECT` statement before it's allowed to run. |
| 5 | **Read-only Database Access (Least Privilege)** | The query executes using a database role that can only read data, so nothing can be damaged even if something goes wrong. |
| 6 | **Data Retrieval** | Real rows are pulled from a live database — not simulated or invented. |
| 7 | **API Design** | A single backend endpoint (`/api/ask`) ties the whole flow together: receive question, run the process, return the answer. |

---

## 4. Architecture

```
User (browser)
     |
     v
Chat UI (single page — input box + message list)
     |
     v
POST /api/ask
     |
     v
Agent Logic
  1. Load schema description (via information_schema — cached after first load)
  2. Send question + schema to Gemini, ask it to generate a SQL query
  3. Validate the returned SQL (must be a single SELECT statement)
  4. Execute the query using a READ-ONLY Postgres role
  5. Send the query result back to Gemini
  6. Gemini converts the result into a plain-English answer
     |
     v
Answer returned to Chat UI
```

One database. One new capability. No additional infrastructure beyond a Postgres connection and a Gemini API key.

---

## 5. Project Structure

```
db-query-agent/
├── PROJECT.md                    # this file
├── .env.local                    # DATABASE_URL (read-only role) + GEMINI_API_KEY
├── .env.example
│
├── src/
│   ├── app/
│   │   ├── page.tsx               # single-file chat UI
│   │   └── api/ask/route.ts       # the only API route
│   │
│   ├── lib/
│   │   ├── pg.ts                  # read-only pg client
│   │   ├── gemini.ts              # Gemini client
│   │   └── schema.ts              # getSchemaDescription() — introspection query + formatting
│   │
│   └── agent/
│       ├── orchestrator.ts        # question -> generate SQL -> validate -> execute -> answer
│       └── sqlValidator.ts        # SELECT-only check, single-statement check
│
└── README.md
```

No `agent/tools/` folder, no `data/seed-docs/`, no `scripts/ingest.ts`, no embeddings table — all removed since there's no document/RAG component in this version.

---

## 6. Build Sequence (single linear pass)

Each step states exactly what to do and what "done" looks like.

1. **Scaffold** — `npx create-next-app@latest` (TypeScript, App Router, Tailwind). Add `.env.local` with `DATABASE_URL` (your read-only connection string) and `GEMINI_API_KEY`.
   *Done when:* `npm run dev` runs with no errors.

2. **Create a read-only database role** — In your Postgres database's SQL console, run:
   ```sql
   create role readonly_agent login password 'choose-a-password';
   grant usage on schema public to readonly_agent;
   grant select on all tables in schema public to readonly_agent;
   alter default privileges in schema public grant select on tables to readonly_agent;
   ```
   Use this role's connection string as `DATABASE_URL` for the app — not your main admin connection string.
   *Done when:* you can connect using this role and run a `SELECT`, but an `INSERT` or `DELETE` attempt fails with a permissions error.

3. **Write `src/lib/pg.ts`** — a Postgres client (using the `pg` package) configured with the read-only connection string.
   *Done when:* a quick test script runs `SELECT 1` successfully.

4. **Write `src/lib/schema.ts`** — a function `getSchemaDescription()` that runs a query against `information_schema.columns` (filtered to `table_schema = 'public'`), and formats the result into a readable text block, e.g.:
   ```
   Table: employees (id, name, department, salary, hire_date)
   Table: orders (id, customer_id, amount, order_date)
   ```
   *Done when:* calling this function against your real database returns an accurate, correctly formatted list of your actual tables and columns.

5. **Write `src/lib/gemini.ts`** — initializes the Gemini client using `GEMINI_API_KEY`.
   *Done when:* a simple test call to Gemini returns a response.

6. **Write `src/agent/sqlValidator.ts`** — a function `isSafeSelect(sql: string)` that returns true only if the string, trimmed, starts with `SELECT` (case-insensitive) and contains no semicolon followed by additional content (blocking stacked statements).
   *Done when:* it correctly accepts a plain `SELECT ...` query and correctly rejects `DELETE ...`, `DROP ...`, and `SELECT ...; DROP ...`.

7. **Write `src/agent/orchestrator.ts`** — the core function `answerQuestion(question: string)`:
   - Loads the schema description (Step 4).
   - Sends a prompt to Gemini containing the schema and the question, instructing it to respond with ONLY a single SQL query (no explanation, no markdown formatting).
   - Validates the returned SQL using `isSafeSelect()` — if it fails, return a clear error message instead of executing anything.
   - Executes the query using the read-only client (Step 3).
   - Sends the question + the query result back to Gemini, asking it to answer the original question in plain English based on that result.
   - Returns the final plain-English answer.
   *Done when:* calling this function with a real question about your real database returns a correct, natural-language answer — verify by logging the generated SQL and the raw result alongside the final answer.

8. **Wire `src/app/api/ask/route.ts`** — a POST endpoint that reads `{ question }` from the request body, calls `answerQuestion()`, and returns `{ answer }`. Handle the case of a missing/empty question with a clear 400 response.
   *Done when:* `curl -X POST /api/ask -d '{"question":"..."}'` returns a correct JSON response.

9. **Build `src/app/page.tsx`** — a single-file chat UI: a text input, a submit button, a list of question/answer pairs, and a loading state while waiting for a response.
   *Done when:* you can ask multiple questions in the browser and see correct answers appear.

10. **Deploy** — push to GitHub, connect the repo to Vercel, set `DATABASE_URL` and `GEMINI_API_KEY` as environment variables there.
    *Done when:* the live URL behaves identically to your local version.

11. **Write the README** — project description, the architecture diagram from Section 4, setup steps (env vars, read-only role creation SQL), and 2–3 example questions with their expected type of answer.
    *Done when:* someone unfamiliar with the project could clone it and get it running using only the README.

---

## 7. Agent Build Prompt (paste this into Claude Code)

```
You are acting as a senior backend engineer building a small, time-boxed
project called the "Database Query Agent." I am short on time — build the
SMALLEST working version that still does exactly this: connect to any
PostgreSQL database, discover its schema automatically, accept a plain
English question, generate the correct SQL for it, run that SQL safely, and
return a plain English answer. Do not add anything beyond this. No
documents, no embeddings, no vector search, no RAG, no conversation memory,
no user accounts. If you think of something "nice to have," stop and ask
me before adding it — assume anything not explicitly listed below is out
of scope.

WHAT TO BUILD
1. A function that inspects the connected Postgres database's schema via
   information_schema and formats it into a readable text description.
2. A function that sends a user's plain-English question plus that schema
   description to the Gemini API and gets back a single SQL query.
3. A validator that rejects anything that isn't a single, safe SELECT
   statement.
4. A function that executes the validated query using a READ-ONLY database
   role (I will provide this connection string — never use a full-access
   admin connection string for running agent-generated queries).
5. A function that sends the query's result back to Gemini and gets back a
   plain-English answer to the original question.
6. One API route (POST /api/ask) tying steps 1-5 together.
7. One simple chat page (input box, message list, loading state) that calls
   that route.

EXISTING INFRASTRUCTURE
I will provide a Postgres connection string for a READ-ONLY database role
and a Gemini API key as environment variables. Do not invent credentials,
do not assume specific table or column names — everything must come from
runtime schema introspection, so this works against ANY Postgres database,
not a specific one I've used before.

TECH STACK — FIXED, DO NOT SUBSTITUTE OR ADD TO
  - Next.js (App Router) + TypeScript, Tailwind for the bare-minimum UI
  - Raw `pg` package for the database client (no ORM — we don't want to
    model a schema in advance, since the whole point is dynamic discovery)
  - Google Gemini API for both SQL generation and final answer generation
  - Vercel for deployment
  - No LangChain or any agent framework. No vector database. No embeddings
    library. This project has no RAG component — do not add one.

SAFETY RULES (non-negotiable)
  - The generated SQL must be validated as a single SELECT statement before
    execution, every single time, with no exceptions.
  - Always use the read-only connection string for executing agent-generated
    queries.
  - If the validator rejects a query, return a clear message and do not
    attempt to execute anything, retry silently, or "fix" the query
    yourself — surface the rejection.

WORKING STYLE
  - Every file starts with a short comment describing its one responsibility.
  - Every non-trivial function has a short comment explaining why it exists,
    not a line-by-line narration. No filler comments.
  - After each of the 11 build steps (see PROJECT.md Section 6), actually
    run it and show me real output before moving to the next step. Do not
    claim something works without showing the result.
  - Commit after each step, not after each file and not as one giant dump.
    Write commit messages the way an engineer would type them quickly at
    the end of a task — lowercase or sentence case, imperative, specific.
    Good examples:
      "add read-only pg client"
      "add schema introspection via information_schema"
      "generate sql from question using gemini"
      "validate generated sql is select-only before execution"
      "wire /api/ask route"
      "build single-page chat ui"
    Bad examples (never use): "update code", "fixes", "wip", "implement
    comprehensive solution," anything mentioning AI or "as requested."
    Never bundle unrelated changes into one commit.
  - If anything in these instructions is ambiguous, ask me before guessing.

Confirm you've understood this, ask me for the read-only DATABASE_URL and
GEMINI_API_KEY variable names I'll be using, then wait for me to say "go"
before writing any code. Work through the 11 steps in PROJECT.md Section 6
one at a time, in order, showing real output at each step.
```

---

## 8. Definition of Done

- [ ] Works against any Postgres database provided via connection string — no hardcoded table/column names anywhere in the code.
- [ ] Schema is discovered automatically via `information_schema`, not manually typed in.
- [ ] The agent only ever executes a single `SELECT` statement, validated before every execution.
- [ ] Execution always uses the read-only database role, never an admin connection string.
- [ ] Asking a real question about the connected database returns a correct, natural-language answer.
- [ ] Chat UI works end-to-end in a browser.
- [ ] Deployed on Vercel, behaves the same as local.
- [ ] README explains setup, includes the architecture diagram, and lists example questions.
- [ ] Git log reads as a short, believable, human sequence of commits (roughly 8–11 commits, matching the build steps).

---

## 9. Explicitly Out of Scope (do not build, even if it seems easy to add)

- Document search / RAG / embeddings / vector database
- Conversation memory across multiple questions
- User authentication or multi-user support
- Support for write operations (INSERT/UPDATE/DELETE) of any kind
- Any agent framework (LangChain, LangGraph, CrewAI, etc.)
- Any database other than PostgreSQL

If you finish early and want to extend the project, RAG/documents can be added later as a genuinely separate second project, not bolted onto this one.
