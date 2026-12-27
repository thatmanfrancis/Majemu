"use client";

import { useRef, useState, type CSSProperties } from "react";
import type { Board } from "@/lib/community";

const hands = ["You’ve used all three coins.", "You have 1 coin left.", "You have 2 coins left.", "You have 3 coins."];
const tones = ["black", "white", "grey"];
/** Piles are drawn to scale once the tallest has more coins than this. */
const tallest = 8;

/** Ideas with a pile of coins on each. A visitor has three coins to put down, move or take back. */
export function CoinBoard({ first }: { first: Board }) {
  const [board, setBoard] = useState(first);
  const [error, setError] = useState("");
  // Taps are sent one at a time. `saved` is what the server last said.
  const saved = useRef(first),
    queue = useRef(Promise.resolve()),
    waiting = useRef(0);
  const { ideas, left } = board;

  const change = (id: string, by: 1 | -1) => {
    setError("");
    setBoard((now) => ({
      left: now.left - by,
      ideas: now.ideas.map((idea) => (idea.id === id ? { ...idea, coins: idea.coins + by, mine: idea.mine + by } : idea)),
    }));
    waiting.current++;
    queue.current = queue.current.then(async () => {
      const response = await fetch(`/api/community/ideas/${id}/coin`, { method: by > 0 ? "POST" : "DELETE" }).catch(() => null);
      const answer = (await response?.json().catch(() => null)) as { board?: Board; message?: string } | null;
      if (answer?.board) {
        const coins = new Map(answer.board.ideas.map((idea) => [idea.id, idea]));
        // Keep the order on screen, so a pile never jumps away from the finger that tapped it.
        saved.current = { left: answer.board.left, ideas: saved.current.ideas.flatMap(({ id }) => coins.get(id) ?? []) };
      } else setError(answer?.message ?? "That coin didn’t land. Check your connection and try again.");
      if (--waiting.current === 0) setBoard(saved.current);
    });
  };

  const others = ideas.map(({ coins, mine }) => coins - mine),
    most = Math.max(tallest, ...others);
  return (
    <>
      <section className="coins-top" data-tone="light">
        <h1>Put your coin on what we build next.</h1>
        <div>
          <p className="hand" aria-hidden="true">
            {[1, 2, 3].map((coin) => (
              <span key={coin} className={coin > left ? "used" : undefined}>
                ₦
              </span>
            ))}
          </p>
          <p className="left" role="status">
            {hands[left]}
          </p>
          <p>Everyone gets three, and they cost nothing. The tallest pile is what we look at first.</p>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </div>
      </section>
      <ul className="piles" data-tone="light">
        {ideas.map(({ id, title, coins, mine }, index) => {
          const drawn = others[index] && Math.max(1, Math.round((others[index] / most) * tallest));
          return (
            <li key={id}>
              <div className="pile">
                <p>
                  {coins.toLocaleString("en-NG")}
                  <span className="sr">{coins === 1 ? " coin" : " coins"}</span>
                </p>
                <div aria-hidden="true">
                  {Array.from({ length: drawn + mine }, (_, coin) => (
                    <span
                      key={coin}
                      className={tones[(coin + index) % tones.length]}
                      style={{ zIndex: coin + 1, "--wait": coin < first.ideas[index]?.coins ? `${coin * 60 + index * 90}ms` : "0ms" } as CSSProperties}
                    >
                      <i>₦</i>
                    </span>
                  ))}
                </div>
              </div>
              <div className="plinth">
                <h2>{title}</h2>
                <button type="button" className="btn" disabled={left === 0} aria-label={`Add a coin to ${title}`} onClick={() => change(id, 1)}>
                  Add a coin
                </button>
                <button type="button" className="back" hidden={mine === 0} aria-label={`Take a coin back from ${title}`} onClick={() => change(id, -1)}>
                  Take one back
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
