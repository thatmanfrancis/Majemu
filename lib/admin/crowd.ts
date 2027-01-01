/** Ways to group the waitlist, in the order of the buttons. */
export const groupings = ["role", "country", "joined"] as const;
export type Grouping = (typeof groupings)[number];

/** People and the size that search leaves of them. `key` is what the address bar holds. */
export type Group = { key: string; name: string; people: number; size: number };
/** One dot, and the group it belongs to under each grouping. */
export type Dot = { id: string; name: string; in: Record<Grouping, string> };

const spread = 0.58;
/** How many dots wide a circle of this many is. */
const across = (dots: number) => 2 * spread * Math.sqrt(dots) + 1;

/**
 * Where everything goes on the blue stage. Each group is a circle of dots, packed like the seeds of a sunflower.
 * `wide` lays the circles in a row. `tall` is for a phone, two to a row. Positions inside a circle are in dots, so CSS can size them.
 */
export function packCrowd(dots: Dot[], groups: Group[], by: Grouping, pick?: string) {
  const shown = groups.filter(({ key, people }) => (pick ? key === pick : people > 0));
  const sizes = new Map(shown.map(({ key }) => [key, 0]));
  const spots = dots.map((dot) => {
    const at = sizes.get(dot.in[by]);
    if (at === undefined) return null;
    sizes.set(dot.in[by], at + 1);
    const far = spread * Math.sqrt(at + 0.4);
    const turn = at * 2.39996;
    return { x: +(far * Math.cos(turn)).toFixed(2), y: +(far * Math.sin(turn)).toFixed(2) };
  });

  const widths = shown.map(({ key }) => across(sizes.get(key)!) + 3);
  const whole = widths.reduce((sum, width) => sum + width, 0) || 1;
  const widest = Math.max(1, ...shown.map(({ key }) => across(sizes.get(key)!)));
  const rows = Math.max(1, Math.ceil(shown.length / 2));
  const tall = pick ? 320 : 364 / rows;

  const places = new Map<string, { x: string; phoneX: string; phoneY: string; phoneLabel: string }>();
  let left = 0;
  shown.forEach(({ key }, index) => {
    const x = ((left + widths[index] / 2) / whole) * 94 + 3;
    left += widths[index];
    const alone = index === shown.length - 1 && index % 2 === 0;
    const top = 88 + tall * Math.floor(index / 2);
    places.set(key, {
      x: `${x.toFixed(1)}%`,
      phoneX: alone ? "50%" : index % 2 ? "74%" : "26%",
      phoneY: `${Math.round(top + (pick ? tall : tall - 38) / 2)}px`,
      phoneLabel: `${Math.round(top + tall - 42)}px`,
    });
  });

  // The smaller of what fits the height, what fits the width, and a size that still looks like a crowd.
  const most = pick ? 46 : 30;
  return {
    shown,
    spots,
    places,
    dot: `min(${most}px, ${((pick ? 320 : 290) / widest).toFixed(2)}px, ${(94 / whole).toFixed(3)}cqw)`,
    phoneDot: `min(${most}px, ${((pick ? tall : tall - 42) / widest).toFixed(2)}px, ${((pick || shown.length === 1 ? 90 : 45) / widest).toFixed(3)}cqw)`,
  };
}

/** Page numbers to offer: the ends, the one you're on, and its neighbours. A null is a gap. */
export function pageNumbers(page: number, pages: number) {
  const near = [...new Set([1, page - 1, page, page + 1, pages])].filter((one) => one >= 1 && one <= pages).sort((one, other) => one - other);
  return near.flatMap((one, index) => (index && one - near[index - 1] > 1 ? [null, one] : [one]));
}
