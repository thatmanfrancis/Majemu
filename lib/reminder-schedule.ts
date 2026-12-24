type Schedule = {
  dueDate: Date | null;
  reminderDaysBefore: number[];
  installments: { id: string; dueDate: Date | null; requiresRelease: boolean }[];
};

const day = 86_400_000;
/** 9 AM in Nigeria (UTC+1). Due dates are stored as midnight UTC. */
const sendAt = 8 * 60 * 60_000;

/** When to remind the client about each payment. Times that have already passed are left out. */
export function plannedReminders({ dueDate, reminderDaysBefore, installments }: Schedule, now: Date) {
  const dated = installments.filter((installment) => installment.dueDate);
  // A part the seller still has to release isn't due on its date yet, so it gets no automatic reminder.
  const payments = dated.length ? dated.filter((installment) => !installment.requiresRelease) : [{ id: null, dueDate }];

  const planned = new Map<number, string | null>();
  for (const { id, dueDate } of payments) {
    if (!dueDate) continue;
    for (const days of reminderDaysBefore) {
      const time = dueDate.getTime() - days * day + sendAt;
      if (time <= now.getTime()) continue;
      // Two parts can share a reminder day. One email then covers the whole invoice.
      planned.set(time, planned.has(time) ? null : id);
    }
  }
  return [...planned].map(([time, installmentId]) => ({ scheduledAt: new Date(time), installmentId }));
}
