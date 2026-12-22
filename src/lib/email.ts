import "server-only";
import { env } from "./env";

/** Sends a plain-text email through Resend. Throws if it can't be sent. */
export async function sendEmail(to: string[], subject: string, text: string, attachments: { filename: string; content: string }[] = []) {
  if (!env.resendApiKey) throw new Error("RESEND_API_KEY is not set, so email can't be sent.");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.resendApiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: env.emailFrom,
      to,
      subject,
      text,
      attachments: attachments.map((a) => ({ filename: a.filename, content: Buffer.from(a.content, "utf8").toString("base64") })),
    }),
  });
  if (!res.ok) throw new Error(`Email failed (${res.status}): ${(await res.text()).slice(0, 200)}`);
}
