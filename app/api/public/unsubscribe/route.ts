import { unsubscribe } from "@/lib/unsubscribe";

export const runtime = "nodejs";

/** Called by our page, and by the Unsubscribe button in Gmail and others, which has no cookies and reads only the status. */
export async function POST(request: Request) {
  const done = await unsubscribe(new URL(request.url).searchParams.get("t") ?? "");
  return Response.json({ message: done ? "You’re unsubscribed." : "This link doesn’t work." }, { status: done ? 200 : 404 });
}
