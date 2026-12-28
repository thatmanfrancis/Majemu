import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { KeyboardRoom } from "@/components/desk/keyboard-room";

const objects = {
  key: { width: 574, height: 781, dark: true },
  pen: { width: 792, height: 820, dark: false },
  mail: { width: 863, height: 654, dark: true },
  ring: { width: 762, height: 745, dark: true },
  padlock: { width: 569, height: 794, dark: false },
};

type Props = {
  object: keyof typeof objects;
  title: string;
  children: ReactNode;
  /** What steps aside on a phone while the keyboard is open. */
  more?: ReactNode;
};

/**
 * Every sign-in screen: a headline and a 3D object, and the form. It always fits the window. On a phone the form sits at
 * the bottom and the object fills the room that is left.
 */
export function Screen({ object, title, children, more }: Props) {
  const { width, height, dark } = objects[object];
  return (
    <KeyboardRoom className={`screen ${object}`}>
      <div className="panel" data-dark={dark || undefined}>
        <Image className="object" src={`/objects/${object}.webp`} alt="" width={width} height={height} sizes="(max-width: 760px) 330px, 45vw" priority />
        <Link className="logo" href="/" aria-label="Majemu home page">
          <Image src={dark ? "/majemu_white.png" : "/majemu_black.png"} alt="" width={124} height={40} priority />
        </Link>
        <h1>{title}</h1>
      </div>
      <div className="side">
        <div className="fields">
          {children}
          {more && (
            <div className="more">
              <div>{more}</div>
            </div>
          )}
        </div>
      </div>
    </KeyboardRoom>
  );
}
