import "server-only";
import { Prisma, WaitlistRole, type SubscriptionStatus } from "@prisma/client";
import type { Dot, Group, Grouping } from "@/lib/admin/crowd";
import { audienceNames, campaignStates, emailName, listPath, roleNames } from "@/lib/admin/display";
import { deletedFrom, openOwner } from "@/lib/close-account";
import { prisma } from "@/lib/prisma";

export const pageSize = 20;

/** Reads one page of a list, and the number of pages. Asking for a page past the end gives the last one. */
async function readPage<T>(asked: number, total: number, read: (skip: number, take: number) => Promise<T[]>) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, asked), pages);
  return { rows: await read((page - 1) * pageSize, pageSize), total, page, pages };
}

const contains = (search: string) => ({ contains: search, mode: "insensitive" as const });
const failedEmail = { channel: "EMAIL", status: "FAILED" } satisfies Prisma.NotificationWhereInput;
const waitingEmail = { channel: "EMAIL", status: "PENDING" } satisfies Prisma.NotificationWhereInput;
const waitingIdea = { publishedAt: null } satisfies Prisma.CommunityIdeaWhereInput;

/** What is waiting for whoever runs Majemu, for the badges in the sidebar. */
export async function countWaiting() {
  const [ideas, emails] = await Promise.all([prisma.communityIdea.count({ where: waitingIdea }), prisma.notification.count({ where: failedEmail })]);
  return { ideas, emails };
}

/** People who joined on each of the last 14 days, in Nigeria's time, oldest first. */
async function joinedByDay(now: Date) {
  const days = 14;
  const key = (at: number) => new Date(at + 3_600_000).toISOString().slice(0, 10);
  const first = key(now.getTime() - (days - 1) * 86_400_000);
  const rows = await prisma.$queryRaw<{ day: string; people: number }[]>`
    SELECT to_char("createdAt" + interval '1 hour', 'YYYY-MM-DD') AS day, count(*)::int AS people
    FROM "WaitlistEntry" WHERE "createdAt" + interval '1 hour' >= ${first}::date GROUP BY 1`;
  return Array.from({ length: days }, (_, index) => {
    const date = key(now.getTime() - (days - 1 - index) * 86_400_000);
    return { date, people: rows.find(({ day }) => day === date)?.people ?? 0 };
  });
}

export async function getOverview(now = new Date()) {
  const [waitlist, days, latest, accounts, unconfirmed, businesses, sharing] = await Promise.all([
    prisma.waitlistEntry.count(),
    joinedByDay(now),
    prisma.waitlistEntry.findMany({ orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 3, select: { id: true, name: true, useCase: true } }),
    prisma.user.count({ where: { closedAt: null } }),
    prisma.user.count({ where: { emailVerified: null, closedAt: null } }),
    prisma.business.count({ where: openOwner }),
    prisma.business.count({ where: { ...openOwner, invoices: { some: { type: "INVOICE", sentAt: { not: null } } } } }),
  ]);
  return { waitlist, days, latest, accounts, unconfirmed, businesses, sharing };
}

const day = 86_400_000;
/** How long ago people joined, in days. */
const joinedGroups = [
  { key: "week", name: "Last 7 days", from: 0, to: 7 },
  { key: "before", name: "Week before", from: 7, to: 14 },
  { key: "month", name: "Past month", from: 14, to: 30 },
  { key: "earlier", name: "Earlier", from: 30, to: Infinity },
];
const elsewhere = "elsewhere";
/** More dots than this turn into porridge on a phone. */
const mostDots = 400;

/**
 * The waitlist as a crowd of dots and as a list. The dots are always everyone, and searching or picking a group only changes
 * which of them stand out, so that they can move on the screen in place of being drawn again.
 */
export async function readWaitlist({ search, by, pick, page, now = new Date() }: { search: string; by: Grouping; pick: string; page: number; now?: Date }) {
  const found: Prisma.WaitlistEntryWhereInput = search ? { OR: [{ name: contains(search) }, { email: contains(search) }, { country: contains(search) }] } : {};
  const since = (days: number) => new Date(now.getTime() - days * day);
  const joinedIn = ({ from, to }: { from: number; to: number }) => ({ createdAt: { ...(from && { lte: since(from) }), ...(to < Infinity && { gt: since(to) }) } });
  const countJoined = (where: Prisma.WaitlistEntryWhereInput) => Promise.all(joinedGroups.map((group) => prisma.waitlistEntry.count({ where: { AND: [where, joinedIn(group)] } })));
  const [total, roles, countries, joined, foundRoles, foundCountries, foundJoined] = await Promise.all([
    prisma.waitlistEntry.count(),
    prisma.waitlistEntry.groupBy({ by: ["role"], _count: true }),
    prisma.waitlistEntry.groupBy({ by: ["country"], _count: true, orderBy: [{ _count: { country: "desc" } }, { country: "asc" }] }),
    countJoined({}),
    prisma.waitlistEntry.groupBy({ by: ["role"], where: found, _count: true }),
    prisma.waitlistEntry.groupBy({ by: ["country"], where: found, _count: true }),
    countJoined(found),
  ]);

  // Five circles fit on a phone, so the smaller countries share the last one.
  const named = (countries.length > 5 ? countries.slice(0, 4) : countries).map(({ country }) => country);
  const countryKey = (country: string) => (named.includes(country) ? country : elsewhere);
  const sum = (rows: { country: string; _count: number }[], key: string) => rows.reduce((all, { country, _count }) => all + (countryKey(country) === key ? _count : 0), 0);
  const groups: Record<Grouping, Group[]> = {
    role: Object.values(WaitlistRole).map((key) => ({
      key,
      name: roleNames[key],
      people: roles.find(({ role }) => role === key)?._count ?? 0,
      size: foundRoles.find(({ role }) => role === key)?._count ?? 0,
    })),
    country: [...named, ...(countries.length > named.length ? [elsewhere] : [])].map((key) => ({
      key,
      name: key === elsewhere ? "Elsewhere" : key,
      people: sum(countries, key),
      size: sum(foundCountries, key),
    })),
    joined: joinedGroups.map(({ key, name }, index) => ({ key, name, people: joined[index], size: foundJoined[index] })),
  };

  const picked = groups[by].find(({ key }) => key === pick);
  const inGroup = (key: string): Prisma.WaitlistEntryWhereInput =>
    by === "role" ? { role: key as WaitlistRole } : by === "country" ? { country: key === elsewhere ? { notIn: named } : key } : joinedIn(joinedGroups.find((group) => group.key === key)!);
  const where = { AND: [found, picked ? inGroup(picked.key) : {}] };

  // A long list shows every second or third person, so that the circles keep their true proportions.
  const peopleADot = Math.max(1, Math.ceil(total / mostDots));
  const [list, crowd] = await Promise.all([
    prisma.waitlistEntry.count({ where }).then((size) =>
      readPage(page, size, (skip, take) => prisma.waitlistEntry.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip, take })),
    ),
    prisma.$queryRaw<{ id: string; name: string; role: WaitlistRole; country: string; createdAt: Date }[]>`
      SELECT id, name, role, country, "createdAt"
      FROM (SELECT *, row_number() OVER (ORDER BY "createdAt" DESC, id DESC) AS at FROM "WaitlistEntry") AS everyone
      WHERE (at - 1) % ${peopleADot} = 0
      ORDER BY at`,
  ]);
  const dots = crowd.map(({ id, name, role, country, createdAt }): Dot => {
    const days = (now.getTime() - createdAt.getTime()) / day;
    return { id, name, in: { role, country: countryKey(country), joined: joinedGroups.find(({ to }) => days < to)!.key } };
  });
  const matches = search ? (await prisma.waitlistEntry.findMany({ where: { AND: [found, { id: { in: dots.map(({ id }) => id) } }] }, select: { id: true } })).map(({ id }) => id) : null;
  return { ...list, everyone: total, week: joined[0], groups, pick: picked?.key ?? "", dots, peopleADot, matches };
}
export type Waitlist = Awaited<ReturnType<typeof readWaitlist>>;

/** One person, with their place in line. */
export async function getWaitlistEntry(id: string) {
  const entry = id && (await prisma.waitlistEntry.findUnique({ where: { id } }));
  if (!entry) return null;
  const { createdAt } = entry;
  const ahead = await prisma.waitlistEntry.count({ where: { OR: [{ createdAt: { lt: createdAt } }, { createdAt, id: { lt: id } }] } });
  return { ...entry, place: ahead + 1 };
}
export type WaitlistPerson = NonNullable<Awaited<ReturnType<typeof getWaitlistEntry>>>;

/** A cell for a spreadsheet. A leading quote stops Excel from running what someone typed as a formula. */
const cell = (value: string) => `"${(/^[\s]*[=+\-@]/.test(value) ? `'${value}` : value).replaceAll('"', '""')}"`;

/** The whole waitlist for a spreadsheet, first to join first. */
export async function exportWaitlist() {
  const rows = await prisma.waitlistEntry.findMany({ orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
  const lines = rows.map(({ name, email, country, role, roleOther, useCase, createdAt }, index) =>
    [String(index + 1), name, email, country, roleOther ?? role.toLowerCase(), useCase, createdAt.toISOString()].map(cell).join(","),
  );
  // The mark at the start tells Excel that the file is UTF-8.
  return `\uFEFF${["Place,Name,Email,Country,What they do,What they'd use it for,Joined", ...lines].join("\r\n")}\r\n`;
}

export async function listIdeas({ shown, search, page }: { shown: boolean; search: string; page: number }) {
  const found: Prisma.CommunityIdeaWhereInput = search ? { title: contains(search) } : {};
  const where = { ...found, ...(shown ? { publishedAt: { not: null } } : waitingIdea) };
  const [waiting, published] = await Promise.all([prisma.communityIdea.count({ where: { ...found, ...waitingIdea } }), prisma.communityIdea.count({ where: { ...found, publishedAt: { not: null } } })]);
  const list = await readPage(page, shown ? published : waiting, (skip, take) =>
    prisma.communityIdea.findMany({
      where,
      // The same order as the page itself. Suggestions come newest first.
      orderBy: shown ? [{ coins: { _count: "desc" } }, { publishedAt: "asc" }, { id: "asc" }] : [{ createdAt: "desc" }, { id: "desc" }],
      skip,
      take,
      select: { id: true, title: true, visitorId: true, createdAt: true, publishedAt: true, _count: { select: { coins: true } } },
    }),
  );
  // Only whether a visitor sent it leaves the server.
  return { ...list, rows: list.rows.map(({ visitorId, _count, ...idea }) => ({ ...idea, suggested: visitorId !== null, coins: _count.coins })), waiting, published };
}
export type IdeaRow = Awaited<ReturnType<typeof listIdeas>>["rows"][number];

/**
 * Businesses with how much they use Majemu. It only ever counts: who their clients are
 * and how much they charge stays theirs, so neither is read here.
 */
export async function listBusinesses({ search, page }: { search: string; page: number }) {
  const where: Prisma.BusinessWhereInput = { ...openOwner, ...(search && { OR: [{ name: contains(search) }, { owner: { name: contains(search) } }, { owner: { email: contains(search) } }] }) };
  return readPage(page, await prisma.business.count({ where }), async (skip, take) => {
    const rows = await prisma.business.findMany({
      where,
      orderBy: [{ onboardingCompletedAt: { sort: "desc", nulls: "last" } }, { id: "desc" }],
      skip,
      take,
      select: {
        id: true,
        name: true,
        workspaceType: true,
        onboardingCompletedAt: true,
        owner: { select: { name: true, email: true } },
        _count: { select: { invoices: { where: { type: "INVOICE", sentAt: { not: null } } } } },
      },
    });
    const last = await prisma.invoice.groupBy({ by: ["businessId"], where: { businessId: { in: rows.map(({ id }) => id) } }, _max: { sentAt: true } });
    return rows.map(({ _count, ...business }) => ({ ...business, shared: _count.invoices, lastShared: last.find(({ businessId }) => businessId === business.id)?._max.sentAt ?? null }));
  });
}

const closing = { closedAt: { not: null }, deletedAt: null } satisfies Prisma.UserWhereInput;
const withoutBusiness = { closedAt: null, ownedBusinesses: { none: {} } } satisfies Prisma.UserWhereInput;

export async function countAccounts() {
  const [businesses, without, closed] = await Promise.all([prisma.business.count({ where: openOwner }), prisma.user.count({ where: withoutBusiness }), prisma.user.count({ where: closing })]);
  return { businesses, without, closed };
}

/** People without a business of their own, or people whose account was closed and can still be opened again. */
export async function listAccounts({ closed, search, page }: { closed: boolean; search: string; page: number }) {
  const where: Prisma.UserWhereInput = { ...(closed ? closing : withoutBusiness), ...(search && { OR: [{ name: contains(search) }, { email: contains(search) }] }) };
  return readPage(page, await prisma.user.count({ where }), async (skip, take) => {
    const rows = await prisma.user.findMany({
      where,
      orderBy: closed ? [{ closedAt: "asc" }, { id: "asc" }] : [{ createdAt: "desc" }, { id: "desc" }],
      skip,
      take,
      select: { id: true, name: true, email: true, emailVerified: true, createdAt: true, closedAt: true, ownedBusinesses: { select: { name: true }, orderBy: { name: "asc" } }, _count: { select: { memberships: true } } },
    });
    return rows.map(({ ownedBusinesses, _count, closedAt, ...user }) => ({ ...user, teams: _count.memberships, businesses: ownedBusinesses.map(({ name }) => name), deletedFrom: closedAt && deletedFrom(closedAt) }));
  });
}
export type AccountRow = Awaited<ReturnType<typeof listAccounts>>["rows"][number];

const subscriptionStates = ["ACTIVE", "PAST_DUE", "CANCELED"] as const;

/** Who pays for Majemu. Nothing makes a Subscription yet, so this is empty until billing is built. */
export async function listSubscribers({ status, search, page }: { status: SubscriptionStatus; search: string; page: number }) {
  const found: Prisma.SubscriptionWhereInput = { business: { ...openOwner, ...(search && { OR: [{ name: contains(search) }, { owner: { name: contains(search) } }, { owner: { email: contains(search) } }] }) } };
  const sizes = await Promise.all(subscriptionStates.map((one) => prisma.subscription.count({ where: { ...found, status: one } })));
  const list = await readPage(page, sizes[subscriptionStates.indexOf(status)], (skip, take) =>
    prisma.subscription.findMany({
      where: { ...found, status },
      orderBy: [{ renewsAt: { sort: "asc", nulls: "last" } }, { id: "asc" }],
      skip,
      take,
      select: { id: true, plan: true, renewsAt: true, business: { select: { id: true, name: true, owner: { select: { name: true, email: true } } } } },
    }),
  );
  return { ...list, active: sizes[0], late: sizes[1], ended: sizes[2] };
}

/** How many businesses pay for each plan now. */
export async function countSubscribers() {
  const rows = await prisma.subscription.groupBy({ by: ["plan"], where: { status: "ACTIVE", business: openOwner }, _count: true });
  return Object.fromEntries(rows.map(({ plan, _count }) => [plan, _count])) as Record<string, number | undefined>;
}

export async function getBusiness(id: string) {
  const shared = { businessId: id, sentAt: { not: null } };
  const [business, invoices, quotes, paid, drafts, last, emails] = await Promise.all([
    prisma.business.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        workspaceType: true,
        currency: true,
        onboardingCompletedAt: true,
        bankTransferDetails: true,
        monoAccountId: true,
        subscription: { select: { plan: true, status: true } },
        owner: { select: { id: true, name: true, email: true, emailVerified: true, createdAt: true, closedAt: true, deletedAt: true, ownedBusinesses: { select: { name: true }, orderBy: { name: "asc" } }, passwordHash: true, accounts: { select: { provider: true } } } },
        _count: { select: { members: true, clients: true, items: true, expenses: true } },
      },
    }),
    prisma.invoice.count({ where: { ...shared, type: "INVOICE" } }),
    prisma.invoice.count({ where: { ...shared, type: "QUOTE" } }),
    prisma.invoice.count({ where: { ...shared, type: "INVOICE", status: "PAID" } }),
    prisma.invoice.count({ where: { businessId: id, status: "DRAFT" } }),
    prisma.invoice.aggregate({ where: { businessId: id }, _max: { sentAt: true } }),
    prisma.notification.count({ where: { businessId: id, ...failedEmail } }),
  ]);
  if (!business || business.owner.deletedAt) return null;
  const { bankTransferDetails, monoAccountId, owner: { passwordHash, accounts, ...owner }, _count, ...rest } = business;
  return {
    ...rest,
    owner: { ...owner, deletedFrom: owner.closedAt && deletedFrom(owner.closedAt), signsInWith: [...(passwordHash ? ["Password"] : []), ...accounts.map(({ provider }) => provider[0].toUpperCase() + provider.slice(1))] },
    bank: monoAccountId ? ("checked" as const) : bankTransferDetails ? ("added" as const) : ("none" as const),
    counts: { ..._count, invoices, quotes, paid, drafts },
    lastShared: last._max.sentAt,
    failedEmails: emails,
  };
}

export async function listEmails({ waiting, search, page }: { waiting: boolean; search: string; page: number }) {
  const found: Prisma.NotificationWhereInput = search ? { OR: [{ recipient: contains(search) }, { business: { name: contains(search) } }] } : {};
  const [failedCount, waitingCount] = await Promise.all([prisma.notification.count({ where: { ...found, ...failedEmail } }), prisma.notification.count({ where: { ...found, ...waitingEmail } })]);
  const list = await readPage(page, waiting ? waitingCount : failedCount, (skip, take) =>
    prisma.notification.findMany({
      where: { ...found, ...(waiting ? waitingEmail : failedEmail) },
      orderBy: [{ nextAttemptAt: waiting ? "asc" : "desc" }, { id: "desc" }],
      skip,
      take,
      select: { id: true, event: true, recipient: true, attemptCount: true, nextAttemptAt: true, lastError: true, business: { select: { id: true, name: true } } },
    }),
  );
  return { ...list, failed: failedCount, waiting: waitingCount };
}
export type EmailRow = Awaited<ReturnType<typeof listEmails>>["rows"][number];

/** How far each campaign has got. People who left or unsubscribed since it started don't count. */
async function countCopies(ids: string[]) {
  const rows = await prisma.campaignEmail.groupBy({ by: ["campaignId", "status"], where: { campaignId: { in: ids } }, _count: true });
  const size = (id: string, status: string) => rows.find((row) => row.campaignId === id && row.status === status)?._count ?? 0;
  return (id: string) => {
    const [sent, waiting, failed, skipped] = ["SENT", "PENDING", "FAILED", "CANCELED"].map((status) => size(id, status));
    return { sent, waiting, failed, skipped, people: sent + waiting + failed };
  };
}

export async function listCampaigns({ search, page }: { search: string; page: number }) {
  const where: Prisma.CampaignWhereInput = search ? { subject: contains(search) } : {};
  return readPage(page, await prisma.campaign.count({ where }), async (skip, take) => {
    const rows = await prisma.campaign.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip, take, select: { id: true, subject: true, audience: true, status: true, createdAt: true, startedAt: true } });
    const copies = await countCopies(rows.map(({ id }) => id));
    return rows.map((row) => ({ ...row, ...copies(row.id) }));
  });
}
export type CampaignRow = Awaited<ReturnType<typeof listCampaigns>>["rows"][number];

export async function getCampaign(id: string) {
  const campaign = await prisma.campaign.findUnique({ where: { id } });
  return campaign && { ...campaign, ...(await countCopies([id]))(id) };
}
export type CampaignDetail = NonNullable<Awaited<ReturnType<typeof getCampaign>>>;

/** Looks for the same words in everything the admin can open. Clients and amounts inside a business are never searched. */
export async function searchEverything(search: string) {
  const take = 5;
  const person = { OR: [{ name: contains(search) }, { email: contains(search) }] };
  const [waitlist, businesses, accounts, ideas, campaigns, emails] = await Promise.all([
    prisma.waitlistEntry.findMany({ where: { OR: [...person.OR, { country: contains(search) }] }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take, select: { id: true, name: true, email: true, country: true } }),
    prisma.business.findMany({ where: { ...openOwner, OR: [{ name: contains(search) }, { owner: person }] }, orderBy: { name: "asc" }, take, select: { id: true, name: true, owner: { select: { name: true, email: true } } } }),
    // Everyone else shows under their business.
    prisma.user.findMany({ where: { ...person, AND: { OR: [withoutBusiness, closing] } }, orderBy: { createdAt: "desc" }, take, select: { id: true, name: true, email: true, closedAt: true } }),
    prisma.communityIdea.findMany({ where: { title: contains(search) }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take, select: { id: true, title: true, publishedAt: true } }),
    prisma.campaign.findMany({ where: { OR: [{ subject: contains(search) }, { body: contains(search) }] }, orderBy: { createdAt: "desc" }, take, select: { id: true, subject: true, audience: true, status: true } }),
    prisma.notification.findMany({ where: { AND: [{ OR: [failedEmail, waitingEmail] }, { OR: [{ recipient: contains(search) }, { business: { name: contains(search) } }] }] }, orderBy: { nextAttemptAt: "desc" }, take, select: { id: true, event: true, recipient: true, status: true } }),
  ]);
  const groups: { name: string; icon: "people" | "shop" | "lock" | "idea" | "send" | "mail"; hits: { id: string; title: string; text: string; href: string }[] }[] = [
    { name: "Waitlist", icon: "people", hits: waitlist.map(({ id, name, email, country }) => ({ id, title: name, text: `${email}, ${country}`, href: listPath("/admin/waitlist", { person: id }) })) },
    { name: "Businesses", icon: "shop", hits: businesses.map(({ id, name, owner }) => ({ id, title: name, text: owner.name ?? owner.email ?? "", href: `/admin/businesses/${id}` })) },
    {
      name: "Accounts",
      icon: "lock",
      hits: accounts.map(({ id, name, email, closedAt }) => ({
        id,
        title: name ?? email ?? "No name",
        text: `${email ?? ""}, ${closedAt ? "closed" : "no business yet"}`,
        href: listPath("/admin/businesses", { show: closedAt ? "closed" : "without", q: email ?? search }),
      })),
    },
    { name: "Ideas", icon: "idea", hits: ideas.map(({ id, title, publishedAt }) => ({ id, title, text: publishedAt ? "On the community page" : "Not on the page yet", href: listPath("/admin/ideas", { show: publishedAt ? "live" : undefined, q: title.slice(0, 100) }) })) },
    { name: "Campaigns", icon: "send", hits: campaigns.map(({ id, subject, audience, status }) => ({ id, title: subject || "No subject yet", text: `${audienceNames[audience]}, ${campaignStates[status].toLowerCase()}`, href: `/admin/campaigns/${id}` })) },
    {
      name: "Emails",
      icon: "mail",
      hits: emails.map(({ id, event, recipient, status }) => ({
        id,
        title: emailName(event),
        text: `To ${recipient ?? "nobody"}, ${status === "FAILED" ? "didn’t go" : "on the way"}`,
        href: listPath("/admin/emails", { show: status === "FAILED" ? undefined : "waiting", q: recipient ?? search }),
      })),
    },
  ];
  return groups.filter(({ hits }) => hits.length > 0);
}
export type Found = Awaited<ReturnType<typeof searchEverything>>;
