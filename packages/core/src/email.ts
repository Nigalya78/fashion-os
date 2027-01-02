// Sending one email through Resend's address on the web. Off until EMAIL_API_KEY and EMAIL_FROM are set.

export interface Email {
  to: string;
  subject: string;
  /** Paragraphs of plain text. */
  lines: string[];
  button?: { label: string; url: string };
  /** Shown as the sender, beside our own address. */
  from?: string;
  replyTo?: string;
  /** The same key is never sent twice, even if we try again. */
  key?: string;
}

export const emailReady = () => !!(process.env.EMAIL_API_KEY && process.env.EMAIL_FROM);

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** Names typed by people go into headers, so nothing that could end one is kept. */
const plain = (text: string) => text.replace(/[\r\n"<>\\]+/g, " ").trim();

/** True when it was accepted. Never throws: what the email is about has already happened. */
export async function sendEmail({ to, subject, lines, button, from, replyTo, key }: Email): Promise<boolean> {
  if (!emailReady()) return false;
  const address = /<([^>]+)>/.exec(process.env.EMAIL_FROM!)?.[1] ?? process.env.EMAIL_FROM!;
  const html = `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#1c1917;max-width:520px">${
    lines.map((l) => `<p>${escape(l).replaceAll("\n", "<br>")}</p>`).join("")}${
    button ? `<p><a href="${escape(button.url)}" style="display:inline-block;background:#8f2a55;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">${escape(button.label)}</a></p>` : ""}</div>`;
  try {
    const response = await fetch(process.env.EMAIL_API_URL ?? "https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.EMAIL_API_KEY}`, "Content-Type": "application/json", ...(key && { "Idempotency-Key": key }) },
      body: JSON.stringify({
        from: `"${plain(from ?? "FashionOS")}" <${address}>`, to: [to], subject: plain(subject), html,
        text: [...lines, ...(button ? [`${button.label}: ${button.url}`] : [])].join("\n\n"), ...(replyTo && { reply_to: replyTo }),
      }),
      signal: AbortSignal.timeout(8_000), cache: "no-store",
    });
    // The address is left out: logs are read by more people than emails.
    if (!response.ok) console.error(`Email was not accepted: ${response.status} ${(await response.text()).slice(0, 200)}`);
    return response.ok;
  } catch (error) {
    console.error("Email could not be sent:", error instanceof Error ? error.message : error);
    return false;
  }
}
