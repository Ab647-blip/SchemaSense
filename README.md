# Database Query Agent

**Live demo:** [schemasense-gamma.vercel.app](https://schemasense-gamma.vercel.app/)
**Source:** [github.com/Ab647-blip/SchemaSense](https://github.com/Ab647-blip/SchemaSense)

## What this is

Most people who need answers from a database cannot get them on their own.
The data is sitting right there, but reaching it means writing SQL, knowing which
tables exist, and knowing how those tables connect. So the question gets passed
to a developer, waits in their queue, and an answer that takes five seconds to
compute takes two days to arrive.

This project removes that step. You point it at a PostgreSQL database and ask a
question in ordinary English:

> "Which department has the highest average salary?"

And it answers:

> "The Engineering department has the highest average salary."

The important part is what it does **not** need. You do not describe your
database to it. You do not list your tables. You do not write a schema file or
map your columns. It connects to whatever database you give it and works out the
structure for itself, the same way a developer would when handed an unfamiliar
database: open it, look at what is inside, then write the query.

The same code works on a database of employees, a database of hospital records,
or a database of football scores. No table name or column name is written
anywhere in the source.

### How it works, step by step

**1. It reads the schema.** It queries `information_schema.columns` to list every
table and column in the `public` schema, then formats that into a text
description like `Table: employees (id integer, name text, salary numeric)`.

**2. It writes SQL.** Your question and that schema description are sent to
Google's Gemini model, which returns one SQL query built from the actual table
and column names it just discovered.

**3. It checks the query before running it.** The query must start with `SELECT`
or `WITH`. It must contain no second statement hidden after a semicolon. It must
contain none of `INSERT`, `UPDATE`, `DELETE`, `DROP`, `ALTER`, `CREATE`,
`TRUNCATE`, `GRANT`, or `REVOKE`. If any check fails, the query is rejected, the
database is never contacted, and you are shown the reason. The app does not retry
and does not rewrite the query.

**4. It runs the query.** Execution happens inside a `BEGIN TRANSACTION READ
ONLY` block with a 15 second `statement_timeout`. Results are capped at 200 rows.

**5. It explains the result.** The rows are sent back to Gemini, which converts
`[{department: "Engineering", avg: 91500}]` into a sentence.

### Why it is safe to point at a real database

The SQL is written by a language model, and a language model can be wrong or be
argued into something. So the app never assumes the query is safe. Three
independent layers stop a write, and each one works even if the others fail:

| Layer | What it does | Status |
| --- | --- | --- |
| **The validator** | Rejects anything that is not a single read-only `SELECT` | Always on |
| **The transaction** | Runs as `READ ONLY`, so Postgres itself refuses writes | Always on |
| **The database role** | A login with `SELECT` permission and nothing else | Optional, see below |

The first two are always active. The third depends on which connection string you
supply, and the live demo above does not use it. Setup instructions are in
[Using a read-only role](#using-a-read-only-role).

This was tested directly. Asked to "delete every row from the employees table",
the agent produced a harmless `SELECT`, and the answer returned was that it can
only read from the database. A `DELETE` sent straight to the query runner was
refused by Postgres with `cannot execute DELETE in a read-only transaction`. No
rows were lost.

---

## Architecture

```
                 You, in a browser
                        |
                        |  "Which department pays the most?"
                        v
        +-------------------------------+
        |  Chat page (src/app/page.tsx) |
        +-------------------------------+
                        |
                        |  POST /api/ask
                        v
        +-------------------------------+
        |  API route (route.ts)         |
        +-------------------------------+
                        |
                        v
        +-------------------------------+
        |  Agent (orchestrator.ts)      |
        +-------------------------------+
                        |
      1. read schema    |
         ---------------+------------->  Postgres: information_schema
                        |                "employees (id, name, salary...)"
                        |
      2. write SQL      |
         ---------------+------------->  Gemini
                        |                "SELECT department, AVG(salary)..."
                        |
      3. validate       |
         ---------------+  single SELECT?  no extra statements?  no DROP?
                        |  rejected -> stop here and say so
                        |
      4. run it         |
         ---------------+------------->  Postgres, read-only transaction
                        |                [{department: "Engineering", ...}]
                        |
      5. explain        |
         ---------------+------------->  Gemini
                        |                "Engineering has the highest..."
                        v
                 Answer on screen
```

### What each file does

| File | Responsibility |
| --- | --- |
| `src/app/page.tsx` | The chat page: input box, message list, loading state |
| `src/app/api/ask/route.ts` | `POST /api/ask` — the only endpoint |
| `src/agent/orchestrator.ts` | Runs steps 1 to 5 in order |
| `src/agent/sqlValidator.ts` | `isSafeSelect()` — decides if a query may run |
| `src/lib/schema.ts` | `getSchemaDescription()` — reads `information_schema` |
| `src/lib/pg.ts` | Postgres connection pool and read-only query runner |
| `src/lib/gemini.ts` | Gemini client, with retries on rate limits |
| `src/lib/errors.ts` | Converts raw errors into readable messages |

---

## Built with

| | |
| --- | --- |
| **Language** | TypeScript |
| **Framework** | Next.js 16 (App Router) |
| **UI** | React 19, Tailwind CSS v4 |
| **Database** | PostgreSQL |
| **Database client** | `pg` — the raw Postgres driver, no ORM |
| **AI model** | Google Gemini (`gemini-3.6-flash`) via `@google/genai` |
| **Hosting** | Vercel |

There is no ORM, because an ORM requires you to describe your tables in advance,
which is the opposite of what this project does. There is no agent framework, no
vector database and no embeddings, because none of them are needed to answer a
question about a database.

---

## How to use it

### What you need first

- **Node.js 20 or newer**
- **A PostgreSQL database.** Supabase, Neon, Railway, or a local install all work.
- **A Gemini API key**, free from [aistudio.google.com/apikey](https://aistudio.google.com/apikey)

### Setting it up

**1. Get the code and install it**

```bash
git clone https://github.com/Ab647-blip/SchemaSense.git
cd SchemaSense
npm install
```

**2. Create your settings file**

Copy `.env.example` to `.env.local` and fill in two values:

```
DATABASE_URL=postgresql://user:password@host:5432/dbname
GEMINI_API_KEY=your-key-here
```

Two rules for `DATABASE_URL`:

- If your password contains `@`, write it as `%40`. Other characters needing the
  same treatment: `:` is `%3A`, `/` is `%2F`, `?` is `%3F`, `#` is `%23`.
- If your database runs locally without TLS, add a third line: `PGSSL=disable`.
  Hosted databases such as Supabase and Neon require TLS, so leave it out.

**3. Start it**

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and ask a question.

### Asking good questions

Anything you would ask a person who could see your data:

- *"How many employees are in each department?"*
- *"What is the average order amount?"*
- *"Who is the highest paid employee and what do they earn?"*
- *"Which columns could be used to join these tables?"*

Under each answer there is a **Show SQL** link. Click it to see the exact query
that ran and how many rows came back, so you can check the answer instead of
trusting it.

### Using a read-only role

The app runs with any connection string, but before pointing it at data you care
about, give it a database login that cannot write. Run this in your database as
an administrator:

```sql
create role readonly_agent login password 'choose-a-password';
grant usage on schema public to readonly_agent;
grant select on all tables in schema public to readonly_agent;
alter default privileges in schema public grant select on tables to readonly_agent;
```

Put that role's connection string in `READONLY_DATABASE_URL` in `.env.local`. The
app uses `READONLY_DATABASE_URL` whenever it is set, and falls back to
`DATABASE_URL` when it is not.

To confirm the role works: connect as `readonly_agent`, run a `SELECT` (it
should succeed), then run an `INSERT` (it should fail with a permissions error).

### Deploying to Vercel

1. Push the repository to GitHub.
2. Import it at [vercel.com/new](https://vercel.com/new). Next.js is detected
   automatically, so the build settings need no changes.
3. Add `DATABASE_URL` and `GEMINI_API_KEY` under Environment Variables before
   deploying.

If you use Supabase, use the **pooler** connection string on port 6543, not the
direct connection on port 5432. Serverless functions open and close connections
on every request, and the direct connection will run out of slots.

### Limits to be aware of

- **Gemini's free tier allows 5 requests per minute.** Each question uses two of
  them, one to write the query and one to explain the result, so roughly two
  questions per minute. Beyond that the app shows "Gemini rate limit reached".
- **There is no login.** Anyone who opens the page can query the connected
  database through it. This includes the live demo. Keep the URL private or put
  authentication in front of it.
- **Results are capped at 200 rows** before being sent to Gemini for summarising.
- **The first question after a restart is slower**, because the schema is read
  once and then cached in memory for that server instance.
- **Only the `public` schema is read.** Tables in other schemas are invisible to
  the agent.
- **No conversation memory.** Each question is answered on its own; follow-ups
  like "and what about Sales?" will not work.
