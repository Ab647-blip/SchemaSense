export function describeError(err: unknown): string {
  if (err instanceof Error) {
    if (err.message.includes("RESOURCE_EXHAUSTED") || err.message.includes('"code":429')) {
      return "Gemini rate limit reached. Wait a moment and ask again.";
    }
    if (err.message.includes("UNAVAILABLE") || err.message.includes('"code":503')) {
      return "Gemini is busy right now. Try again in a few seconds.";
    }
    if (err.message.includes("API key not valid") || err.message.includes('"code":401')) {
      return "Gemini rejected the API key. Check GEMINI_API_KEY.";
    }
    if (err.message.includes("is no longer available") || err.message.includes('"code":404')) {
      return "The configured Gemini model is unavailable. Update the model in src/lib/gemini.ts.";
    }
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "ECONNREFUSED" || code === "ENOTFOUND" || code === "ETIMEDOUT") {
      return "Could not reach the database. Check DATABASE_URL in your environment.";
    }
    if (code === "28P01") return "The database rejected those credentials.";
    if (code === "3D000") return "That database does not exist on the server.";
    if (code === "42501") return "The database role is not permitted to read that table.";
    if (err.message) return err.message;
    if (code) return `Database error ${code}.`;
    if (err.cause) return describeError(err.cause);
    return err.name || "Unexpected error.";
  }
  if (typeof err === "string" && err) return err;
  return "Unexpected error.";
}
