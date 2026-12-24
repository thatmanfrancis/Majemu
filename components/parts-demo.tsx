"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

const parts = [
  { name: "Deposit", percent: 20, amount: 240_000 },
  { name: "On delivery", percent: 50, amount: 600_000 },
  { name: "On completion", percent: 30, amount: 360_000 },
];
const naira = (amount: number) => `₦${Math.round(amount).toLocaleString("en-NG")}`;

/** Tap a part to pay it: the coin spins and the balance counts down. */
export function PartsDemo() {
  const [paid, setPaid] = useState([true, false, false]);
  const [spin, setSpin] = useState(0);
  const figure = useRef<HTMLElement>(null);
  const shown = useRef(960_000);
  const left = parts.reduce((total, { amount }, index) => (paid[index] ? total : total + amount), 0);

  useEffect(() => {
    const from = shown.current, started = performance.now();
    if (from === left) return;
    const length = matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 700;
    let frame = 0;
    const count = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - started) / length));
      shown.current = from + (left - from) * (1 - (1 - t) ** 3);
      if (figure.current) figure.current.textContent = naira(shown.current);
      if (t < 1) frame = requestAnimationFrame(count);
    };
    frame = requestAnimationFrame(count);
    return () => cancelAnimationFrame(frame);
  }, [left]);

  const toggle = (index: number) => {
    setPaid((current) => current.map((done, at) => (at === index ? !done : done)));
    setSpin((turns) => turns + 1);
  };

  return (
    <div className="tile day in">
      <div className="say">
        <h2>Get paid in parts.</h2>
        <p>Tap a part to pay it.</p>
      </div>
      <Image className="spin" style={{ rotate: `y ${spin * 360}deg` }} src="/objects/coin.webp" alt="" width={488} height={528} sizes="(max-width: 820px) 120px, 210px" />
      <div className="owed">
        {/* The count writes over this text, so React must always render the same thing. */}
        <strong ref={figure} aria-hidden="true">
          {naira(960_000)}
        </strong>
        <span aria-hidden="true">{left ? "left to pay" : "left. Paid in full."}</span>
        <span className="unseen" role="status">
          {left ? `${naira(left)} left to pay` : "Paid in full"}
        </span>
      </div>
      <div className="cuts">
        {parts.map(({ name, percent, amount }, index) => (
          <button key={name} type="button" aria-pressed={paid[index]} onClick={() => toggle(index)} style={{ flexGrow: percent }}>
            <b>{percent}%</b>
            <span>{name}</span>
            <span>{paid[index] ? "Paid" : naira(amount)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
