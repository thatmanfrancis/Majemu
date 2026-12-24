import Image from "next/image";
import type { CSSProperties } from "react";

// Little scenes for the Why Majemu page. The CSS plays each one once, when it scrolls into view.
const order = (index: number) => ({ "--i": index }) as CSSProperties;

const chat = [
  { mine: false, text: "Please, how much is left again?" },
  { mine: true, text: "Let me scroll up and check" },
  { mine: false, text: "And resend your account number" },
];

/** A messy chat about money that gives way to one invoice link. */
export function ChatDemo() {
  return (
    <div className="chat" role="img" aria-label="Three chat messages asking about a balance and an account number, replaced by one invoice link that shows ₦360,000 left to pay">
      {chat.map(({ mine, text }, index) => (
        <p key={text} className={mine ? "mine" : undefined} style={order(index)}>
          {text}
        </p>
      ))}
      <div className="link" style={order(chat.length)}>
        <Image src="/majemu_white.png" alt="" width={92} height={29} />
        <span>Website redesign</span>
        <b>₦360,000 left</b>
        <i>Open invoice</i>
      </div>
    </div>
  );
}

/** Majemu sends the reminder, then the payment arrives. */
export function ReminderDemo() {
  return (
    <div className="tile night in">
      <div className="say">
        <h2>Let the reminders go out.</h2>
        <p>Majemu does the awkward part for you.</p>
      </div>
      <div className="post" role="img" aria-label="Majemu emails a reminder the day before ₦360,000 is due, and the client pays the next morning">
        <Image src="/objects/mail.webp" alt="" width={863} height={654} sizes="(max-width: 820px) 60vw, 380px" />
        <p style={order(0)}>
          <span>Thursday, 9:00</span>
          <b>Reminder sent: ₦360,000 is due tomorrow</b>
        </p>
        <p style={order(1)}>
          <span>Friday, 8:12</span>
          <b>Payment confirmed: ₦360,000</b>
        </p>
      </div>
    </div>
  );
}
