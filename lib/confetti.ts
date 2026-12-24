const shades = ["#fff", "#fff", "#d4d4d4", "#9a9a9a", "#5e5e5e"];
const between = (low: number, high: number) => low + Math.random() * (high - low);

/** Fires paper from both lower corners of the canvas. Returns a function that stops it. */
export function throwConfetti(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("2d");
  if (!context) return () => undefined;
  const width = innerWidth;
  const height = innerHeight;
  const density = Math.min(devicePixelRatio || 1, 2);
  canvas.width = width * density;
  canvas.height = height * density;

  // Narrow screens need less sideways speed or the paper flies straight past.
  const spread = Math.min(1.35, width / 900 + 0.2);
  let pieces = Array.from({ length: 190 }, (_, index) => {
    const fromLeft = index % 2 === 1;
    const angle = between(0.95, 1.42);
    const speed = between(0.75, 1.5) * Math.sqrt(height) * 37;
    return {
      x: fromLeft ? -10 : width + 10, y: height * 0.92,
      vx: Math.cos(angle) * speed * (fromLeft ? 1 : -1) * spread, vy: -Math.sin(angle) * speed,
      width: between(6, 12), height: between(9, 18),
      turn: between(0, 6.3), turnSpeed: between(-7, 7), flip: between(0, 6.3), flipSpeed: between(5, 12),
      shade: shades[index % shades.length], delay: between(0, 0.25),
    };
  });

  let last = performance.now();
  let age = 0;
  let frame = requestAnimationFrame(function fall(now) {
    const step = Math.min(0.033, Math.max(0, (now - last) / 1000));
    last = now;
    age += step;
    context.setTransform(density, 0, 0, density, 0, 0);
    context.clearRect(0, 0, width, height);
    for (const piece of pieces) {
      if (age < piece.delay) continue;
      piece.vx *= 1 - 1.1 * step;
      piece.vy = piece.vy * (1 - 1.1 * step) + 980 * step;
      piece.x += (piece.vx + Math.sin(piece.flip) * 26) * step;
      piece.y += piece.vy * step;
      piece.turn += piece.turnSpeed * step;
      piece.flip += piece.flipSpeed * step;
      context.save();
      context.translate(piece.x, piece.y);
      context.rotate(piece.turn);
      context.scale(1, Math.cos(piece.flip));
      context.fillStyle = piece.shade;
      context.fillRect(-piece.width / 2, -piece.height / 2, piece.width, piece.height);
      context.restore();
    }
    pieces = pieces.filter((piece) => piece.y < height + 30 || piece.vy < 0);
    if (pieces.length) frame = requestAnimationFrame(fall);
  });
  return () => cancelAnimationFrame(frame);
}
