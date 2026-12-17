import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { waitlistSchema } from "@/validations/waitlist";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await request.json().catch(() => undefined);
  if (body === undefined)
    return Response.json(
      { message: "Send a valid JSON body." },
      { status: 400 },
    );
  const result = waitlistSchema.safeParse(body);
  if (!result.success)
    return Response.json(
      { errors: z.flattenError(result.error) },
      { status: 422 },
    );

  // A repeated signup should be safe without exposing or overwriting an earlier entry.
  await prisma.waitlistEntry.createMany({
    data: result.data,
    skipDuplicates: true,
  });
  return Response.json({ message: "You're on the Majemu waitlist." });
}
