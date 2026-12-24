/** The shape of a page while its data is on the way. */
export default function Loading() {
  return (
    <div className="stack" style={{ gap: 28 }} role="status" aria-label="Loading">
      <div className="wait" style={{ width: "min(320px, 70%)", height: 46 }} />
      <div className="wait" style={{ height: 260 }} />
      <div className="wait" style={{ height: 180 }} />
    </div>
  );
}
