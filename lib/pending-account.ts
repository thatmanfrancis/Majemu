// Kept in memory only, so that someone who has just typed a password isn't asked for it again
// after they confirm their email. Reloading the page clears it.
type PendingAccount = { name: string; email: string; password: string; sentAt: number };

let pending: PendingAccount | null = null;

export const pendingAccount = {
  get: () => pending,
  set: (account: Omit<PendingAccount, "sentAt">) => {
    pending = { ...account, sentAt: Date.now() };
  },
  clear: () => {
    pending = null;
  },
};
