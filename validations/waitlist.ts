import { z } from "zod";
import { emailPattern } from "@/lib/email-pattern";

export const waitlistSchema = z
  .strictObject({
    name: z.string().trim().min(1).max(120),
    email: z.string().trim().toLowerCase().pipe(z.email({ pattern: emailPattern, message: "Enter a full email address, like ada@example.com." }).max(254)),
    country: z.string().trim().min(2).max(100),
    role: z.enum(["FREELANCER", "AGENCY", "BUSINESS", "OTHER"]),
    roleOther: z.string().trim().max(80).optional(),
    useCase: z.string().trim().min(3).max(500),
  })
  .refine(({ role, roleOther }) => role !== "OTHER" || roleOther, { path: ["roleOther"], message: "Tell us what you do." })
  .transform((entry) => ({ ...entry, roleOther: entry.role === "OTHER" ? entry.roleOther : undefined }));
