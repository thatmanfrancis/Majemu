import { z } from "zod";

export const workspaceProfileSchema = z.strictObject({
  name: z.string().trim().min(1).max(120),
  address: z.string().trim().min(1).max(500),
  workspaceType: z.enum(["FREELANCER", "ORGANIZATION"]),
  logoUrl: z.url({ protocol: /^https?$/ }).max(2048).nullable().optional(),
  taxId: z.string().trim().min(1).max(100).nullable().optional(),
});

export const updateWorkspaceSchema = workspaceProfileSchema.partial().refine(
  (profile) => Object.keys(profile).length > 0,
  "Provide at least one field to update.",
);

export const setWorkspaceMemberSchema = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  role: z.enum(["ADMIN", "STAFF"]),
});
