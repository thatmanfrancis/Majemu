import "server-only";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { prisma } from "@/lib/prisma";

const cookieName = "majemu_visitor";
export const coinsEach = 3;
const hour = 60 * 60 * 1000;
const dailySuggestions = 5;
// Phone networks put many people behind one address, so these are only a stop for floods.
const hourlyCoinsPerNetwork = 90;
const hourlySuggestionsPerNetwork = 30;

const hash = (value: string) => createHash("sha256").update(value).digest("base64url");

/** The visitor behind this request, or null if they have never used a coin or suggested anything. */
export async function currentVisitor() {
  const token = (await cookies()).get(cookieName)?.value;
  return token && /^[\w-]{43}$/.test(token) ? hash(token) : null;
}

/** The visitor behind this request. Someone new gets a cookie, so only call this when they act. */
export async function identifyVisitor() {
  const known = await currentVisitor();
  if (known) return known;
  const token = randomBytes(32).toString("base64url");
  (await cookies()).set(cookieName, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.AUTH_URL?.startsWith("https:") ?? false,
    path: "/",
    maxAge: 365 * 24 * 60 * 60,
  });
  return hash(token);
}

/** The last address in the header is the one our own proxy added. The ones before it can be made up. */
export async function currentNetwork() {
  const address = (await headers()).get("x-forwarded-for")?.split(",").at(-1)?.trim();
  const secret = process.env.AUTH_SECRET;
  return address && secret ? createHmac("sha256", secret).update(address).digest("base64url") : null;
}

type Visitor = { visitorId: string; networkHash: string | null };

const published = { publishedAt: { not: null } };

/** Every idea on the page, tallest pile first, with how many of its coins are this visitor's. */
export async function readBoard(visitorId: string | null) {
  const rows = await prisma.communityIdea.findMany({
    where: published,
    orderBy: [{ coins: { _count: "desc" } }, { publishedAt: "asc" }, { id: "asc" }],
    select: { id: true, title: true, _count: { select: { coins: true } }, coins: { where: { visitorId: visitorId ?? "" }, select: { slot: true } } },
  });
  const ideas = rows.map(({ _count, coins, ...idea }) => ({ ...idea, coins: _count.coins, mine: coins.length }));
  return { ideas, left: coinsEach - ideas.reduce((used, { mine }) => used + mine, 0) };
}

export type Board = Awaited<ReturnType<typeof readBoard>>;

/** Network addresses are only needed for the hourly limits, so they don't outlive the day. */
async function forgetNetworks() {
  const old = { where: { networkHash: { not: null }, createdAt: { lt: new Date(Date.now() - 24 * hour) } }, data: { networkHash: null } };
  await Promise.all([prisma.communityCoin.updateMany(old), prisma.communityIdea.updateMany(old)]);
}

export async function addCoin(ideaId: string, { visitorId, networkHash }: Visitor) {
  await forgetNetworks();
  const [idea, fromNetwork] = await Promise.all([
    prisma.communityIdea.findFirst({ where: { id: ideaId, ...published }, select: { id: true } }),
    networkHash ? prisma.communityCoin.count({ where: { networkHash, createdAt: { gt: new Date(Date.now() - hour) } } }) : 0,
    // Coins on an idea that was taken off the page come back.
    prisma.communityCoin.deleteMany({ where: { visitorId, idea: { publishedAt: null } } }),
  ]);
  if (!idea) return { status: 404, message: "That idea is no longer here." } as const;
  if (fromNetwork >= hourlyCoinsPerNetwork) return { status: 429, message: "Lots of coins are coming from your network. Try again in an hour." } as const;
  for (let slot = 1; slot <= coinsEach; slot++) {
    const { count } = await prisma.communityCoin.createMany({ data: { visitorId, slot, ideaId, networkHash }, skipDuplicates: true });
    if (count) return { status: 200, board: await readBoard(visitorId) } as const;
  }
  return { status: 409, message: "You’ve used all three coins. Take one back to move it." } as const;
}

export async function takeCoin(ideaId: string, visitorId: string) {
  const coin = await prisma.communityCoin.findFirst({ where: { visitorId, ideaId }, orderBy: { slot: "desc" }, select: { slot: true } });
  if (coin) await prisma.communityCoin.deleteMany({ where: { visitorId, ideaId, slot: coin.slot } });
  return readBoard(visitorId);
}

/** Keeps a suggestion for us to read. It isn't on the page until we publish it. */
export async function suggestIdea(title: string, { visitorId, networkHash }: Visitor) {
  await forgetNetworks();
  const now = Date.now();
  const [today, fromNetwork] = await Promise.all([
    prisma.communityIdea.count({ where: { visitorId, createdAt: { gt: new Date(now - 24 * hour) } } }),
    networkHash ? prisma.communityIdea.count({ where: { networkHash, createdAt: { gt: new Date(now - hour) } } }) : 0,
  ]);
  if (today >= dailySuggestions || fromNetwork >= hourlySuggestionsPerNetwork)
    return { status: 429, message: "That’s a lot of ideas. Send more tomorrow." } as const;
  await prisma.communityIdea.create({ data: { title, visitorId, networkHash } });
  return { status: 201 } as const;
}
