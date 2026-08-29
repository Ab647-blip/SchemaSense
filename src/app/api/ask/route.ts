import { NextResponse } from "next/server";
import { answerQuestion } from "@/agent/orchestrator";
import { describeError } from "@/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  const question = (body as { question?: unknown })?.question;
  if (typeof question !== "string" || question.trim().length === 0) {
    return NextResponse.json({ error: "A non-empty 'question' is required." }, { status: 400 });
  }

  try {
    const result = await answerQuestion(question.trim());
    return NextResponse.json(result);
  } catch (err) {
    console.error("/api/ask failed", err);
    return NextResponse.json({ error: describeError(err) }, { status: 500 });
  }
}
