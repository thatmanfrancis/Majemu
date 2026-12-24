import { z } from "zod";

const link = /https?:|www\.|\b[\w-]+\.(?:com|ng|net|org|io|co|me|app|ly|xyz|info|biz)\b/i;
const longNumber = /(?:\d[\s().-]*){10,}/;

const clean = (text: z.ZodString) =>
  text
    .refine((value) => !link.test(value), "Leave out links and email addresses.")
    .refine((value) => !longNumber.test(value), "Leave out phone and account numbers.");

export const communityPostSchema = z.strictObject({
  name: clean(z.string().trim().min(1, "Add a name.").max(40, "Use a name of 40 characters or fewer."))
    .refine((name) => !/m\W*a\W*j\W*e\W*m\W*u/i.test(name), "That name is taken by us. Use your own."),
  body: clean(z.string().trim().min(3, "Write a little more.").max(500, "Keep it to 500 characters.")),
  parentId: z.string().min(1).max(40).optional(),
});

export const communityListSchema = z.object({
  sort: z.enum(["new", "liked"]).catch("new"),
  page: z.coerce.number().int().min(0).max(500).catch(0),
});
