/**
 * The cookies that people can say no to. Everything else that Majemu sets is needed for what the person asked for.
 * To add one, such as visit counts, add it here, set its cookies only after `allows` says yes, and list them in the
 * privacy policy. Everyone is then asked again, because nobody has answered for the new one yet.
 */
export const optionalCookies = [
  /** `ask` finishes the question "Can we also …?" in the notice. */
  { id: "settings", ask: "remember your settings" },
] as const;

export type OptionalCookie = (typeof optionalCookies)[number]["id"];

/** Keeps the answers as "settings-1", with 1 for yes and 0 for no. */
export const choicesCookie = "majemu_cookies";
/** People are asked again after six months. */
export const choicesMaxAge = 180 * 24 * 60 * 60;

const answers = (value?: string) => value?.split("_") ?? [];

export const allows = (value: string | undefined, id: OptionalCookie) => answers(value).includes(`${id}-1`);
export const hasAnswered = (value?: string) => optionalCookies.every(({ id }) => answers(value).some((answer) => answer === `${id}-1` || answer === `${id}-0`));
export const writeAnswers = (yes: boolean) => optionalCookies.map(({ id }) => `${id}-${yes ? 1 : 0}`).join("_");

/** The answers in this browser. Use the `cookies` function from Next.js on the server. */
export const savedAnswers = () =>
  document.cookie
    .split("; ")
    .find((cookie) => cookie.startsWith(`${choicesCookie}=`))
    ?.slice(choicesCookie.length + 1);
