// Business details for the policy pages. While any of the first three is null, the pages say that they are a draft.
export const company = {
  /** The registered business name, or your own full name if you trade as yourself. */
  legalName: null as string | null,
  /** An inbox that somebody reads. */
  email: "hello@getmajemu.com" as string | null,
  address: null as string | null,
  /** The CAC number, if the business is registered. */
  registration: null as string | null,
  /** How many days a new subscriber has to change their mind and get a full refund. */
  refundDays: 14,
  policiesUpdated: "23 December 2026",
};

export const policiesAreDraft = !company.legalName || !company.email || !company.address;
