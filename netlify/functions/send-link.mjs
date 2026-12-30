// Emails the download link as soon as someone signs up on the site.
// Needs GMAIL_USER and GMAIL_APP_PASSWORD in Netlify. SKIP_EMAILS is optional: addresses that never get this email.
import nodemailer from "nodemailer";
import { getStore } from "@netlify/blobs";

const HOUR = 60 * 60 * 1000;
const LINK = "https://chops-testers.netlify.app/download";

// The scheduled tasks look for this subject in Sent, so they don't email the same person again. Don't change it.
export const SUBJECT = "you're on the chops list";
const HTML = `<p>Yo, appreciate you checking out Chops. You can test it now.</p><p><a href="${LINK}">Download Chops</a></p><p>Open that on your computer and you get the right one for Windows or Mac.</p><p>It works for 14 days or until January 21, whichever comes first. When it drops January 12, your founder price comes to this email.</p><p>7SENT</p>`;
const TEXT = `Yo, appreciate you checking out Chops. You can test it now.

Download Chops: ${LINK}

Open that on your computer and you get the right one for Windows or Mac.

It works for 14 days or until January 21, whichever comes first. When it drops January 12, your founder price comes to this email.

7SENT
`;

const same = (email) => {
  const [name, domain] = email.toLowerCase().split("@");
  return `${name.replaceAll(".", "")}@${domain}`;
};

export async function sendLink(address, { env, store, transport }) {
  const email = String(address ?? "").trim();
  // One plain address only, so nobody can add more recipients.
  if (email.length > 254 || !/^[^\s@,;:<>()"\\]+@[^\s@,;:<>()"\\]+\.[a-z0-9-]{2,}$/i.test(email)) return "not an email";
  const key = same(email);
  if ((env("SKIP_EMAILS") ?? "").split(",").filter((e) => e.includes("@")).some((e) => same(e.trim()) === key)) return "skipped";

  // Someone who signs up twice within an hour gets one email. If the store is down, send anyway.
  const last = await store.get(key).catch(() => null);
  if (last && Date.now() - Number(last) < HOUR) return "already sent";

  await transport.sendMail({ from: { name: "7 SENT", address: env("GMAIL_USER") }, to: { name: "", address: email }, subject: SUBJECT, html: HTML, text: TEXT });
  await store.set(key, String(Date.now())).catch(() => {});
  return "sent";
}

export default {
  // Runs in the background. If it throws, Netlify tries twice more.
  async formSubmitted(event) {
    const env = (name) => Netlify.env.get(name);
    if (!env("GMAIL_USER") || !env("GMAIL_APP_PASSWORD")) throw new Error("GMAIL_USER or GMAIL_APP_PASSWORD is missing");
    const transport = nodemailer.createTransport({
      service: "gmail",
      auth: { user: env("GMAIL_USER"), pass: env("GMAIL_APP_PASSWORD").replaceAll(" ", "") },
    });
    console.log(await sendLink(event.data?.email, { env, transport, store: getStore("sent") }));
  },
};
