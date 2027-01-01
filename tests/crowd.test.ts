import assert from "node:assert/strict";
import { test } from "node:test";
import { packCrowd, pageNumbers, type Dot } from "@/lib/admin/crowd";

const sizes = { a: 110, b: 60, c: 9, d: 0 };
const dots = Object.entries(sizes).flatMap(([key, people]) => Array.from({ length: people }, (_, index): Dot => ({ id: key + index, name: "x", in: { role: key, country: "x", joined: "x" } })));
const groups = Object.entries(sizes).map(([key, people]) => ({ key, name: key, people, size: people }));

test("dots in a circle don't cover each other, and circles fit beside each other", () => {
  const { shown, spots, places, dot } = packCrowd(dots, groups, "role");
  assert.deepEqual(shown.map(({ key }) => key), ["a", "b", "c"]);
  const first = spots.slice(0, 110).map((spot) => spot!);
  const nearest = Math.min(...first.flatMap((one, at) => first.slice(at + 1).map((other) => Math.hypot(one.x - other.x, one.y - other.y))));
  assert.ok(nearest > 0.85, String(nearest));
  // On a stage 1000 wide, with the size that its width allows.
  const size = Number(dot.match(/([\d.]+)cqw/)![1]) * 10;
  const edge = (key: string, from: number, to: number, side: 1 | -1) => parseFloat(places.get(key)!.x) * 10 + side * (Math.max(...spots.slice(from, to).map((spot) => side * spot!.x)) + 0.5) * size;
  assert.ok(edge("a", 0, 110, -1) > 0);
  assert.ok(edge("a", 0, 110, 1) < edge("b", 110, 170, -1));
  assert.ok(edge("b", 110, 170, 1) < edge("c", 170, 179, -1));
  assert.ok(edge("c", 170, 179, 1) < 1000);
});

test("picking a group leaves only its dots, in the middle", () => {
  const { spots, places } = packCrowd(dots, groups, "role", "b");
  assert.equal(spots.filter(Boolean).length, 60);
  assert.equal(places.get("b")?.x, "50.0%");
  assert.equal(packCrowd([], [], "role").spots.length, 0);
});

test("page numbers keep the ends and the neighbours", () => {
  assert.deepEqual(pageNumbers(1, 2), [1, 2]);
  assert.deepEqual(pageNumbers(5, 9), [1, null, 4, 5, 6, null, 9]);
  assert.deepEqual(pageNumbers(9, 9), [1, null, 8, 9]);
});
