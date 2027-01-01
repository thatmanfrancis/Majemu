import "server-only";
import type { Prisma } from "@prisma/client";
import { contactEmail } from "@/lib/settings";

/** How long a closed account can still be opened again. */
export const daysToReopen = 30;
export const deletedFrom = (closedAt: Date) => new Date(closedAt.getTime() + daysToReopen * 86_400_000);

/** Only businesses whose owner still has an open account. Everything that reads or works for a business asks for this. */
export const openOwner = { owner: { closedAt: null } } satisfies Prisma.BusinessWhereInput;

export const accountClosed = async () => `This account is closed. To open it again, write to ${await contactEmail()}.`;
