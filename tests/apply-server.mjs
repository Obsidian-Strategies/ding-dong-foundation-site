// The Apply form's sender (server/apply.mjs), run against a fake Resend. Sends nothing real.
// Usage: node tests/apply-server.mjs   (run from site/)
import { createServer } from "node:http";
import { spawn } from "node:child_process";

const checks = [];
const check = (name, ok) => checks.push([name, ok]);

// A stand-in for Resend that keeps what it was sent.
const sent = [];
let resendStatus = 200;
const fake = createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    sent.push({ auth: req.headers.authorization, email: JSON.parse(body) });
    res.writeHead(resendStatus, { "Content-Type": "application/json" });
    res.end(JSON.stringify(resendStatus === 200 ? { id: "test" } : { message: "nope" }));
  });
});
await new Promise((r) => fake.listen(0, r));

const port = 39000 + Math.floor(Math.random() * 1000);
const child = spawn(process.execPath, ["server/apply.mjs"], {
  env: { ...process.env, APPLY_PORT: String(port), RESEND_API_KEY: "re_test", RESEND_API_URL: `http://localhost:${fake.address().port}/emails` },
  stdio: ["ignore", "pipe", "pipe"],
});
await new Promise((resolve, reject) => {
  child.stdout.on("data", (d) => /listening/.test(d) && resolve());
  child.on("exit", () => reject(new Error("sender did not start")));
});
const url = `http://localhost:${port}/api/apply`;

const full = () => {
  const f = new FormData();
  const v = { date: "2026-12-09", org: "St. Example Parish", ein: "12-3456789", c3: "yes", address: "1 Church St, Town, FL", mailing: "", website: "https://example.org", contact: "A. Person", role: "Pastor", email: "pastor@example.org", phone: "555-0100", description: "Recast the <tenor> bell.", cost: "40000", raised: "10000", requested: "15000", start: "2027-03-15", completion: "2027-12-01" };
  for (const [k, x] of Object.entries(v)) f.append(k, x);
  f.append("ptype", "bells");
  f.append("ptype", "organ");
  f.append("fax", "");
  return f;
};
const post = (form, accept = "application/json") => fetch(url, { method: "POST", body: form, headers: { Accept: accept }, redirect: "manual" });

// 1. A complete inquiry with two files goes to the inquiries mailbox as one email with the PDF,
//    and the applicant is sent a second email saying it was received.
{
  const f = full();
  f.append("files", new Blob(["%PDF-1.4 test"], { type: "application/pdf" }), "proposal.pdf");
  f.append("files", new Blob([new Uint8Array([255, 216, 255])], { type: "image/jpeg" }), "tower.jpg");
  const r = await post(f);
  const j = await r.json();
  const e = sent[0] && sent[0].email;
  const c = sent[1] && sent[1].email;
  check("a complete inquiry is sent and answered ok: one email to the foundation, one to the applicant", r.status === 200 && j.ok === true && sent.length === 2);
  check("it goes to inquiries@thedingdongfoundation.org, with the key, from the website address", e && e.to[0] === "inquiries@thedingdongfoundation.org" && sent[0].auth === "Bearer re_test" && /@thedingdongfoundation\.org>$/.test(e.from));
  check("replying answers the applicant", e && e.reply_to === "pastor@example.org");
  check("the subject names the organization", e && e.subject === "Grant inquiry: St. Example Parish");
  check("every field is in the email, in her order, with the form's labels", e && (() => { const order = ["Date:", "Legal name of organization:", "EIN:", "Registered 501(c)(3):", "Physical address:", "Mailing address:", "Website:", "Contact person:", "Title:", "Email:", "Phone:", "Project type:", "Project description:", "Total project cost:", "Funds already raised:", "Grant amount requested:", "Approximate start date:", "Approximate completion date:"]; let last = -1; return order.every((l) => { const i = e.text.indexOf(l); const ok = i > last; last = i; return ok; }); })());
  check("answers read as on the form: Yes, the project types by name, blanks marked", e && /Registered 501\(c\)\(3\):\nYes/.test(e.text) && /Project type:\nBells \/ tower, Pipe organ/.test(e.text) && /Mailing address:\n\(not given\)/.test(e.text));
  check("the HTML copy escapes what the applicant typed", e && /Recast the &lt;tenor&gt; bell\./.test(e.html) && !/<tenor>/.test(e.html));
  check("the dates are two answers, picked as dates and written out (Rogan, 2026-12-11)", e && /Approximate start date:\nMarch 15, 2027/.test(e.text) && /Approximate completion date:\nDecember 1, 2027/.test(e.text));
  check("the inquiry is attached first as a PDF named for the organization (Rogan, 2026-12-11)", e && e.attachments.length === 3 && /^Grant-Inquiry-St-Example-Parish-\d{4}-\d{2}-\d{2}\.pdf$/.test(e.attachments[0].filename) && Buffer.from(e.attachments[0].content, "base64").subarray(0, 5).toString() === "%PDF-" && Buffer.from(e.attachments[0].content, "base64").length > 20000 && /attached as a PDF, with 2 documents/.test(e.text));
  check("both files are attached after it, as sent", e && e.attachments[1].filename === "proposal.pdf" && Buffer.from(e.attachments[1].content, "base64").toString() === "%PDF-1.4 test" && e.attachments[2].filename === "tower.jpg");
  check("the applicant is told it was received, from the website address, in the site's thank-you words (Rogan, 2026-12-11)", c && c.to.length === 1 && c.to[0] === "pastor@example.org" && c.from === e.from && !c.reply_to && c.subject === "We have received your grant inquiry" && /^Thank you\. We have received your grant inquiry of [A-Z][a-z]+ \d{1,2}, \d{4}, with 2 documents\. We will review it and reply by email\./.test(c.text) && /Please do not reply to it\./.test(c.text) && !c.attachments);
  check("the confirmation repeats nothing typed into the form, so it cannot carry a stranger's words to someone else", c && !/St\. Example|A\. Person|tenor|Recast|March 15, 2027|2027-03-15|555-0100|12-3456789/.test(c.text + c.html));
  check("nothing in the applicant's email shows where inquiries go", c && !/inquiries@|rogan/i.test(c.text + c.html));
}

// 2. Refusals: nothing is sent.
const refused = async (name, form, code, status = 400) => {
  const before = sent.length;
  const r = await post(form);
  const j = await r.json();
  check(name, r.status === status && j.ok === false && j.error === code && typeof j.message === "string" && sent.length === before);
};
{ const f = full(); f.set("org", "  "); await refused("a missing required field is refused", f, "missing"); }
{ const f = full(); f.delete("ptype"); await refused("no project type ticked is refused", f, "missing"); }
{ const f = full(); f.set("requested", ""); await refused("no grant amount is refused (required since 2026-12-10, client)", f, "missing"); }
{ const f = full(); f.set("c3", "maybe"); await refused("the 501(c)(3) answer must be yes or no", f, "missing"); }
{ const f = full(); f.set("email", "pastor"); await refused("an incomplete email address is refused", f, "email"); }
{ const f = full(); f.set("start", "Spring 2027"); await refused("a start date that is not a date is refused", f, "dates"); }
{ const f = full(); f.set("completion", "2027-02-30"); await refused("a completion date that is not a real day is refused", f, "dates"); }
{ const f = full(); for (let i = 0; i < 11; i++) f.append("files", new Blob(["x"]), `p${i}.pdf`); await refused("eleven files are refused", f, "files"); }
{ const f = full(); f.append("files", new Blob(["MZ"]), "setup.exe"); await refused("a program file is refused", f, "type"); }

// 3. A robot that fills the hidden field is told it went, and nothing is sent.
{
  const before = sent.length;
  const f = full(); f.set("fax", "555-0199");
  const r = await post(f);
  check("the robot trap answers ok and sends nothing", r.status === 200 && (await r.json()).ok === true && sent.length === before);
}

// 4. Without script: the browser is sent to the thank-you page.
{
  const r = await post(full(), "text/html");
  check("a form posted without script lands on /apply/sent/", r.status === 303 && r.headers.get("location") === "/apply/sent/");
}

// 4b. A second inquiry from the same address the same day sends no second confirmation.
{
  const before = sent.length;
  const r = await post(full());
  check("one confirmation per address a day", r.status === 200 && sent.length === before + 1 && sent[sent.length - 1].email.to[0] !== "pastor@example.org");
}

// 5. When Resend refuses, the applicant is told it did not go, and no confirmation is sent.
{
  resendStatus = 500;
  const before = sent.length;
  const r = await post(full());
  const j = await r.json();
  check("a refusal by Resend is reported, not thanked, and no confirmation follows", r.status === 502 && j.ok === false && j.error === "failed" && sent.length === before + 1);
  resendStatus = 200;
}

// 6. Only POST /api/apply is answered.
check("other addresses are not answered", (await fetch(`http://localhost:${port}/`)).status === 404 && (await fetch(url)).status === 405);

// 7. Too many from one address in ten minutes are turned away. Four complete inquiries have
//    come from here so far (1, 4, 4b, 5); refusals and the robot do not count.
{
  const statuses = [];
  for (let i = 0; i < 2; i++) statuses.push((await post(full())).status);
  check("a sixth complete inquiry from one address within ten minutes is turned away", statuses.join() === "200,429");
}

// 8. The midnight launch gate (server/launch-gate.mjs), asked by Caddy before each request for the domain.
{
  const { launchGate, LAUNCH_AT } = await import("../server/launch-gate.mjs");
  const ask = (path, now, at) => { const r = { status: 0, headers: {}, body: "" }; const res = { writeHead(s, h) { r.status = s; r.headers = h || {}; return res; }, end(b) { r.body = b || ""; } }; const handled = launchGate({ url: path }, res, now, at); return { handled, ...r }; };
  const at = Date.parse("2026-12-12T05:00:00Z");
  check("the launch is midnight Eastern on 12 December 2026 unless LAUNCH_AT says otherwise", process.env.LAUNCH_AT || LAUNCH_AT === at);
  const before = ask("/launch-gate", at - 1000, at), after = ask("/launch-gate", at, at), later = ask("/launch-gate?x", at + 9e6, at);
  check("one second before midnight the domain shows the holding page, never cached", before.handled && before.status === 503 && before.headers["Cache-Control"] === "no-store" && /Opening at midnight on Saturday, December 12\./.test(before.body) && /noindex/.test(before.body));
  check("the holding page reloads itself just after midnight", /setTimeout\(function \(\) \{ location\.reload\(\); \}, 2500\)/.test(before.body));
  check("from midnight every request goes through", after.handled && after.status === 204 && later.status === 204);
  check("the gate answers only its own address", !ask("/api/apply", at - 1000, at).handled);
  const live = await fetch(`http://localhost:${port}/launch-gate`);
  check("the sender answers the gate", Date.now() < at ? live.status === 503 : live.status === 204);
}

child.kill();
fake.closeAllConnections();
fake.close();
let failed = 0;
for (const [name, ok] of checks) { if (!ok) failed++; console.log(`${ok ? "ok  " : "FAIL"} ${name}`); }
console.log(`\n${checks.length - failed}/${checks.length} passed`);
process.exitCode = failed ? 1 : 0;
