export function describeError(err: unknown): string {
  if (err instanceof Error) {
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
