import Image from "next/image";
import Link from "next/link";
import { CookieChoicesButton } from "@/components/cookie-notice";
import { InstallButton } from "@/components/install";
import { careers, navigation, policies } from "@/components/navigation";
import { company } from "@/lib/company";

const links = (places: typeof navigation) =>
  places.map(({ href, label }) => (
    <li key={href}>
      <Link href={href}>{label}</Link>
    </li>
  ));

export default function Footer() {
  return (
    <footer data-tone="dark">
      <div className="foot">
        <InstallButton className="get-app" label="Install Majemu">
          <span className="get-words">
            <span className="get-title">One tap from your home screen.</span>
            <span className="get-go">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M12 3v12M7 10.5l5 5 5-5M4 20h16" />
              </svg>
              Install
            </span>
          </span>
          {/* A phone's home screen, with Majemu dropping into the empty place. */}
          <span className="get-phone" aria-hidden="true">
            {Array.from({ length: 12 }, (_, index) => (
              <i key={index}>{index === 4 && <Image src="/icons/192.png" alt="" width={64} height={64} />}</i>
            ))}
          </span>
        </InstallButton>
        <nav aria-label="Footer">
          <div>
            <h2>Majemu</h2>
            <ul>{links([...navigation, careers])}</ul>
          </div>
          <div>
            <h2>The rules</h2>
            <ul>
              {links(policies)}
              <li>
                <CookieChoicesButton />
              </li>
            </ul>
          </div>
          {company.email && (
            <div>
              <h2>Talk to us</h2>
              <ul>
                <li>
                  <a href={`mailto:${company.email}`}>{company.email}</a>
                </li>
              </ul>
            </div>
          )}
        </nav>
      </div>
      <p className="made">Built in Nigeria. © {new Date().getFullYear()} Majemu</p>
      <div className="mark">
        <Image src="/majemu_white.png" alt="" width={1470} height={465} sizes="90vw" />
      </div>
    </footer>
  );
}
