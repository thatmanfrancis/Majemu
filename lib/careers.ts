/** Where applications go. */
export const jobsEmail = "jobs@getmajemu.com";

export type Job = {
  /** Also the end of the link that opens the job, as in /careers#social-media-manager. */
  id: string;
  title: string;
  where: string;
  type: string;
  pay: string;
  about: string;
  duties: string[];
  apply: string;
};

/** The open roles on /careers. Take one out when it's filled. */
export const jobs: Job[] = [
  {
    id: "social-media-manager",
    title: "Social media manager",
    where: "Remote, anywhere in the world",
    type: "Contract",
    pay: "₦150,000 to ₦200,000 a month",
    about: "You’ll run Majemu’s social pages and help freelancers and small businesses in Nigeria find out about us.",
    duties: [
      "Make short posts and videos that show what Majemu does",
      "Answer comments and messages like a person, not a company",
      "Bring freelancers and small businesses to our waitlist",
    ],
    apply: "Email us three posts you’re proud of, from any page or brand, even your own. Tell us which one you’d make again and why.",
  },
];
