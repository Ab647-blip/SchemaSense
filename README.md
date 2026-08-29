# Database Query Agent

Connect any PostgreSQL database, ask a question in plain English, get a plain
English answer. The agent discovers the schema itself, writes the SQL, checks
that the SQL is safe, runs it, and explains the result.

No hardcoded table or column names — everything comes from runtime schema
introspection, so it works against any Postgres database.

## Architecture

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
Agent logic
  1. Load schema description via information_schema (cached after first load)
  2. Send question + schema to Gemini, ask for a SQL query
  3. Validate the returned SQL (single SELECT, no stacked statements)
  4. Execute inside a read-only transaction
  5. Send the query result back to Gemini
  6. Gemini converts the result into a plain-English answer
     |
     v
Answer returned to Chat UI
```

## Setup

Copy `.env.example` to `.env.local` and fill in:

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | yes | Postgres connection string. |
| `READONLY_DATABASE_URL` | no | Preferred over `DATABASE_URL` when set. Use a read-only role here in production. |
| `GEMINI_API_KEY` | yes | Google Gemini API key, used for SQL generation and the final answer. |
| `PGSSL` | no | Set to `disable` for a local Postgres with no TLS. |

Then:

```bash
npm install
npm run dev
```

Open http://localhost:3000.

### Recommended: a read-only role

The validator and the read-only transaction both block writes, but the strongest
guarantee is a database role that cannot write in the first place:

```sql
create role readonly_agent login password 'choose-a-password';
grant usage on schema public to readonly_agent;
grant select on all tables in schema public to readonly_agent;
alter default privileges in schema public grant select on tables to readonly_agent;
```

Put that role's connection string in `READONLY_DATABASE_URL`.

## Deploying to Vercel

Push the repo, import it in Vercel, and set `DATABASE_URL` (or
`READONLY_DATABASE_URL`) and `GEMINI_API_KEY` in the project's environment
variables. The `/api/ask` route runs on the Node.js runtime because `pg`
requires TCP sockets.

## Example questions

| Question | Expected answer |
| --- | --- |
| What tables exist and how many rows does each have? | A sentence listing each table with its row count. |
| Which customers placed the most orders last month? | A short list of names with their order counts. |
| What is the average order value? | A single figure, stated in one sentence. |

The exact answers depend entirely on the schema of the database you connect.

## Safety

- Every generated query passes `isSafeSelect()` before execution. It must be a
  single `SELECT` (or `WITH ... SELECT`), with no stacked statements and no
  write keywords.
- A rejected query is surfaced to the user. Nothing is executed, retried, or
  rewritten.
- Queries run inside `begin transaction read only` with a 15 second
  `statement_timeout`.
- Results are capped at 200 rows before being sent back to the model.

## Model

Uses `gemini-3.6-flash` for both SQL generation and answer generation, via
`@google/genai`.

## Project structure

```
src/
  app/
    page.tsx              chat UI
    layout.tsx            shell, fonts, metadata
    api/ask/route.ts      the only API route
  lib/
    pg.ts                 pg pool and read-only query runner
    schema.ts             getSchemaDescription() via information_schema
    gemini.ts             Gemini client
  agent/
    orchestrator.ts       question -> sql -> validate -> execute -> answer
    sqlValidator.ts       single-SELECT check
```
