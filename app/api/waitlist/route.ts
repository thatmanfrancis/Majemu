import { z } from "zod";
import { joinWaitlist, sendWaitlistEmail } from "@/lib/waitlist";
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

  const { id, position, already } = await joinWaitlist(result.data);
  const emailed = !already && (await sendWaitlistEmail({ id, position, name: result.data.name, email: result.data.email }));
  return Response.json({ message: "You're on the Majemu waitlist.", position, already, emailed });
}
