import { z } from "zod";

export const waitlistSchema = z.strictObject({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  country: z.string().trim().min(2).max(100),
  role: z.enum(["FREELANCER", "AGENCY", "BUSINESS", "OTHER"]),
  useCase: z.string().trim().min(3).max(500),
});
