import type { Metadata } from "next";
import { Icon, type Sign } from "@/components/admin/icons";
import { Top } from "@/components/admin/list-parts";
import { SettingsForm } from "@/components/admin/settings";
import { readConnections, readTimer } from "@/lib/admin/connections";
import { requireAdmin } from "@/lib/admin/session";
import { showTime } from "@/lib/dash/display";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requireAdmin();
  const [settings, timer] = await Promise.all([getSettings(), readTimer()]);
  const { email, bank, google, apple, open, admins } = readConnections();
  const connections: { name: string; icon: Sign; on: boolean; text: string }[] = [
    { name: "Email", icon: "mail", on: Boolean(email), text: email ? `Sends from ${email}` : "Not set up, so no email goes out" },
    { name: "Timer", icon: "clock", on: timer.working, text: timer.ranAt ? `Last ran ${showTime(timer.ranAt)}` : "Hasn’t run, so reminders and campaigns wait" },
    { name: "Bank checks", icon: "shop", on: bank, text: bank ? "Mono is connected" : "Mono isn’t set up" },
    { name: "Google sign-in", icon: "people", on: google, text: google ? "On" : "Not set up" },
    { name: "Apple sign-in", icon: "people", on: apple, text: apple ? "On" : "Not set up" },
    { name: "The app", icon: open ? "unlock" : "lock", on: open, text: open ? "Open to everyone" : "Hidden until launch" },
  ];
  return (
    <>
      <Top trail={[{ name: "Settings" }]} />
      <section className="list">
        <h1 className="unseen">Settings</h1>
        <p className="soft">Changes here work straight away, for everyone.</p>
        <div className="set">
          <SettingsForm settings={settings} />
          <aside>
            <h2>Connections</h2>
            <ul>
              {connections.map(({ name, icon, on, text }) => (
                <li key={name} className="line">
                  <span className="sq">
                    <Icon name={icon} />
                  </span>
                  <span>
                    <b>{name}</b>
                    <small>{text}</small>
                  </span>
                  <span className={on ? "lamp on" : "lamp"}>{on ? "On" : "Off"}</span>
                </li>
              ))}
            </ul>
            <h2>Who can open the admin</h2>
            <ul className="admins">
              {admins.map((one) => (
                <li key={one}>{one}</li>
              ))}
            </ul>
            <p className="soft">These, the keys and the sending address change on the server only, so that someone who gets into an admin’s account can’t take them.</p>
          </aside>
        </div>
      </section>
    </>
  );
}
