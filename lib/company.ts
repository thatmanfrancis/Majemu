// Business details for the policy pages. The registered name, CAC number, street address and contact address can change at /admin/settings, so read them from lib/settings.ts.
export const company = {
  /** An inbox that somebody reads. Used until an admin saves another one, so show `contactEmail` from lib/settings.ts instead. */
  email: "hello@getmajemu.com",
  /** Where Majemu is based, for the policies. */
  location: "Lagos State, Nigeria",
  /** How many days a new subscriber has to change their mind and get a full refund. */
  refundDays: 14,
  policiesUpdated: "1 January 2027",
};
