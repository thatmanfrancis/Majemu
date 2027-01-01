/** The name that a picture travels under inside an email. */
export const pictureName = "picture";

export type Letter = {
  body: string;
  /** Who it's for. Without a name, the greeting still reads well. */
  name: string | null;
  /** Where the picture is: `cid:picture` in a real email, and an address in the preview. */
  picture?: string | null;
  /** Why they get it and how to stop. Only for campaigns. */
  footer?: { why: string; unsubscribe: string } | null;
  /** A street address, once there is one. */
  address?: string;
};

const escape = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const blue = "#2238e5";

/** Puts the person's first name wherever the writer typed {name}. */
export const fillName = (text: string, name: string | null) => text.replace(/\{name\}/gi, () => name?.trim().split(/\s+/)[0] || "there");

/** Turns web addresses into links, and leaves the full stop after one alone. */
function withLinks(text: string) {
  return text
    .split(/(https?:\/\/[^\s<>"]*[^\s<>".,;:!?)'’”])/)
    .map((part, index) => (index % 2 ? `<a href="${escape(part)}" style="color:${blue}">${escape(part)}</a>` : escape(part)))
    .join("");
}

/** What an admin wrote, as an email. The preview in the admin draws the same HTML. */
export function writeLetter({ body, name, picture, footer, address }: Letter) {
  const words = fillName(body, name).replaceAll("\r\n", "\n").trim();
  const small = [footer?.why, footer && `Unsubscribe: ${footer.unsubscribe}`, address && `Majemu, ${address}`].filter(Boolean);
  const text = [words, ...(small.length ? [small.join("\n")] : [])].join("\n\n--\n");
  const paragraphs = words
    .split(/\n{2,}/)
    .map((one) => `<p style="margin:0 0 18px">${withLinks(one).replaceAll("\n", "<br>")}</p>`)
    .join("");
  const end = [footer && `${escape(footer.why)} <a href="${escape(footer.unsubscribe)}" style="color:#565c7a">Unsubscribe</a>`, address && `Majemu, ${escape(address)}`].filter(Boolean);
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;background:#ffffff">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 20px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;text-align:left"><tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.6;color:#0d1233;overflow-wrap:anywhere">
<p style="margin:0 0 24px;font-size:20px;font-weight:bold">Majemu</p>
${picture ? `<img src="${escape(picture)}" alt="" width="560" style="display:block;width:100%;height:auto;margin:0 0 24px;border:0;border-radius:12px">` : ""}
${paragraphs}
${end.length ? `<p style="margin:32px 0 0;padding-top:18px;border-top:1px solid #dfe2ee;font-size:13px;color:#565c7a">${end.join("<br>")}</p>` : ""}
</td></tr></table>
</td></tr></table>
</body></html>`;
  return { text, html };
}
