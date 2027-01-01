import Image from "next/image";
import { Closing, RisingHeading } from "@/components/closing";
import { FeatureTiles, type Feature } from "@/components/feature-tiles";
import { StructuredData } from "@/components/structured-data";
import { WaitlistButton } from "@/components/waitlist-dialog";
import { publicDetails } from "@/lib/settings";
import { pageMetadata, questionsGraph, siteDescription, siteGraph, siteUrl } from "@/lib/site";

export const metadata = pageMetadata({
  path: "/",
  title: "Majemu | Invoices for Nigerian freelancers and small businesses",
  description: "Send one invoice and let it run. Split it into parts or repeat it every month. Majemu emails the reminders and keeps the balance right until it’s paid.",
  picture: "home",
});

// Everything below is example data for the pictures on this page.
const reference = "MJM-4F9A21C07BE3D658";
const credits = [
  ["Transfer from A. Bello", "₦15,000"],
  ["POS settlement", "₦82,400"],
  ["Transfer, no narration", "₦40,000"],
  ["Refund, airtime", "₦2,000"],
  ["Transfer from C. Eze", "₦120,000"],
  [reference, "₦600,000"],
  ["Interest", "₦318"],
  ["Transfer from T. Musa", "₦25,000"],
  ["POS settlement", "₦61,150"],
  ["Transfer, “for the thing”", "₦600,000"],
];
const slips = [
  [
    ["Deposit", "₦240,000", "k"],
    ["Final payment", "₦85,000", ""],
    ["Milestone 2", "₦600,000", "o"],
    ["Retainer", "₦150,000", "k"],
    ["Balance", "₦360,000", ""],
    ["Deposit", "₦75,000", "o"],
    ["On delivery", "₦420,000", "k"],
    ["Retainer", "₦200,000", ""],
  ],
  [
    ["On completion", "₦310,000", ""],
    ["Deposit", "₦500,000", "o"],
    ["Balance", "₦125,000", "k"],
    ["Milestone 1", "₦90,000", ""],
    ["Final payment", "₦640,000", "k"],
    ["Deposit", "₦180,000", ""],
    ["Milestone 3", "₦275,000", "o"],
    ["Balance", "₦50,000", "k"],
  ],
];

// One retainer, set up once. A reminder only goes out when the invoice is still unpaid.
const months = [
  { name: "January", short: "Jan", reminded: true, paid: 9 },
  { name: "February", short: "Feb", reminded: false, paid: 3 },
  { name: "March", short: "Mar", reminded: false, paid: 6 },
  { name: "April", short: "Apr", reminded: true, paid: 8 },
  { name: "May", short: "May", reminded: false, paid: 2 },
  { name: "June", short: "Jun", reminded: true, paid: 10 },
].map(({ name, short, reminded, paid }) => ({
  name,
  events: reminded
    ? [[`1 ${short}`, "Invoice emailed"], [`8 ${short}`, "Reminder emailed"], [`${paid} ${short}`, "Paid"]]
    : [[`1 ${short}`, "Invoice emailed"], [`${paid} ${short}`, "Paid"], [`8 ${short}`, "No reminder needed"]],
}));

const statement =
  "Majemu never holds your money. Clients transfer straight to your bank account. They don’t need to sign up. You both see the same record of what was agreed, what was paid and what’s left.";

const features = [
  { title: "Quotes", detail: "Send the price first. Same kind of link." },
  { title: "Receipts", detail: "One for every payment you confirm." },
  { title: "Reminders", detail: "Sent a day or two before a payment is due." },
  { title: "Retainers", detail: "Set up once, then a new invoice every month." },
  { title: "VAT and discounts", detail: "Worked out for you, to the kobo." },
  { title: "Your team", detail: "Give each person their own level of access." },
] satisfies Feature[];

const questions = [
  {
    question: "Is Majemu a bank or a payment processor?",
    answer: "No. Clients transfer to your own bank account. Majemu keeps track of what was agreed and what has been paid.",
  },
  {
    question: "What if my client forgets the reference?",
    answer: "The payment waits for you to check. You can match it to the right invoice and confirm it yourself.",
  },
  {
    question: "Do I have to connect my bank?",
    answer: "No. You can confirm payments by hand. Connecting your bank lets Majemu look for matches for you.",
  },
  { question: "Can clients pay by card?", answer: "Not yet. Majemu is starting with bank transfers in naira." },
];

export default async function Home() {
  return (
    <>
      <StructuredData graph={[
          ...siteGraph(await publicDetails()),
          {
            "@type": "SoftwareApplication",
            name: "Majemu",
            url: siteUrl,
            description: siteDescription,
            applicationCategory: "BusinessApplication",
            operatingSystem: "Any device with a web browser",
            featureList: features.map(({ title }) => title),
            publisher: { "@id": `${siteUrl}/#organization` },
          },
          questionsGraph(questions),
        ]} />
      <section className="stage" aria-label="How an invoice gets paid in parts">
        <div className="pin">
          <div className="paper-light"></div>
          <div className="copy">
            <div className="step hero">
              <h1>
                <span className="line">
                  <span>Send one invoice.</span>
                </span>{" "}
                <span className="line">
                  <span>Let it run.</span>
                </span>
              </h1>
              <p>Split it into parts, or have it go out every month. Majemu emails the reminders and keeps the balance right until it’s paid.</p>
              <WaitlistButton>Join the waitlist</WaitlistButton>
            </div>
            <div className="step">
              <h2>Write it once.</h2>
              <p>Add your client, the work, VAT and any discount. The totals work themselves out.</p>
            </div>
            <div className="step">
              <h2>Split it how you agreed.</h2>
              <p>A deposit, a milestone, a final payment. Each part gets its own amount and due date.</p>
            </div>
            <div className="step">
              <h2>Watch it come in.</h2>
              <p>Your client pays by bank transfer from the same link. Each confirmed payment brings the balance down.</p>
            </div>
            <div className="step">
              <h2>Settled, with receipts.</h2>
              <p>Every payment leaves a receipt that you and your client can both open.</p>
            </div>
            <p className="balance" aria-hidden="true">
              <span>Balance</span>
              <b data-balance>₦1,200,000</b>
            </p>
          </div>
          <div className="sheet-wrap" aria-hidden="true">
            <div className="sheet">
              <div className="slice s1">
                <div className="doc">
                  <div className="row">
                    <Image src="/majemu_black.png" alt="" width={92} height={29} />
                    <span>MJM-INV-000042</span>
                  </div>
                  <h3>Website redesign</h3>
                </div>
                <div className="part">
                  <b>20%</b>
                  <span>Deposit</span>
                  <i>₦240,000</i>
                  <em>Due 6 Jan</em>
                </div>
                <div className="part paid">
                  <b>20%</b>
                  <span>Deposit</span>
                  <i>₦240,000</i>
                  <em>Paid</em>
                </div>
              </div>
              <div className="slice s2">
                <div className="doc">
                  <ul>
                    <li>
                      <span>Research and structure</span>
                      <span>₦200,000</span>
                    </li>
                    <li>
                      <span>Interface design</span>
                      <span>₦450,000</span>
                    </li>
                    <li>
                      <span>Development</span>
                      <span>₦400,000</span>
                    </li>
                    <li>
                      <span>Launch and handover</span>
                      <span>₦150,000</span>
                    </li>
                  </ul>
                </div>
                <div className="part">
                  <b>50%</b>
                  <span>On delivery</span>
                  <i>₦600,000</i>
                  <em>Due 2 Feb</em>
                </div>
                <div className="part paid">
                  <b>50%</b>
                  <span>On delivery</span>
                  <i>₦600,000</i>
                  <em>Paid</em>
                </div>
              </div>
              <div className="slice s3">
                <div className="doc">
                  <div className="row total">
                    <span>Total</span>
                    <b>₦1,200,000</b>
                  </div>
                  <div className="row">
                    <span>Balance</span>
                    <span data-balance>₦1,200,000</span>
                  </div>
                  <p className="settled">Paid in full</p>
                </div>
                <div className="part">
                  <b>30%</b>
                  <span>On completion</span>
                  <i>₦360,000</i>
                  <em>Due 27 Feb</em>
                </div>
                <div className="part paid">
                  <b>30%</b>
                  <span>On completion</span>
                  <i>₦360,000</i>
                  <em>Paid</em>
                </div>
              </div>
            </div>
          </div>
          <p className="hint" aria-hidden="true">
            Scroll
          </p>
        </div>
      </section>

      <section className="matching" data-tone="light">
        <div className="pin">
          <div>
            <h2>Find the right payment in a busy account.</h2>
            <p>
              Each payment carries its own reference. Connect your bank and Majemu looks for that reference and the amount. Anything it isn’t sure
              about waits for you.
            </p>
          </div>
          <div className="feed">
            <p className="note">Example account activity</p>
            <ol>
              {credits.map(([narration, amount], index) => (
                <li key={index} className={narration === reference ? "hit" : undefined}>
                  <span>{narration}</span>
                  <b>{amount}</b>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section className="statement" data-tone="light">
        <p>
          {statement.split(" ").map((word, index) => (
            <span key={index}>{word} </span>
          ))}
        </p>
      </section>

      <section className="client card-in" data-tone="dark" aria-label="What your client sees">
        <div className="pin">
          <ol className="caps">
            <li>
              <h2>Your client taps a link.</h2>
              <p>It opens in the browser. There’s no app to install and no account to create.</p>
            </li>
            <li>
              <h2>They pay a part, or all of it.</h2>
              <p>The next installment is ready to pay. Clearing the full balance is one tap away.</p>
            </li>
            <li>
              <h2>They tell you it’s sent.</h2>
              <p>Once the transfer is confirmed, the balance updates and the receipt is there for both of you.</p>
            </li>
          </ol>
          <div className="phone" aria-hidden="true">
            <i className="key action" />
            <i className="key up" />
            <i className="key down" />
            <i className="key power" />
            <div className="glass">
              <div className="screen">
                <div className="status">
                  <b>9:41</b>
                  <i className="island" />
                  <span>
                    <svg viewBox="0 0 18 12" fill="currentColor">
                      <rect y="8" width="3" height="4" rx="1" />
                      <rect x="5" y="5.5" width="3" height="6.5" rx="1" />
                      <rect x="10" y="3" width="3" height="9" rx="1" />
                      <rect x="15" width="3" height="12" rx="1" />
                    </svg>
                    <svg viewBox="0 0 17 12" fill="none" stroke="currentColor" strokeWidth="1.9">
                      <path d="M1 4.3a10.8 10.8 0 0 1 15 0M3.7 7.2a6.9 6.9 0 0 1 9.6 0" />
                      <path d="M8.5 11.6l2.2-2.3a3.2 3.2 0 0 0-4.4 0z" fill="currentColor" stroke="none" />
                    </svg>
                    <svg viewBox="0 0 27 13">
                      <rect x=".5" y=".5" width="23" height="12" rx="3.8" fill="none" stroke="currentColor" opacity=".4" />
                      <rect x="2" y="2" width="16.5" height="9" rx="2.4" fill="currentColor" />
                      <path d="M25 4.5v4a2.2 2.2 0 0 0 0-4z" fill="currentColor" opacity=".5" />
                    </svg>
                  </span>
                </div>
                <div className="view">
                  <div className="roll">
                    <div className="pg">
                      <div className="row">
                        <Image src="/majemu_black.png" alt="" width={92} height={29} />
                        <span>MJM-INV-000042</span>
                      </div>
                      <p>From Your business</p>
                      <h3>Website redesign</h3>
                      <div className="bars">
                        <i>
                          <span>Deposit</span>
                          <span>Paid</span>
                        </i>
                        <i>
                          <span>On delivery</span>
                          <span>Due now</span>
                        </i>
                        <i>
                          <span>On completion</span>
                          <span>Later</span>
                        </i>
                      </div>
                      <dl>
                        <dt>Total</dt>
                        <dd>₦1,200,000</dd>
                        <dt>Paid</dt>
                        <dd>₦240,000</dd>
                        <dt>Balance</dt>
                        <dd>₦960,000</dd>
                      </dl>
                    </div>
                    <div className="pg">
                      <p>Due now</p>
                      <strong>₦600,000</strong>
                      <p>On delivery, 50%</p>
                      <span className="tap">Pay this part</span>
                      <span className="tap alt">Pay full balance</span>
                      <dl>
                        <dt>Account</dt>
                        <dd>0123456789</dd>
                        <dt>Name</dt>
                        <dd>Your business</dd>
                        <dt>Reference</dt>
                        <dd className="ref">MJM-4F9A21C07BE3D658</dd>
                      </dl>
                    </div>
                    <div className="pg ok">
                      <svg
                        viewBox="0 0 64 64"
                        width="72"
                        height="72"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="7"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M10 34l15 17L54 13" />
                      </svg>
                      <p>Transfer confirmed</p>
                      <strong>₦600,000</strong>
                      <dl>
                        <dt>Balance</dt>
                        <dd>₦360,000</dd>
                        <dt>Receipt</dt>
                        <dd>Ready</dd>
                      </dl>
                      <span className="tap">View receipt</span>
                    </div>
                  </div>
                </div>
                <div className="address">
                  <svg viewBox="0 0 10 13" fill="currentColor">
                    <path d="M2 5V3.6a3 3 0 0 1 6 0V5h.4c.6 0 1.1.5 1.1 1.1v5c0 .6-.5 1.1-1.1 1.1H1.6A1.1 1.1 0 0 1 .5 11V6.100C.5 5.500 1 5 1.600 5zm1.300 0h3.400V3.600a1.700 1.700 0 0 0-3.400 0z" />
                  </svg>
                  Majemu invoice
                </div>
                <i className="home" />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="repeat" data-tone="light">
        <div className="pin">
          <div>
            <h2>Set it up once. It carries on.</h2>
            <p>
              Pick the amount and the day. Majemu makes a new invoice each month, emails it to your client and reminds them before it’s due.
              It keeps going until you pause it.
            </p>
            <dl className="tally" aria-hidden="true">
              <div>
                <dt>Set up by you</dt>
                <dd>1</dd>
              </div>
              <div>
                <dt>Sent by Majemu</dt>
                <dd data-sent>{months.length}</dd>
              </div>
            </dl>
          </div>
          <div className="deck" aria-hidden="true">
            {months.map(({ name, events }) => (
              <div className="month" key={name}>
                <h3>
                  {name}
                  <span>₦150,000</span>
                </h3>
                <p>Monthly retainer</p>
                <ul>
                  {events.map(([date, event]) => (
                    <li key={event}>
                      <span>{date}</span>
                      <b>{event}</b>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="ticker" data-tone="light" aria-hidden="true">
        {slips.map((lane, index) => (
          <div key={index}>
            {lane.map(([title, amount, shade], slip) => (
              <span key={slip} className={shade || undefined}>
                {title}
                <b>{amount}</b>
              </span>
            ))}
          </div>
        ))}
      </div>

      <section className="features" data-tone="light">
        <RisingHeading>Everything around the invoice.</RisingHeading>
        <FeatureTiles features={features} />
      </section>

      <section className="faq" data-tone="light">
        <RisingHeading>Questions people ask first.</RisingHeading>
        <div>
          {questions.map(({ question, answer }, index) => (
            <details key={question} open={index === 0}>
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>

      <Closing>Be one of the first to send one.</Closing>
    </>
  );
}
