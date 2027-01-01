import "server-only";
import { Prisma, type CampaignAudience } from "@prisma/client";
import { EmailLimitError, sendEmail } from "@/lib/email";
import { pictureName, fillName, writeLetter } from "@/lib/email/letter";
import { openOwner } from "@/lib/close-account";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { unsubscribeToken } from "@/lib/unsubscribe";
import type { CampaignDraft, Message } from "@/validations/admin";

const day = 86_400_000;
const maxAttempts = 3;
const leaseMs = 120_000;
/** One run sends this many at most, and starts no more after 20 seconds, because invoices share the run. */
const emailsARun = 30;
const sendForMs = 20_000;
const pauseMs = 250;
/** How long campaigns wait after Resend says that we've sent too much. */
const limitedMs = 60 * 60_000;

const origin = () => {
  if (!process.env.AUTH_URL) throw new Error("AUTH_URL is required for links in campaigns");
  return process.env.AUTH_URL;
};

/** Who a campaign goes to now, one row for each address. Unconfirmed, closed and unsubscribed addresses are left out. */
function readers(audience: CampaignAudience, aboutLaunch: boolean) {
  const wants = (email: Prisma.Sql) => Prisma.sql`NOT EXISTS (SELECT 1 FROM "EmailOptOut" AS o WHERE o.email = lower(${email}))`;
  const open = Prisma.sql`u.email IS NOT NULL AND u."emailVerifiedAt" IS NOT NULL AND u."closedAt" IS NULL`;
  const accounts = Prisma.sql`SELECT u.id AS "userId", NULL::text AS "waitlistEntryId" FROM "User" AS u WHERE ${open} AND ${wants(Prisma.sql`u.email`)}`;
  const waiting = Prisma.sql`SELECT NULL::text AS "userId", w.id AS "waitlistEntryId" FROM "WaitlistEntry" AS w WHERE (w."newsOk" OR ${aboutLaunch}) AND ${wants(Prisma.sql`w.email`)}`;
  if (audience === "ACCOUNTS") return accounts;
  if (audience === "WAITLIST") return waiting;
  // Someone who waited and then signed up gets one email, as an account. A closed account stays closed here too.
  return Prisma.sql`${accounts} UNION ALL ${waiting} AND NOT EXISTS (SELECT 1 FROM "User" AS u WHERE lower(u.email) = lower(w.email) AND (u."closedAt" IS NOT NULL OR ${open}))`;
}

export async function countReaders(audience: CampaignAudience, aboutLaunch: boolean) {
  const [{ people }] = await prisma.$queryRaw<{ people: number }[]>`SELECT count(*)::int AS people FROM (${readers(audience, aboutLaunch)}) AS everyone`;
  return people;
}

const gone = { status: 404, message: "That campaign is gone." } as const;
const begun = { status: 409, message: "This campaign has already started, so it can’t change." } as const;

const pictureExists = async (id: string | null) => !id || (await prisma.emailPicture.count({ where: { id } })) > 0;
const noPicture = { status: 422, message: "That picture is gone. Add it again." } as const;

export async function saveCampaign(id: string | null, draft: CampaignDraft) {
  if (!(await pictureExists(draft.pictureId))) return noPicture;
  if (!id) return { status: 201, id: (await prisma.campaign.create({ data: draft, select: { id: true } })).id, message: "Saved." } as const;
  const { count } = await prisma.campaign.updateMany({ where: { id, status: "DRAFT" }, data: draft });
  return count ? ({ status: 200, id, message: "Saved." } as const) : begun;
}

export async function deleteDraft(id: string) {
  const { count } = await prisma.campaign.deleteMany({ where: { id, status: "DRAFT" } });
  return count ? ({ status: 200, message: "Draft deleted." } as const) : begun;
}

/** Starts a campaign. Who gets it is decided now, so people who join later don't. */
export async function startCampaign(id: string, now = new Date()) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Campaign" WHERE id = ${id} FOR UPDATE`;
    const campaign = await tx.campaign.findUnique({ where: { id }, select: { status: true, audience: true, aboutLaunch: true, subject: true, body: true } });
    if (!campaign) return gone;
    if (campaign.status !== "DRAFT") return begun;
    if (!campaign.subject.trim() || !campaign.body.trim()) return { status: 422, message: "Add a subject and a message first." } as const;
    const people = await tx.$executeRaw`
      INSERT INTO "CampaignEmail" (id, "campaignId", "userId", "waitlistEntryId", "nextAttemptAt")
      SELECT gen_random_uuid()::text, ${id}, "userId", "waitlistEntryId", ${now} FROM (${readers(campaign.audience, campaign.aboutLaunch)}) AS everyone`;
    if (!people) return { status: 409, message: "There’s nobody to send this to yet." } as const;
    await tx.campaign.update({ where: { id }, data: { status: "SENDING", startedAt: now } });
    return { status: 200, message: "It’s on its way." } as const;
  });
}

export async function pauseCampaign(id: string, paused: boolean) {
  const { count } = await prisma.campaign.updateMany({ where: { id, status: paused ? "SENDING" : "PAUSED" }, data: { status: paused ? "PAUSED" : "SENDING" } });
  return count ? ({ status: 200, message: paused ? "Paused." : "Sending again." } as const) : ({ status: 409, message: "This campaign has changed. Load the page again." } as const);
}

const why = (account: boolean) => (account ? "You get this because you have a Majemu account." : "You get this because you joined the Majemu waitlist.");
const asAttachment = (picture: { contentType: string; bytes: Uint8Array } | null) =>
  picture && { ...picture, name: pictureName };

/** Sends the saved draft to the admin who asks, looking just as it will. */
export async function sendTest(id: string, admin: { name: string; email: string }, requestId: string) {
  const [campaign, { address }] = await Promise.all([prisma.campaign.findUnique({ where: { id }, include: { picture: true } }), getSettings()]);
  if (!campaign) return gone;
  const letter = writeLetter({
    body: campaign.body,
    name: admin.name,
    picture: campaign.picture && `cid:${pictureName}`,
    footer: { why: why(campaign.audience === "ACCOUNTS"), unsubscribe: new URL("/unsubscribe", origin()).href },
    address,
  });
  return deliver(admin.email, `Test: ${fillName(campaign.subject, admin.name)}`, letter, campaign.picture, `campaign-test/${requestId}`, `Sent to ${admin.email}.`);
}

/** Writes to one person from the admin. Unlike a campaign, it goes at once and has no unsubscribe link. */
export async function sendMessage({ to, requestId, subject, body, pictureId }: Message) {
  const person =
    to.kind === "waitlist"
      ? await prisma.waitlistEntry.findUnique({ where: { id: to.id }, select: { name: true, email: true } })
      : await prisma.user.findUnique({ where: { id: to.id }, select: { name: true, email: true } });
  if (!person?.email) return { status: 404, message: "That person is gone, so there’s nobody to write to." } as const;
  const [picture, { address }] = await Promise.all([pictureId ? prisma.emailPicture.findUnique({ where: { id: pictureId } }) : null, getSettings()]);
  if (pictureId && !picture) return noPicture;
  const letter = writeLetter({ body, name: person.name, picture: picture && `cid:${pictureName}`, address });
  return deliver(person.email, fillName(subject, person.name), letter, picture, `admin-message/${requestId}`, `Sent to ${person.name ?? person.email}.`);
}

/** Sends one email now and explains what happened, because somebody is waiting for the answer. */
async function deliver(to: string, subject: string, { text, html }: { text: string; html: string }, picture: { contentType: string; bytes: Uint8Array } | null, idempotencyKey: string, message: string) {
  try {
    await sendEmail(to, subject, text, { html, picture: asAttachment(picture), idempotencyKey });
    return { status: 200, message } as const;
  } catch (error) {
    console.error("An email from the admin could not be sent", error instanceof Error ? error.message : "UnknownError");
    if (error instanceof EmailLimitError) return { status: 429, message: "We’ve sent as many emails as our plan allows for now. Try again later." } as const;
    return { status: 502, message: "The email didn’t go out. Check that email is set up, then try again." } as const;
  }
}

/** How many more campaign emails may go in this moment's 24 hours. */
async function room(now: Date) {
  const [{ campaignEmailsADay }, sent] = await Promise.all([getSettings(), prisma.campaignEmail.count({ where: { sentAt: { gt: new Date(now.getTime() - day) } } })]);
  return Math.max(0, campaignEmailsADay - sent);
}

/** Sends the next few campaign emails. Invoices, receipts and reminders that are due always go first. */
export async function sendCampaigns(now: Date) {
  const result = { sent: 0, failed: 0, skipped: 0 };
  const sending = { status: "SENDING" } as const;
  // Left behind by a run that stopped during its last try.
  await prisma.campaignEmail.updateMany({ where: { status: "PENDING", attemptCount: { gte: maxAttempts }, nextAttemptAt: { lte: now } }, data: { status: "FAILED" } });

  const first = await prisma.notification.count({ where: { channel: "EMAIL", status: "PENDING", nextAttemptAt: { lte: now }, business: openOwner } });
  const take = first ? 0 : Math.min(emailsARun, await room(now));
  const jobs = take
    ? await prisma.campaignEmail.findMany({
        where: { status: "PENDING", nextAttemptAt: { lte: now }, campaign: sending },
        orderBy: [{ campaign: { startedAt: "asc" } }, { nextAttemptAt: "asc" }, { id: "asc" }],
        take,
        select: { id: true, campaignId: true, attemptCount: true },
      })
    : [];
  const { address } = await getSettings();
  const letters = new Map(
    (await prisma.campaign.findMany({ where: { id: { in: [...new Set(jobs.map(({ campaignId }) => campaignId))] } }, include: { picture: true } })).map((campaign) => [campaign.id, campaign]),
  );
  const stopAt = Date.now() + sendForMs;

  for (const [index, job] of jobs.entries()) {
    if (index) await new Promise((resolve) => setTimeout(resolve, pauseMs));
    if (Date.now() > stopAt) break;
    // Only one worker gets each email, and none once the campaign is paused.
    const claimed = await prisma.campaignEmail.updateMany({
      where: { id: job.id, status: "PENDING", attemptCount: job.attemptCount, nextAttemptAt: { lte: now }, campaign: sending },
      data: { attemptCount: { increment: 1 }, nextAttemptAt: new Date(Date.now() + leaseMs) },
    });
    if (!claimed.count) continue;
    const mine = { id: job.id, status: "PENDING", attemptCount: job.attemptCount + 1 } as const;

    // Read now, because people leave, close accounts and unsubscribe while a campaign is going out.
    const { user, waitlistEntry } = await prisma.campaignEmail.findUniqueOrThrow({
      where: { id: job.id },
      select: { user: { select: { name: true, email: true, closedAt: true } }, waitlistEntry: { select: { name: true, email: true } } },
    });
    const person = user ?? waitlistEntry;
    const email = person?.email;
    if (!email || user?.closedAt || (await prisma.emailOptOut.count({ where: { email: email.toLowerCase() } }))) {
      await prisma.campaignEmail.updateMany({ where: mine, data: { status: "CANCELED" } });
      result.skipped++;
      continue;
    }

    const campaign = letters.get(job.campaignId)!;
    const token = encodeURIComponent(unsubscribeToken(job.id));
    const { text, html } = writeLetter({
      body: campaign.body,
      name: person.name,
      picture: campaign.picture && `cid:${pictureName}`,
      footer: { why: why(Boolean(user)), unsubscribe: new URL(`/unsubscribe?t=${token}`, origin()).href },
      address,
    });
    try {
      await sendEmail(email, fillName(campaign.subject, person.name), text, {
        html,
        picture: asAttachment(campaign.picture),
        idempotencyKey: `campaign/${job.id}`,
        // Gives Gmail and the others their own Unsubscribe button.
        headers: { "List-Unsubscribe": `<${new URL(`/api/public/unsubscribe?t=${token}`, origin()).href}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
      });
      await prisma.campaignEmail.updateMany({ where: mine, data: { status: "SENT", sentAt: new Date() } });
      result.sent++;
    } catch (error) {
      if (error instanceof EmailLimitError) {
        const later = new Date(Date.now() + limitedMs);
        await prisma.campaignEmail.updateMany({ where: mine, data: { attemptCount: job.attemptCount, nextAttemptAt: later } });
        await prisma.campaignEmail.updateMany({ where: { status: "PENDING", nextAttemptAt: { lt: later }, campaign: sending }, data: { nextAttemptAt: later } });
        console.error("Resend refused a campaign email because of its sending limit");
        break;
      }
      const last = mine.attemptCount >= maxAttempts;
      await prisma.campaignEmail.updateMany({ where: mine, data: { status: last ? "FAILED" : "PENDING", nextAttemptAt: new Date(Date.now() + 5 * 60_000 * 2 ** job.attemptCount) } });
      result.failed++;
    }
  }

  await prisma.campaign.updateMany({ where: { ...sending, emails: { none: { status: "PENDING" } } }, data: { status: "SENT", finishedAt: new Date() } });
  await prisma.emailPicture.deleteMany({ where: { createdAt: { lt: new Date(now.getTime() - day) }, campaigns: { none: {} } } });
  return result;
}
