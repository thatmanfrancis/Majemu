import { z } from "zod";

const link =
  /https?:|www\.|\b[\w-]+\.(?:com|ng|net|org|io|co|me|app|ly|xyz|info|biz)\b/i;
const longNumber = /(?:\d[\s().-]*){10,}/;

export const ideaLength = { min: 3, max: 80 };

export const communityIdeaSchema = z.strictObject({
  title: z
    .string()
    .trim()
    .min(ideaLength.min, "Write a little more.")
    .max(ideaLength.max, `Keep it to ${ideaLength.max} characters.`)
    .refine(
      (value) => !link.test(value),
      "Leave out links and email addresses.",
    )
    .refine(
      (value) => !longNumber.test(value),
      "Leave out phone and account numbers.",
    ),
});
