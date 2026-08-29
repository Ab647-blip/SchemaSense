# Database Query Agent

## What this is

Most people who need answers from a database can't get them without help. The
data is sitting right there, but reaching it means knowing SQL, knowing which
tables exist, and knowing how they connect. So questions get passed to whoever
can write the query, and a five second answer takes two days.

This project removes that step. You point it at a PostgreSQL database and ask a
question the way you'd ask a colleague:

> "Which department has the highest average salary?"

And it answers:

> "The Engineering department has the highest average salary."

What makes this interesting is what it does **not** need. You don't describe your
database to it. You don't list your tables. You don't write a schema file or map
your columns. It connects to whatever database you give it and works out the
structure for itself, exactly the way a developer would when handed an unfamiliar
database: open it, look at what's inside, then write the query.

That is the whole idea. The same code works on a database of employees, a
database of hospital records, or a database of football scores. Nothing about any
specific database is written into it.

### How it thinks

When your question arrives, the agent goes through four steps:

**1. It looks around.** It asks Postgres what tables and columns exist, and turns
that into a plain description of the database.

**2. It writes SQL.** Your question and that description go to Google's Gemini
model, which writes a real SQL query using the actual table and column names it
just discovered.

**3. It checks the query before running it.** This is the part that matters. The
query is inspected first: is it a single `SELECT`? Does it try to hide a second
statement after a semicolon? Does it contain `DELETE`, `DROP`, `UPDATE`? If any
check fails, the query is rejected and never reaches the database. Nothing is
retried and nothing is quietly rewritten. You are told it was rejected.

**4. It explains the result.** The rows that come back go to Gemini one more
time, which turns `[{department: "Engineering", avg: 91500}]` into a sentence a
person can read.

### Why it can be trusted with a real database

The query is written by a language model, and a language model can be wrong or be
talked into something. So the app never assumes the query is safe. There are
three independent layers:

- **The validator** rejects anything that isn't a single read-only `SELECT`.
- **The transaction** runs as `READ ONLY`, so Postgres itself refuses any write,
  with a 15 second timeout so no query can hang.
- **The database role** should be one with `SELECT` permission and nothing else,
  so a write is impossible even if the first two layers somehow failed.

Each layer works on its own. Asking this agent to delete your data gets you an
explanation that it can only read — not an empty table.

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

### The files

| File | What it does |
| --- | --- |
| `src/app/page.tsx` | The chat page you interact with |
| `src/app/api/ask/route.ts` | The single API endpoint |
| `src/agent/orchestrator.ts` | Runs the five steps above in order |
| `src/agent/sqlValidator.ts` | Decides whether a query is safe to run |
| `src/lib/schema.ts` | Discovers the database structure |
| `src/lib/pg.ts` | Talks to Postgres, read-only |
| `src/lib/gemini.ts` | Talks to Gemini |
| `src/lib/errors.ts` | Turns raw errors into readable messages |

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

There is deliberately no ORM. An ORM makes you describe your tables in advance,
which is the exact opposite of what this project is for. There is also no agent
framework, no vector database and no embeddings — none of that is needed to
answer a question about a database, and leaving it out keeps the whole thing
small enough to read in one sitting.

---

## How to use it

### What you need first

- **Node.js 20 or newer**
- **A PostgreSQL database.** Any one will do — Supabase, Neon, Railway, or one
  running on your own machine.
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

If your password contains a `@`, write it as `%40`, or the address won't be read
correctly. If your database runs on your own machine without encryption, add a
third line: `PGSSL=disable`.

**3. Start it**

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and ask a question.

### Asking good questions

Anything you'd ask a person who could see your data:

- *"How many employees are in each department?"*
- *"What is the average order amount?"*
- *"Who is the highest paid employee and what do they earn?"*
- *"Which columns could be used to join these tables?"*

Under each answer there's a **Show SQL** link. It's worth clicking. You see the
exact query that ran and how many rows came back, so you can check the answer
rather than trusting it.

### Making it properly safe

The app works with an ordinary connection string, but before pointing it at
anything you care about, give it a database login that physically cannot write.
Run this in your database:

```sql
create role readonly_agent login password 'choose-a-password';
grant usage on schema public to readonly_agent;
grant select on all tables in schema public to readonly_agent;
alter default privileges in schema public grant select on tables to readonly_agent;
```

Then put that role's connection string in `READONLY_DATABASE_URL` in your
`.env.local`. The app uses it in preference to `DATABASE_URL` whenever it's set.

### Putting it online

Push your code to GitHub, then import the repository at
[vercel.com/new](https://vercel.com/new). Add `DATABASE_URL` and `GEMINI_API_KEY`
in the project's environment variables, and deploy.

If you're using Supabase, use the **pooler** connection string (port 6543) rather
than the direct one. Serverless functions open and close connections constantly,
and the pooler is built for that.

### Things worth knowing

- **The free Gemini tier allows 5 requests per minute.** Each question uses two
  of them — one to write the query, one to explain the result — so you get about
  two questions a minute before it asks you to wait.
- **There is no login.** Anyone who can open the page can query the database
  through it. Keep the URL to yourself, or put authentication in front of it.
- **Results are capped at 200 rows** before being summarised.
- **The first question after starting is slower.** It reads the schema once, then
  remembers it.
