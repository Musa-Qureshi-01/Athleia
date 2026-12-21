// Run with node --test tests/public-forms.test.mjs. No network or inbox access.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

process.env.NEXT_PUBLIC_WEB3FORMS_DEMO_KEY = "demo-key";
process.env.NEXT_PUBLIC_GATEWAY_URL = "https://gateway.test";
const { submitDemoRequest, submitContactInquiry, submitCareerApplication } =
  await import("../lib/public-forms.ts");
const provider = "https://api.web3forms.com/submit";
const contact = { name: "Alex Doe", email: "alex@example.com", message: "Help" };
const demo = { firstName: "Alex", lastName: "Doe", email: contact.email, company: "Test" };
const accepted = () => Response.json({ success: true });
const offline = () => { throw new Error("Offline"); };

beforeEach(() => {
  process.env.NEXT_PUBLIC_WEB3FORMS_GENERAL_KEY = "other-key";
});

function intercept(t, gateway = accepted, web = accepted) {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body), credentials: init.credentials });
    return url === provider ? web() : gateway();
  });
  return calls;
}

test("demo uses the dedicated form even when Axios intake is offline", async (t) => {
  const calls = intercept(t, offline);
  const result = await submitDemoRequest({ ...demo, sparkedInterest: "Show me search" });
  assert.equal(result.notified, true);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, "https://gateway.test/api/v1/forms/demo");
  assert.ok(!("access_key" in calls[0].body));
  assert.equal(calls[1].url, provider);
  assert.equal(calls[1].credentials, "omit");
  assert.equal(calls[1].body.access_key, "demo-key");
  assert.equal(calls[1].body.name, contact.name);
  assert.equal(calls[1].body.message, "Show me search");
});

test("careers and contact share only the general key and have different subjects", async (t) => {
  const calls = intercept(t);
  const resumeUrl = "https://example.com/resume";
  await submitCareerApplication({ name: contact.name, email: contact.email, resumeUrl });
  await submitContactInquiry(contact);
  const emails = calls.filter(({ url }) => url === provider);
  assert.deepEqual(emails.map(({ body }) => body.access_key), ["other-key", "other-key"]);
  assert.notEqual(emails[0].body.subject, emails[1].body.subject);
  assert.equal(calls[0].body.cvFileName, resumeUrl);
  assert.equal(emails[0].body.resume_link, resumeUrl);
  assert.equal(emails[1].body.message, "Help");
});

test("missing or reused general key keeps general submissions in Axios only", async (t) => {
  const calls = intercept(t);
  for (const key of ["", " DEMO-KEY "]) {
    process.env.NEXT_PUBLIC_WEB3FORMS_GENERAL_KEY = key;
    const result = await submitContactInquiry(contact);
    assert.equal(result.notified, false);
  }
  assert.deepEqual(calls.map(({ url }) => url), Array(2).fill("https://gateway.test/api/v1/forms/contact"));
});

test("database receipt survives an email outage", async (t) => {
  intercept(t, () => Response.json({ success: true, submission_id: "inq_1" }), offline);
  const result = await submitContactInquiry(contact);
  assert.equal(result.submission_id, "inq_1");
  assert.equal(result.notified, false);
});

test("HTTP errors and negative or malformed receipts cannot produce success", async (t) => {
  const replies = [
    () => Response.json({ success: true }, { status: 429 }),
    () => Response.json({ success: false }),
    () => new Response("Unavailable"),
    offline,
  ];
  intercept(t, offline, () => replies.shift()());
  for (let i = 0; i < 4; i++) await assert.rejects(submitContactInquiry(contact), /unavailable/);
});
