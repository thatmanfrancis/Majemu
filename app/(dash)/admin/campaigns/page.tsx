import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/admin/icons";
import { Cut, Pages, Top } from "@/components/admin/list-parts";
import { ListSearch } from "@/components/admin/search";
import { listCampaigns } from "@/lib/admin/data";
import { audienceNames, campaignStates, number, readQuery, showAgo } from "@/lib/admin/display";
import { requireAdmin } from "@/lib/admin/session";

export const metadata: Metadata = { title: "Campaigns" };

const path = "/admin/campaigns";

export default async function CampaignsPage({ searchParams }: PageProps<"/admin/campaigns">) {
  await requireAdmin();
  const { search, page: asked } = readQuery(await searchParams);
  const { rows, page, pages } = await listCampaigns({ search, page: asked });
  return (
    <>
      <Top trail={[{ name: "Campaigns" }]} />
      <section className="list">
        <h1 className="unseen">Campaigns</h1>
        <p className="soft">Write one email and send it to many people.</p>
        <ListSearch label="Subject" title="Newest first">
          <Link className="ic solid" href={`${path}/new`} aria-label="New campaign" data-tip="New campaign">
            <Icon name="plus" />
          </Link>
        </ListSearch>
        {rows.length ? (
          <table className="people">
            <thead>
              <tr>
                <th scope="col">Subject</th>
                <th scope="col">Who gets it</th>
                <th scope="col" className="date mid">
                  Date
                </th>
                <th scope="col" className="date">
                  Sent
                </th>
                <th scope="col" className="date">
                  Status
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ id, subject, audience, status, createdAt, startedAt, sent, people }) => (
                <tr key={id}>
                  <th scope="row">
                    <Link className="who" href={`${path}/${id}`}>
                      <span className="sq">
                        <Icon name={status === "DRAFT" ? "pen" : status === "PAUSED" ? "pause" : status === "SENT" ? "check" : "send"} />
                      </span>
                      <span>
                        <b title={subject}>{subject || "No subject yet"}</b>
                        <small className="phone">{status === "DRAFT" ? audienceNames[audience] : `${number(sent)} of ${number(people)} sent`}</small>
                      </span>
                    </Link>
                  </th>
                  <td>
                    <Cut>{audienceNames[audience]}</Cut>
                  </td>
                  <td className="mid">{showAgo(startedAt ?? createdAt)}</td>
                  <td>{status === "DRAFT" ? "Not yet" : `${number(sent)} of ${number(people)}`}</td>
                  <td className="keep">
                    <b>{campaignStates[status]}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="soft">{search ? "Nothing found. Try another word." : "Nothing yet. Press + to write the first one."}</p>
        )}
        <Pages path={path} parts={{ q: search }} page={page} pages={pages} />
      </section>
    </>
  );
}
