"use client";

import { useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { WaitlistButton } from "@/components/waitlist-dialog";

type Post = { id: string; name: string; body: string; createdAt: string; removed: boolean; likes: number; liked: boolean; mine: boolean };
type Comment = Post & { replies: Post[] };
type Page = { comments: Comment[]; total: number; more: boolean; commented: boolean };
type Sort = "new" | "liked";

async function call<T>(path = "", method = "GET", body?: object): Promise<T> {
  const response = await fetch(`/api/community${path}`, {
    method,
    headers: body && { "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
    cache: "no-store",
  }).catch(() => null);
  const result = response && response.status !== 204 ? await response.json().catch(() => null) : null;
  if (!response?.ok) throw new Error(result?.message ?? "That didn’t go through. Check your connection and try again.");
  return result as T;
}

const problem = (error: unknown) => (error instanceof Error ? error.message : "That didn’t go through. Try again.");

const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
function ago(date: string) {
  const minutes = Math.round((Date.now() - Date.parse(date)) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return relative.format(-minutes, "minute");
  if (minutes < 60 * 24) return relative.format(-Math.round(minutes / 60), "hour");
  if (minutes < 60 * 24 * 30) return relative.format(-Math.round(minutes / 60 / 24), "day");
  return new Date(date).toLocaleDateString("en-NG", { day: "numeric", month: "long", year: "numeric" });
}

type FormProps = {
  label: string;
  placeholder: string;
  button: string;
  name: string;
  onName: (name: string) => void;
  onSend: (body: string) => Promise<void>;
  onCancel?: () => void;
};

function PostForm({ label, placeholder, button, name, onName, onSend, onCancel }: FormProps) {
  const id = useId();
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const ready = body.trim().length >= 3 && name.trim().length > 0;

  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (!ready || sending) return;
    setSending(true);
    setError("");
    try {
      await onSend(body.trim());
    } catch (reason) {
      setError(problem(reason));
      setSending(false);
    }
  };

  return (
    <form className="tell" onSubmit={send}>
      <label htmlFor={`${id}-body`} className="sr">
        {label}
      </label>
      <textarea id={`${id}-body`} rows={2} maxLength={500} placeholder={placeholder} value={body} onChange={(event) => setBody(event.target.value)} autoFocus={Boolean(onCancel)} />
      <label htmlFor={`${id}-name`} className="sr">
        Your name
      </label>
      <input id={`${id}-name`} maxLength={40} placeholder="Your name" value={name} onChange={(event) => onName(event.target.value)} autoComplete="given-name" />
      {onCancel && (
        <button type="button" className="quiet" onClick={onCancel}>
          Cancel
        </button>
      )}
      <button className="btn dark" disabled={!ready || sending}>
        {sending ? "Posting" : button}
      </button>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

type ItemProps = { post: Post; onChange: (post: Post) => void; onDelete: () => void; onReply?: () => void };

function Item({ post, onChange, onDelete, onReply }: ItemProps) {
  const [asking, setAsking] = useState(false);
  const [reported, setReported] = useState(false);
  const [error, setError] = useState("");

  const attempt = async (action: () => Promise<void>) => {
    setError("");
    await action().catch((reason) => setError(problem(reason)));
  };
  const like = () =>
    attempt(async () => {
      const liked = !post.liked;
      // Show it at once, and put it back if it didn't save.
      onChange({ ...post, liked, likes: post.likes + (liked ? 1 : -1) });
      try {
        onChange({ ...post, ...(await call<{ likes: number; liked: boolean }>(`/${post.id}/like`, liked ? "PUT" : "DELETE")) });
      } catch (reason) {
        onChange(post);
        throw reason;
      }
    });

  if (post.removed) return <p className="gone">This comment was deleted.</p>;
  return (
    <article className="said">
      <span className="face" aria-hidden="true">
        {[...post.name][0]?.toUpperCase()}
      </span>
      <div>
        <p className="by">
          <b>{post.name}</b> {post.mine && <span className="you">You</span>} <time dateTime={post.createdAt}>{ago(post.createdAt)}</time>
        </p>
        <p className="body">{post.body}</p>
        <div className="does">
          <button type="button" aria-pressed={post.liked} aria-label={`Like, ${post.likes} so far`} onClick={like}>
            <svg viewBox="0 0 20 20" width="19" height="19" fill={post.liked ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
              <path d="M10 17S2.5 12.6 2.5 7.4A3.9 3.9 0 0 1 10 5.8a3.9 3.9 0 0 1 7.5 1.6C17.5 12.6 10 17 10 17Z" />
            </svg>
            {post.likes || "Like"}
          </button>
          {onReply && (
            <button type="button" onClick={onReply}>
              Reply
            </button>
          )}
          {post.mine ? (
            <button
              type="button"
              onBlur={() => setAsking(false)}
              onClick={() =>
                asking
                  ? attempt(async () => {
                      await call(`/${post.id}`, "DELETE");
                      onDelete();
                    })
                  : setAsking(true)
              }
            >
              {asking ? "Tap again to delete" : "Delete"}
            </button>
          ) : (
            <button
              type="button"
              disabled={reported}
              onClick={() =>
                attempt(async () => {
                  await call(`/${post.id}/report`, "POST");
                  setReported(true);
                })
              }
            >
              {reported ? "Reported, thank you" : "Report"}
            </button>
          )}
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </div>
    </article>
  );
}

/** The question, and what people have answered. One comment for each visitor, with replies and likes. */
export function Community({ picture }: { picture: ReactNode }) {
  const [sort, setSort] = useState<Sort>("new");
  const [page, setPage] = useState<Page | null>(null);
  const [pages, setPages] = useState(1);
  const [error, setError] = useState("");
  const [visit, setVisit] = useState(0);
  const [name, setName] = useState("");
  const [answer, setAnswer] = useState("");
  const [replyingTo, setReplyingTo] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    call<Page>(`?sort=${sort}`).then(
      (first) => {
        if (!current) return;
        setPage(first);
        setPages(1);
        setError("");
      },
      (reason) => current && setError(problem(reason)),
    );
    return () => {
      current = false;
    };
  }, [sort, visit]);

  const setComments = (change: (comments: Comment[]) => Comment[]) => setPage((now) => now && { ...now, comments: change(now.comments) });
  const updateComment = (id: string, change: (comment: Comment) => Comment) => setComments((comments) => comments.map((comment) => (comment.id === id ? change(comment) : comment)));
  const reload = () => setVisit((count) => count + 1);

  const comment = async (body: string) => {
    const { post } = await call<{ post: Comment }>("", "POST", { name: name.trim(), body });
    setAnswer(body);
    setPage((now) => ({ more: false, ...now, comments: [post, ...(now?.comments ?? [])], total: (now?.total ?? 0) + 1, commented: true }));
  };
  const reply = async (parentId: string, body: string) => {
    const { post } = await call<{ post: Post }>("", "POST", { name: name.trim(), body, parentId });
    updateComment(parentId, (parent) => ({ ...parent, replies: [...parent.replies, post] }));
    setReplyingTo(null);
  };
  const showMore = async () => {
    try {
      const next = await call<Page>(`?sort=${sort}&page=${pages}`);
      setPages(pages + 1);
      setPage((now) => {
        const seen = new Set(now?.comments.map(({ id }) => id));
        return { ...next, comments: [...(now?.comments ?? []), ...next.comments.filter(({ id }) => !seen.has(id))] };
      });
      setError("");
    } catch (reason) {
      setError(problem(reason));
    }
  };

  return (
    <>
      <section className="ask" data-tone="light">
        <div>
          <h1>What’s the hardest part of getting paid?</h1>
          {page?.commented ? (
            <div className="thanks" role="status">
              <p>
                <b>Your comment is up.</b> You can still like and reply to what other people said.
              </p>
              <WaitlistButton className="btn dark" about={answer || undefined}>
                Join the waitlist
              </WaitlistButton>
            </div>
          ) : (
            <PostForm label="The hardest part of getting paid" placeholder="My clients pay in bits and I lose track" button="Post" name={name} onName={setName} onSend={comment} />
          )}
          {!page?.commented && <p>Everyone can read it, and you get one comment. No account needed.</p>}
        </div>
        {picture}
      </section>
      <section className="board" data-tone="light">
        <div className="side">
          <h2>What people are saying</h2>
          {page !== null && page.total > 1 && (
            <div className="sort" role="group" aria-label="Order">
              {(["new", "liked"] as const).map((order) => (
                <button key={order} type="button" aria-pressed={sort === order} onClick={() => setSort(order)}>
                  {order === "new" ? "Newest" : "Most liked"}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="talk" aria-busy={!page && !error}>
          {page?.comments.map((item) => (
            <div key={item.id} className="thread">
              <Item
                post={item}
                onChange={(post) => updateComment(item.id, (now) => ({ ...now, ...post }))}
                onDelete={reload}
                onReply={() => setReplyingTo(replyingTo === item.id ? null : item.id)}
              />
              {(item.replies.length > 0 || replyingTo === item.id) && (
                <div className="replies">
                  {item.replies.map((post) => (
                    <Item
                      key={post.id}
                      post={post}
                      onChange={(changed) => updateComment(item.id, (now) => ({ ...now, replies: now.replies.map((old) => (old.id === changed.id ? changed : old)) }))}
                      onDelete={reload}
                    />
                  ))}
                  {replyingTo === item.id && (
                    <PostForm label={`Reply to ${item.name}`} placeholder={`Reply to ${item.name}`} button="Reply" name={name} onName={setName} onSend={(body) => reply(item.id, body)} onCancel={() => setReplyingTo(null)} />
                  )}
                </div>
              )}
            </div>
          ))}
          {page?.comments.length === 0 && <p className="empty">Nobody has answered yet. Yours can be the first.</p>}
          {error && (
            <p className="error" role="alert">
              {page ? error : "We couldn’t load the comments."}{" "}
              <button type="button" onClick={page ? showMore : reload}>
                Try again
              </button>
            </p>
          )}
          {page?.more && !error && (
            <button type="button" className="btn dark" onClick={showMore}>
              Show more
            </button>
          )}
        </div>
      </section>
    </>
  );
}
