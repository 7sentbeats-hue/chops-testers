import test from "node:test";
import assert from "node:assert/strict";
import nodemailer from "nodemailer";
import { SMTPServer } from "smtp-server";
import { sendLink, SUBJECT } from "../netlify/functions/send-link.mjs";

const mail = [];
const server = new SMTPServer({ authOptional: true, disabledCommands: ["STARTTLS"], onData(stream, session, done) {
  let raw = ""; stream.on("data", (d) => (raw += d)); stream.on("end", () => { mail.push({ to: session.envelope.rcptTo.map((r) => r.address), raw }); done(); });
} });
const setup = () => {
  const saved = new Map();
  return {
    env: (n) => ({ GMAIL_USER: "from@test.invalid", SKIP_EMAILS: "free.copy@test.invalid" })[n],
    store: { get: async (k) => saved.get(k) ?? null, set: async (k, v) => void saved.set(k, v) },
    transport: nodemailer.createTransport({ host: "127.0.0.1", port: server.server.address().port, ignoreTLS: true }),
  };
};
test.before(() => new Promise((ok) => server.listen(0, "127.0.0.1", ok)));
test.after(() => new Promise((ok) => server.close(ok)));
test.beforeEach(() => { mail.length = 0; });

test("sends the link to the person who signed up", async () => {
  assert.equal(await sendLink(" Some.One@test.invalid ", setup()), "sent");
  assert.deepEqual(mail[0].to, ["Some.One@test.invalid"]);
  assert.ok(mail[0].raw.includes(`Subject: ${SUBJECT}`));
  assert.ok(mail[0].raw.includes("chops-testers.netlify.app/download"));
});
test("a second sign-up within the hour gets no second email", async () => {
  const s = setup();
  await sendLink("someone@test.invalid", s);
  assert.equal(await sendLink("some.one@TEST.invalid", s), "already sent");
  assert.equal(mail.length, 1);
});
test("leaves out skipped people and anything that isn't one address", async () => {
  const s = setup();
  assert.equal(await sendLink("freecopy@test.invalid", s), "skipped");
  for (const bad of ["a@test.invalid,b@test.invalid", "a@test.invalid\nBcc: b@test.invalid", "<a@test.invalid>", "nope", "", undefined]) assert.equal(await sendLink(bad, s), "not an email");
  assert.equal(mail.length, 0);
});
test("still sends when the store is down", async () => {
  const down = async () => { throw new Error("down"); };
  assert.equal(await sendLink("someone@test.invalid", { ...setup(), store: { get: down, set: down } }), "sent");
});
