# Database Query Agent

Connect any PostgreSQL database, ask a question in plain English, get a plain
English answer. The agent discovers the schema itself, writes the SQL, checks
that the SQL is safe, runs it through a read-only role, and explains the result.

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
  4. Execute the query using a READ-ONLY Postgres role
  5. Send the query result back to Gemini
  6. Gemini converts the result into a plain-English answer
     |
     v
Answer returned to Chat UI
```

## Setup

### 1. Create a read-only database role

Run this in your database's SQL console using an admin connection:

```sql
create role readonly_agent login password 'choose-a-password';
grant usage on schema public to readonly_agent;
grant select on all tables in schema public to readonly_agent;
alter default privileges in schema public grant select on tables to readonly_agent;
```

Verify it: connecting as `readonly_agent`, a `SELECT` should succeed and an
`INSERT` should fail with a permissions error.

### 2. Environment variables

Copy `.env.example` to `.env.local` and fill in:

| Variable | Purpose |
| --- | --- |
| `READONLY_DATABASE_URL` | Connection string for the `readonly_agent` role. All agent-generated SQL runs here. |
| `GEMINI_API_KEY` | Google Gemini API key, used for SQL generation and the final answer. |

The app throws if `READONLY_DATABASE_URL` is missing. It never falls back to an
admin connection string.

Set `PGSSL=disable` if your database does not use TLS (e.g. a local Postgres).

### 3. Run it

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Deploying to Vercel

Push the repo, import it in Vercel, and set `READONLY_DATABASE_URL` and
`GEMINI_API_KEY` as environment variables in the project settings.

## Example questions

| Question | Expected answer |
| --- | --- |
| How many rows are in each table? | A sentence listing each table with its row count. |
| Which customers placed the most orders last month? | A short list of names with their order counts. |
| What is the average order value? | A single figure, stated in one sentence. |

The exact answers depend entirely on the schema of the database you connect.

## Safety

- Every generated query passes `isSafeSelect()` before execution. It must be a
  single `SELECT` (or `WITH ... SELECT`), with no stacked statements and no
  write keywords.
- A rejected query is surfaced to the user. Nothing is executed, retried, or
  rewritten.
- Queries execute inside a `begin transaction read only` block, on top of a role
  that only holds `SELECT` grants.

## Project structure

```
src/
  app/
    page.tsx              chat UI
    api/ask/route.ts      the only API route
  lib/
    pg.ts                 read-only pg pool and query runner
    schema.ts             getSchemaDescription() via information_schema
    gemini.ts             Gemini client
  agent/
    orchestrator.ts       question -> sql -> validate -> execute -> answer
    sqlValidator.ts       single-SELECT check
```
