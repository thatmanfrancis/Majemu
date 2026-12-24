import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

const objects = {
  key: { width: 574, height: 781, dark: true },
  pen: { width: 792, height: 820, dark: false },
  mail: { width: 863, height: 654, dark: true },
  ring: { width: 762, height: 745, dark: true },
  padlock: { width: 569, height: 794, dark: false },
};

/** Every sign-in screen: a headline and a 3D object on one side, and the form on the other. */
export function Screen({ object, title, children }: { object: keyof typeof objects; title: string; children: ReactNode }) {
  const { width, height, dark } = objects[object];
  return (
    <main className={`screen ${object}`}>
      <div className="panel" data-dark={dark || undefined}>
        <Link className="logo" href="/" aria-label="Majemu home page">
          <Image src={dark ? "/majemu_white.png" : "/majemu_black.png"} alt="" width={124} height={40} priority />
        </Link>
        <Image className="object" src={`/objects/${object}.webp`} alt="" width={width} height={height} sizes="(max-width: 760px) 240px, 45vw" priority />
        <h1>{title}</h1>
      </div>
      <div className="side">
        <div className="fields">{children}</div>
      </div>
    </main>
  );
}
