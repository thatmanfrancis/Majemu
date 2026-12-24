import "server-only";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { cookies, headers } from "next/headers";
import { prisma } from "@/lib/prisma";

const cookieName = "majemu_visitor";
const pageSize = 20;
/** A post hides itself once this many visitors have reported it. */
const reportsToHide = 3;
const hour = 60 * 60 * 1000;
const hourlyReplies = 12;
// Phone networks put many people behind one address, so this is only a stop for floods.
const hourlyPostsPerNetwork = 40;

const hash = (value: string) => createHash("sha256").update(value).digest("base64url");

/** The visitor behind this request, or null if they have never posted, liked or reported. */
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

const visible = { hiddenAt: null } satisfies Prisma.CommunityPostWhereInput;

const postFields = (visitorId: string | null) =>
  ({
    id: true,
    name: true,
    body: true,
    createdAt: true,
    removedAt: true,
    visitorId: true,
    _count: { select: { likes: true } },
    likes: { where: { visitorId: visitorId ?? "" }, select: { postId: true } },
  }) satisfies Prisma.CommunityPostSelect;

type Row = Prisma.CommunityPostGetPayload<{ select: ReturnType<typeof postFields> }>;

const present = ({ visitorId: writer, _count, likes, removedAt, ...post }: Row, visitorId: string | null) => ({
  ...post,
  removed: Boolean(removedAt),
  likes: _count.likes,
  liked: likes.length > 0,
  mine: writer === visitorId,
});

export async function listComments(visitorId: string | null, { sort, page }: { sort: "new" | "liked"; page: number }) {
  const where = { parentId: null, ...visible };
  const newest = [{ createdAt: "desc" }, { id: "desc" }] satisfies Prisma.CommunityPostOrderByWithRelationInput[];
  const [rows, total, own] = await Promise.all([
    prisma.communityPost.findMany({
      where,
      orderBy: sort === "liked" ? [{ likes: { _count: "desc" } }, ...newest] : newest,
      skip: page * pageSize,
      take: pageSize + 1,
      select: { ...postFields(visitorId), replies: { where: visible, orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: 100, select: postFields(visitorId) } },
    }),
    prisma.communityPost.count({ where: { ...where, removedAt: null } }),
    visitorId ? prisma.communityPost.findUnique({ where: { commentBy: visitorId }, select: { id: true } }) : null,
  ]);
  return {
    comments: rows.slice(0, pageSize).map(({ replies, ...comment }) => ({ ...present(comment, visitorId), replies: replies.map((reply) => present(reply, visitorId)) })),
    total,
    more: rows.length > pageSize,
    commented: Boolean(own),
  };
}

type NewPost = { visitorId: string; networkHash: string | null; name: string; body: string; parentId?: string };

export async function addPost({ visitorId, networkHash, name, body, parentId }: NewPost) {
  const now = Date.now();
  // Network addresses are only needed for the limit below, so they don't outlive the day.
  await prisma.communityPost.updateMany({ where: { networkHash: { not: null }, createdAt: { lt: new Date(now - 24 * hour) } }, data: { networkHash: null } });

  const lately = { createdAt: { gt: new Date(now - hour) } };
  const [replies, fromNetwork, parent] = await Promise.all([
    parentId ? prisma.communityPost.count({ where: { visitorId, parentId: { not: null }, ...lately } }) : 0,
    networkHash ? prisma.communityPost.count({ where: { networkHash, ...lately } }) : 0,
    parentId ? prisma.communityPost.findFirst({ where: { id: parentId, parentId: null, removedAt: null, ...visible }, select: { id: true } }) : null,
  ]);
  if (parentId && !parent) return { status: 404, message: "That comment is no longer here." } as const;
  if (replies >= hourlyReplies || fromNetwork >= hourlyPostsPerNetwork) return { status: 429, message: "That’s a lot of posts. Try again in an hour." } as const;

  try {
    const post = await prisma.communityPost.create({
      data: { visitorId, networkHash, name, body, parentId, commentBy: parentId ? null : visitorId },
      select: postFields(visitorId),
    });
    return { status: 201, post: { ...present(post, visitorId), replies: [] } } as const;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
      return { status: 409, message: "You’ve already commented. You can delete your comment and write a new one." } as const;
    throw error;
  }
}

/** Deletes a visitor's own post. One with replies leaves an empty space, so the replies still make sense. */
export async function deletePost(id: string, visitorId: string) {
  return prisma.$transaction(async (tx) => {
    // Hidden posts can't be deleted, or deleting would be a way to post again after breaking the rules.
    const { count } = await tx.communityPost.updateMany({
      where: { id, visitorId, removedAt: null, ...visible },
      data: { removedAt: new Date(), name: "", body: "", commentBy: null },
    });
    const empty = { removedAt: { not: null }, replies: { none: {} } };
    // The second pass clears a deleted comment whose last reply went in the first.
    for (let pass = 0; count && pass < 2; pass++) await tx.communityPost.deleteMany({ where: empty });
    return count > 0;
  });
}

const openPost = (id: string) => prisma.communityPost.findFirst({ where: { id, removedAt: null, ...visible }, select: { id: true } });

export async function setLike(postId: string, visitorId: string, liked: boolean) {
  if (!(await openPost(postId))) return null;
  if (liked) await prisma.communityLike.createMany({ data: { postId, visitorId }, skipDuplicates: true });
  else await prisma.communityLike.deleteMany({ where: { postId, visitorId } });
  return prisma.communityLike.count({ where: { postId } });
}

export async function reportPost(postId: string, visitorId: string) {
  if (!(await openPost(postId))) return false;
  await prisma.communityReport.createMany({ data: { postId, visitorId }, skipDuplicates: true });
  if ((await prisma.communityReport.count({ where: { postId } })) >= reportsToHide)
    await prisma.communityPost.updateMany({ where: { id: postId, approvedAt: null, hiddenAt: null }, data: { hiddenAt: new Date() } });
  return true;
}
