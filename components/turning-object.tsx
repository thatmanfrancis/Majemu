"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import { objects, turnFrames, type ObjectName } from "@/lib/objects";

type Props = { name: ObjectName; alt: string; sizes: string };

/**
 * A 3D picture that turns as the page scrolls. The still picture is always there. On larger screens the
 * frames in public/objects/<name> load on the first scroll and are drawn over it, so they never slow the page's first
 * view, and phones never download them.
 */
export function TurningObject({ name, alt, sizes }: Props) {
  const holder = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const { width, height, frame } = objects[name];

  useEffect(() => {
    const element = holder.current,
      surface = canvas.current,
      context = surface?.getContext("2d");
    const { connection } = navigator as Navigator & {
      connection?: { saveData?: boolean };
    };
    if (!element || !surface || !context || connection?.saveData) return;
    if (
      !matchMedia(
        "(min-width: 821px) and (prefers-reduced-motion: no-preference)",
      ).matches
    )
      return;

    let stopped = false,
      asked = false,
      request = 0,
      shown = 0;
    let frames: HTMLImageElement[] = [];

    const draw = () => {
      request = 0;
      const { bottom } = element.getBoundingClientRect();
      const progress = Math.min(
        1,
        Math.max(0, scrollY / Math.max(1, bottom + scrollY - 80)),
      );
      // Frames blend while it moves, but it always comes to rest on a whole one so the edges stay sharp.
      const target = Math.round(progress * (frames.length - 1));
      // A short lag gives the object some weight.
      shown =
        Math.abs(target - shown) < 0.01
          ? target
          : shown + (target - shown) * 0.16;
      const index = Math.floor(shown),
        blend = shown - index;
      context.globalAlpha = 1;
      context.clearRect(0, 0, surface.width, surface.height);
      context.drawImage(frames[index], 0, 0);
      if (blend > 0) {
        context.globalAlpha = blend;
        context.drawImage(frames[index + 1], 0, 0);
      }
      // At rest at the top, the sharper still picture shows instead.
      element.toggleAttribute("data-turning", shown > 0);
      if (shown !== target) wake();
    };
    const wake = () => {
      if (frames.length) request ||= requestAnimationFrame(draw);
      else if (!asked && scrollY > 0) void load();
    };

    const load = async () => {
      asked = true;
      const images = Array.from({ length: turnFrames }, (_, index) => {
        const image = new window.Image();
        image.src = `/objects/${name}/${String(index).padStart(2, "0")}.avif`;
        return image;
      });
      try {
        await Promise.all(images.map((image) => image.decode()));
      } catch {
        return; // The still picture stays.
      }
      if (stopped) return;
      frames = images;
      wake();
    };

    addEventListener("scroll", wake, { passive: true });
    addEventListener("resize", wake);
    wake();
    return () => {
      stopped = true;
      cancelAnimationFrame(request);
      removeEventListener("scroll", wake);
      removeEventListener("resize", wake);
    };
  }, [name]);

  return (
    <div ref={holder} className="object">
      <Image
        src={`/objects/${name}.webp`}
        alt={alt}
        width={width}
        height={height}
        sizes={sizes}
        priority
      />
      <canvas
        ref={canvas}
        width={frame.width}
        height={frame.height}
        aria-hidden="true"
        style={{
          left: `${frame.left}%`,
          top: `${frame.top}%`,
          width: `${frame.across}%`,
        }}
      />
    </div>
  );
}
