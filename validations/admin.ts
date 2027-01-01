import { z } from "zod";
import { communityIdeaSchema } from "@/validations/community";

const { title } = communityIdeaSchema.shape;

export const changeIdeaSchema = z
  .strictObject({ title: title.optional(), published: z.boolean().optional() })
  .refine((change) => change.title !== undefined || change.published !== undefined, "Nothing to change.");

export const accountActionSchema = z.strictObject({ action: z.enum(["close", "reopen"]) });

export const emailActionSchema = z.strictObject({ action: z.enum(["send", "dismiss"]) });

export const senderNameLength = 40;

const aDay = (most: number) => z.coerce.number("Enter a number of emails.").int("Enter a whole number of emails.").min(1, "Allow at least 1 email a day.").max(most, `Allow ${most} emails a day at most.`);
/** One line, or nothing. */
const detail = z.string().trim().max(200, "Keep each business detail under 200 letters.").transform((text) => text.replace(/\s+/g, " "));

export const settingsSchema = z.strictObject({
  repliesTo: z.enum(["MAJEMU", "BUSINESS"], "Choose where replies go."),
  contactEmail: z.string().trim().toLowerCase().pipe(z.email("Enter an email address like name@business.com.").max(254)),
  // It goes in the From line of every email, where other signs could break the address.
  senderName: z
    .string()
    .trim()
    .min(1, "Enter a name for our emails.")
    .max(senderNameLength, `Keep the name under ${senderNameLength} letters.`)
    .regex(/^[\p{L}\p{M}\p{N} &'’-]+$/u, "Use only letters, numbers, spaces, &, ' and - in the name."),
  campaignEmailsADay: aDay(1000),
  invoiceEmailsADay: aDay(500),
  legalName: detail,
  registration: detail,
  address: detail,
});
export type SettingsChange = z.infer<typeof settingsSchema>;

export const searchSchema = z.strictObject({ search: z.string().trim().min(2).max(100) });

export const subjectLength = 150;
export const bodyLength = 10_000;
const draft = {
  // A line break would end the subject early.
  subject: z.string().trim().max(subjectLength, `Keep the subject under ${subjectLength} letters.`).transform((text) => text.replace(/\s+/g, " ")),
  body: z.string().max(bodyLength, "That message is too long. Keep it under 10,000 letters."),
  pictureId: z.string().max(40).nullable(),
};
/** What an email can't go out without. */
export const missing = ({ subject, body }: { subject: string; body: string }) => (!subject.trim() ? "Add a subject." : !body.trim() ? "Write a message first." : "");

export const messageSchema = z
  .strictObject({ to: z.strictObject({ kind: z.enum(["waitlist", "account"]), id: z.string().min(1).max(40) }), requestId: z.uuid(), ...draft })
  .superRefine((message, context) => {
    const problem = missing(message);
    if (problem) context.addIssue({ code: "custom", message: problem });
  });
export type Message = z.infer<typeof messageSchema>;

export const audiences = ["WAITLIST", "ACCOUNTS", "EVERYONE"] as const;
export const campaignSchema = z.strictObject({ ...draft, audience: z.enum(audiences, "Choose who gets it."), aboutLaunch: z.boolean() });
export type CampaignDraft = z.infer<typeof campaignSchema>;

export const campaignActionSchema = z.strictObject({ action: z.enum(["test", "send", "pause", "resume"]) });

const line = (name: string, most: number) => z.string().trim().min(1, `Add ${name}.`).max(most, `Keep ${name} under ${most} letters.`).transform((text) => text.replace(/\s+/g, " "));
export const planSchema = z.strictObject({
  name: line("a name", 24),
  summary: line("a short line about who it’s for", 80),
  price: z.number("Enter the price in numbers only, such as 5000.").int("Use whole naira, without kobo.").min(100, "A price has to be at least ₦100. Leave it empty until you decide.").max(10_000_000, "That price is too high.").nullable(),
  features: z.array(line("each feature", 60)).min(1, "Add at least one feature.").max(8, "Keep it to 8 features."),
});
export type PlanChange = z.infer<typeof planSchema>;
