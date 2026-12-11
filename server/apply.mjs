// Apply form delivery (Rogan, 2026-12-09: "the application form delivers directly to
// inquiries@thedingdongfoundation.org"). A small server with no dependencies, run beside Caddy in
// the same container: Caddy hands it POST /api/apply, it checks the inquiry again, and sends it
// as one email, attachments included, through Resend's HTTP API. The applicant's address is the
// reply-to, so a reply goes straight to them. The recipient address never appears on the site.
// Since 2026-12-11 (Rogan): the inquiry also travels as a formatted PDF (inquiry-pdf.mjs, the
// layout of the sample of 2026-12-08), the dates are two fields, and the applicant is sent an
// email saying the inquiry was received (nothing typed into the form is in it).
//
// Settings (environment, never in this public repo):
//   RESEND_API_KEY  required to send; without it every inquiry is refused with an error
//   APPLY_TO        default inquiries@thedingdongfoundation.org
//   APPLY_FROM      default "The DingDong Foundation website <apply@thedingdongfoundation.org>";
//                   its domain must be verified in Resend
//   APPLY_PORT      default 3000 (Caddy proxies to it)
//   RESEND_API_URL  default https://api.resend.com/emails (tests point it at a fake)
import { createServer } from "node:http";
import { buildInquiryPdf, inquiryFileName, isoDay, longDate, receivedAt } from "./inquiry-pdf.mjs";
import { launchGate } from "./launch-gate.mjs";

const PORT = Number(process.env.APPLY_PORT || 3000);
const TO = process.env.APPLY_TO || "inquiries@thedingdongfoundation.org";
const FROM = process.env.APPLY_FROM || "The DingDong Foundation website <apply@thedingdongfoundation.org>";
const RESEND_URL = process.env.RESEND_API_URL || "https://api.resend.com/emails";

const MAX_FILES = 10;
const MAX_FILE_BYTES = 25 * 1024 * 1024; // all files together; Resend takes 40 MB after encoding
const MAX_BODY_BYTES = MAX_FILE_BYTES + 1024 * 1024;
const FILE_EXT = /\.(pdf|jpe?g|png|heic|heif|gif|webp|tiff?|doc|docx)$/i;

// Her seventeen fields in her order (client email, 2026-09-29), with the labels on the form.
const FIELDS = [
  ["date", "Date"],
  ["org", "Legal name of organization"],
  ["ein", "EIN"],
  ["c3", "Registered 501(c)(3)"],
  ["address", "Physical address"],
  ["mailing", "Mailing address"],
  ["website", "Website"],
  ["contact", "Contact person"],
  ["role", "Title"],
  ["email", "Email"],
  ["phone", "Phone"],
  ["ptype", "Project type"],
  ["description", "Project description"],
  ["cost", "Total project cost"],
  ["raised", "Funds already raised"],
  ["requested", "Grant amount requested"],
  ["start", "Approximate start date"],
  ["completion", "Approximate completion date"],
];
const REQUIRED = ["org", "ein", "c3", "address", "contact", "role", "email", "phone", "ptype", "description", "cost", "raised", "requested"];
const PTYPE = { bells: "Bells / tower", organ: "Pipe organ", glass: "Rose window or stained glass", training: "Artisan training", other: "Other" };
const C3 = { yes: "Yes", no: "No" };

// A few inquiries an address may send in ten minutes; enough for a real applicant who retries.
const RATE_WINDOW = 10 * 60 * 1000;
const RATE_MAX = 5;
const recent = new Map();
const limited = (ip) => {
  const now = Date.now();
  const times = (recent.get(ip) || []).filter((t) => now - t < RATE_WINDOW);
  times.push(now);
  recent.set(ip, times);
  if (recent.size > 5000) for (const [k, v] of recent) if (now - v[v.length - 1] > RATE_WINDOW) recent.delete(k);
  return times.length > RATE_MAX;
};

const escapeHtml = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const clean = (v, max) => String(v ?? "").replace(/\r\n?/g, "\n").trim().slice(0, max);

// Reads the inquiry out of the form data. Returns { values, files } or { error }.
const readInquiry = async (form) => {
  const values = {};
  for (const [name] of FIELDS) {
    if (name === "ptype") {
      values.ptype = form.getAll("ptype").map(String).filter((v) => v in PTYPE).map((v) => PTYPE[v]);
      continue;
    }
    values[name] = clean(form.get(name), name === "description" ? 20000 : 1000);
  }
  values.c3 = C3[values.c3] || "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(values.date)) values.date = new Date().toISOString().slice(0, 10);
  const missing = REQUIRED.filter((k) => (Array.isArray(values[k]) ? values[k].length === 0 : !values[k]));
  if (missing.length) return { error: "missing", missing };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) return { error: "email" };
  // The two dates are date pickers (2026-12-11): empty, or a real day as the browser sends it.
  if ([values.start, values.completion].some((d) => d && !isoDay(d))) return { error: "dates" };

  const files = form.getAll("files").filter((f) => typeof f === "object" && f && f.size > 0);
  if (files.length > MAX_FILES) return { error: "files" };
  if (files.reduce((n, f) => n + f.size, 0) > MAX_FILE_BYTES) return { error: "size" };
  if (files.some((f) => !FILE_EXT.test(f.name || ""))) return { error: "type" };
  return { values, files };
};

// The answers as plain text and as an HTML table, for both emails.
const shown = (v) => (Array.isArray(v) ? v.join(", ") : v) || "(not given)";
// Dates read "December 11, 2026", not as the form sends them.
const shownAnswer = (values, k) => (["date", "start", "completion"].includes(k) && values[k] ? longDate(values[k]) : shown(values[k]));
const answersText = ({ values, files }) => FIELDS.map(([k, label]) => `${label}:\n${shownAnswer(values, k)}\n`).join("\n")
  + (files.length ? `\nDocuments: ${files.map((f) => f.name).join(", ")}\n` : "");
const answersHtml = ({ values, files }) => {
  const rows = FIELDS.map(([k, label]) => [label, shownAnswer(values, k)]).concat(files.length ? [["Documents", files.map((f) => f.name).join("\n")]] : []);
  return `<table role="presentation" style="border-collapse:collapse;width:100%;font-family:'Times New Roman',Times,serif;font-size:16px;color:#1b2233">${rows.map(([label, v]) => `<tr><th align="left" valign="top" style="padding:8px 16px 8px 0;border-bottom:1px solid #eee8da;font-weight:normal;color:#5b6273;width:38%">${escapeHtml(label)}</th><td valign="top" style="padding:8px 0;border-bottom:1px solid #eee8da;white-space:pre-wrap">${escapeHtml(v)}</td></tr>`).join("")}</table>`;
};
// The navy band with the wordmark, as on the site and the PDF, around an email's words.
const letter = (inner) => `<div style="background:#f4f1ea;padding:24px 12px"><div style="max-width:620px;margin:0 auto;background:#ffffff;border:1px solid #ddd6c4">`
  + `<div style="background:#101c34;border-bottom:3px solid #c3a254;padding:20px 28px;font-family:'Times New Roman',Times,serif;font-size:22px;font-weight:bold;font-variant:small-caps;letter-spacing:.02em;color:#ffffff">The DingDong Foundation</div>`
  + `<div style="padding:24px 28px 28px;font-family:'Times New Roman',Times,serif;font-size:17px;line-height:1.5;color:#1b2233">${inner}</div></div></div>`;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const subjectName = (values) => values.org.replace(/\s+/g, " ").slice(0, 120);

const attachmentsOf = async (files) => Promise.all(files.map(async (f) => ({
  filename: f.name.replace(/[\r\n"]/g, "").slice(-120),
  content: Buffer.from(await f.arrayBuffer()).toString("base64"),
})));

// To the foundation: the PDF first, then the applicant's own files, and the answers in the body.
const buildEmail = async (inquiry, when, pdf) => {
  const { values, files } = inquiry;
  const at = receivedAt(when);
  const intro = `A grant inquiry was sent from the Apply page on ${at.date} at ${at.time}.`
    + (pdf ? ` It is attached as a PDF${files.length ? `, with ${plural(files.length, "document", "documents")} from the applicant` : ""}.` : files.length ? ` The applicant attached ${plural(files.length, "document", "documents")}.` : "");
  const attachments = (pdf ? [{ filename: inquiryFileName(values, when), content: pdf.toString("base64") }] : []).concat(await attachmentsOf(files));
  return {
    from: FROM,
    to: [TO],
    reply_to: values.email,
    subject: `Grant inquiry: ${subjectName(values)}`,
    text: `${intro}\n\n${answersText(inquiry)}`,
    html: letter(`<p style="margin:0 0 18px">${escapeHtml(intro)}</p>${answersHtml(inquiry)}`),
    ...(attachments.length ? { attachments } : {}),
  };
};

// To the applicant (Rogan, 2026-12-11: "The applicant should get a received your application
// email"). The words are the site's thank-you and nothing the form was given: no name, no
// organization, no copy of the answers. Anyone can type any address into the form, so a
// confirmation that repeated their words would let a stranger send their own text from the
// foundation's address to anyone. Only the date (ours) and the number of documents go in. One
// confirmation per address a day; replies to the sending address are not read.
const buildConfirmation = (inquiry, when) => {
  const { values, files } = inquiry;
  const at = receivedAt(when);
  const received = `Thank you. We have received your grant inquiry of ${at.date}${files.length ? `, with ${plural(files.length, "document", "documents")}` : ""}. We will review it and reply by email.`;
  const auto = "This message was sent automatically. Please do not reply to it.";
  return {
    from: FROM,
    to: [values.email],
    subject: "We have received your grant inquiry",
    text: `${received}\n\n${auto}\n`,
    html: letter(`<p style="margin:0 0 18px">${escapeHtml(received)}</p><p style="margin:0;font-size:15px;color:#5b6273">${escapeHtml(auto)}</p>`),
  };
};
const confirmed = new Map();
const CONFIRM_WINDOW = 24 * 60 * 60 * 1000;
const confirmAgain = (address) => {
  const key = address.toLowerCase();
  const now = Date.now();
  if (confirmed.size > 5000) for (const [k, t] of confirmed) if (now - t > CONFIRM_WINDOW) confirmed.delete(k);
  if (now - (confirmed.get(key) || 0) < CONFIRM_WINDOW) return false;
  confirmed.set(key, now);
  return true;
};

const send = async (email) => {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error("RESEND_API_KEY is not set");
  const res = await fetch(RESEND_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(email),
  });
  if (!res.ok) throw new Error(`Resend answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
};

// The page's script asks for JSON. A browser without script posts the form itself and is sent
// to the thank-you page, or shown a short page saying what to fix.
const answer = (req, res, status, body) => {
  const wantsJson = /application\/json/.test(req.headers.accept || "");
  if (wantsJson) {
    res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(JSON.stringify(body));
  } else if (body.ok) {
    res.writeHead(303, { Location: "/apply/sent/" });
    res.end();
  } else {
    res.writeHead(status, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    res.end(`<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Inquiry not sent</title><body style="font:20px/1.5 'Times New Roman',serif;max-width:40rem;margin:4rem auto;padding:0 1rem"><p>${escapeHtml(body.message)}</p><p><a href="/apply/">Back to the form</a></p></body></html>`);
  }
};

const MESSAGES = {
  missing: "Some required fields are empty. Please go back and complete them.",
  email: "The email address does not look complete. Please go back and check it.",
  dates: "Please choose the start and completion dates from the calendar.",
  files: "Please attach no more than 10 files.",
  size: "Please keep the files under 25 MB in all.",
  type: "Please attach PDF files, images, or Word documents only.",
  busy: "Too many inquiries were sent from here in a short time. Please try again in a few minutes.",
  failed: "Your inquiry could not be sent. Please try again in a few minutes.",
};
const fail = (req, res, status, code) => answer(req, res, status, { ok: false, error: code, message: MESSAGES[code] });

const server = createServer(async (req, res) => {
  if (launchGate(req, res)) return; // the midnight launch (launch-gate.mjs); remove after it
  if (req.url.split("?")[0] !== "/api/apply") { res.writeHead(404).end(); return; }
  if (req.method !== "POST") { res.writeHead(405, { Allow: "POST" }).end(); return; }
  const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
  const type = req.headers["content-type"] || "";
  if (!/^multipart\/form-data/.test(type)) return fail(req, res, 400, "failed");
  if (Number(req.headers["content-length"] || 0) > MAX_BODY_BYTES) return fail(req, res, 413, "size");

  // Read the body with a ceiling, then let the platform's own parser read the multipart form.
  const chunks = [];
  let total = 0;
  try {
    for await (const chunk of req) {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) return fail(req, res, 413, "size");
      chunks.push(chunk);
    }
  } catch { return; }
  let form;
  try {
    form = await new Request("http://localhost/api/apply", { method: "POST", headers: { "content-type": type }, body: Buffer.concat(chunks) }).formData();
  } catch { return fail(req, res, 400, "failed"); }

  // A field no person sees or fills in; anything in it is a robot. It is told the inquiry went.
  if (clean(form.get("fax"), 200)) return answer(req, res, 200, { ok: true });
  const inquiry = await readInquiry(form);
  if (inquiry.error) return fail(req, res, 400, inquiry.error);
  // Only complete inquiries count toward the limit, so fixing a mistake never locks anyone out.
  if (limited(ip)) return fail(req, res, 429, "busy");
  const when = new Date();
  // The PDF is a courtesy: if it cannot be drawn, the inquiry still goes, without it.
  let pdf = null;
  try {
    pdf = await buildInquiryPdf({ values: inquiry.values, files: inquiry.files, when, types: Object.values(PTYPE) });
  } catch (err) {
    console.error(`[apply] no PDF: ${err.message}`);
  }
  try {
    await send(await buildEmail(inquiry, when, pdf));
  } catch (err) {
    console.error(`[apply] not sent: ${err.message}`);
    return fail(req, res, 502, "failed");
  }
  console.log(`[apply] sent: ${inquiry.files.length} file(s)${pdf ? " and the PDF" : ""}`);
  // The inquiry has gone; a confirmation that fails is logged, never reported as a failed send.
  if (confirmAgain(inquiry.values.email)) {
    try {
      await send(buildConfirmation(inquiry, when));
      console.log("[apply] confirmation sent");
    } catch (err) {
      console.error(`[apply] confirmation not sent: ${err.message}`);
    }
  } else console.log("[apply] confirmation skipped: one already sent to this address today");
  answer(req, res, 200, { ok: true });
});

server.requestTimeout = 120000;
server.listen(PORT, () => console.log(`[apply] listening on ${PORT}`));
