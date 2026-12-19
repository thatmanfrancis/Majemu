import Image from "next/image";
import Link from "next/link";

const navigation = [
  { label: "Why Majemu", href: "/why-majemu" },
  { label: "Community", href: "/community" },
  { label: "Company", href: "/company" },
];

export default function Header() {
  return (
    <header className="px-3 pt-3 sm:px-4">
      <div className="bg-white">
        <div className="mx-auto box-border grid min-h-16 max-w-6xl grid-cols-[1fr_auto] items-center gap-x-4 px-4 py-3 sm:px-8 md:grid-cols-[1fr_auto_1fr] md:gap-x-8">
          <Link href="/" className="col-start-1 row-start-1 w-fit rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4">
            <Image src="/majemu_black.png" alt="Majemu" width={126} height={40} className="block h-auto w-24 sm:w-28" />
          </Link>
          <nav aria-label="Main navigation" className="col-span-2 row-start-2 m-0 flex max-w-none flex-wrap items-center gap-x-5 gap-y-2 border-0 p-0 pt-3 text-[0.8125rem] md:col-span-1 md:col-start-2 md:row-start-1 md:gap-x-7 md:pt-0">
            {navigation.map(({ href, label }) => (
              <Link key={href} href={href} className="rounded-sm py-1 font-medium text-black no-underline hover:text-neutral-600 focus-visible:outline-2 focus-visible:outline-offset-4">
                {label}
              </Link>
            ))}
          </nav>
          <Link href="/#join-waitlist" className="col-start-2 row-start-1 justify-self-end rounded-sm bg-black px-4 py-2 text-[0.8125rem] font-medium whitespace-nowrap text-white no-underline hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black md:col-start-3">
            Join waitlist
          </Link>
        </div>
      </div>
    </header>
  );
}
