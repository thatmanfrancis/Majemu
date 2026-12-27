"use client";

import { useEffect, useState } from "react";
import { useModal } from "@/components/modal";
import { jobs, jobsEmail } from "@/lib/careers";

/** The open roles. Each opens in a dialog and has its own link, so a role can be shared. */
export function JobList() {
  const [id, setId] = useState<string>();
  const { open, close, dialog } = useModal(() => history.replaceState(history.state, "", location.pathname));
  const job = jobs.find((job) => job.id === id);

  useEffect(() => {
    const follow = () => {
      const linked = jobs.find(({ id }) => `#${id}` === location.hash);
      if (!linked) return close();
      setId(linked.id);
      open();
    };
    follow();
    addEventListener("hashchange", follow);
    return () => removeEventListener("hashchange", follow);
  }, [open, close]);

  if (jobs.length === 0) return <p className="no-jobs">There are no open roles right now.</p>;
  return (
    <>
      <ul className="jobs">
        {jobs.map(({ id, title, where, type, pay }) => (
          <li key={id}>
            <a href={`#${id}`} aria-haspopup="dialog">
              <h3>{title}</h3>
              <p>
                <span>{where}</span>
                <span>{type}</span>
                <span>{pay}</span>
              </p>
              <span className="go" aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </span>
            </a>
          </li>
        ))}
      </ul>
      <dialog {...dialog} aria-labelledby="job-title">
        {job && (
          <div className="card job">
            <button type="button" className="x" aria-label="Close" onClick={close}>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="m2 2 12 12M14 2 2 14" />
              </svg>
            </button>
            <h2 id="job-title">{job.title}</h2>
            <div className="job-body" tabIndex={0} role="region" aria-labelledby="job-title">
              <dl>
                <div>
                  <dt>Location</dt>
                  <dd>{job.where}</dd>
                </div>
                <div>
                  <dt>Type</dt>
                  <dd>{job.type}</dd>
                </div>
                <div>
                  <dt>Pay</dt>
                  <dd>{job.pay}</dd>
                </div>
              </dl>
              <h3>About the role</h3>
              <p>{job.about}</p>
              <h3>What you’ll do</h3>
              <ul>
                {job.duties.map((duty) => (
                  <li key={duty}>{duty}</li>
                ))}
              </ul>
              <h3>How to apply</h3>
              <p>{job.apply}</p>
            </div>
            <div className="job-end">
              <a className="btn dark" href={`mailto:${jobsEmail}?subject=${encodeURIComponent(job.title)}`}>
                Apply by email
              </a>
              <span>{jobsEmail}</span>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
