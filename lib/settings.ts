import "server-only";
import { cache } from "react";
import { company } from "@/lib/company";
import { prisma } from "@/lib/prisma";
import type { SettingsChange } from "@/validations/admin";

const settingsRow = { id: 1 };

/** AUTH_EMAIL_FROM is an address on its own, or a name with the address in angle brackets. */
export function sender() {
  const from = process.env.AUTH_EMAIL_FROM ?? "";
  const [, name, address] = from.match(/^(.*)<([^<>]+)>\s*$/) ?? [];
  return { name: name?.replaceAll('"', "").trim() || "Majemu", address: (address ?? from).trim() };
}

const startingSettings = (): SettingsChange => ({
  repliesTo: "MAJEMU",
  contactEmail: company.email,
  senderName: sender().name,
  campaignEmailsADay: 40,
  invoiceEmailsADay: 50,
  legalName: "",
  registration: "",
  address: "",
});

/** What the admins chose at /admin/settings, or the starting values until somebody saves. */
export const getSettings = async (): Promise<SettingsChange> =>
  (await prisma.settings.findUnique({
    where: settingsRow,
    select: { repliesTo: true, contactEmail: true, senderName: true, campaignEmailsADay: true, invoiceEmailsADay: true, legalName: true, registration: true, address: true },
  })) ?? startingSettings();

export const saveSettings = (change: SettingsChange) => prisma.settings.upsert({ where: settingsRow, create: { ...settingsRow, ...change }, update: change });

/** Who runs Majemu and how to reach them, for the public pages. They are built ahead, maybe where there is no database, so they fall back instead of failing. */
export const publicDetails = cache(async () => {
  try {
    const { contactEmail, legalName, registration, address } = await getSettings();
    return { contactEmail, legalName, registration, address };
  } catch (error) {
    console.error("The business details could not be read", error instanceof Error ? error.name : "UnknownError");
    return { contactEmail: company.email, legalName: "", registration: "", address: "" };
  }
});
export const contactEmail = async () => (await publicDetails()).contactEmail;
