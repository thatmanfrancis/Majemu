import { z } from "zod";
import { logoUrlSchema } from "@/validations/logo";

export const workspaceProfileSchema = z.strictObject({
  name: z.string().trim().min(1).max(120),
  address: z.string().trim().min(1).max(500),
  workspaceType: z.enum(["FREELANCER", "ORGANIZATION"]),
  logoUrl: logoUrlSchema.nullable().optional(),
  taxId: z.string().trim().min(1).max(100).nullable().optional(),
});

export const updateWorkspaceSchema = workspaceProfileSchema.partial().refine(
  (profile) => Object.keys(profile).length > 0,
  "Provide at least one field to update.",
);

export const setWorkspaceMemberSchema = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  role: z.enum(["ADMIN", "STAFF"]),
  /** For someone new who will be staff. A person already on the team has their own switch. */
  canRecordExpenses: z.boolean().optional(),
});
