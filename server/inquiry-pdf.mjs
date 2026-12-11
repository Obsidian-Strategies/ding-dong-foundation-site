// The grant inquiry as a one- or two-page PDF, attached to the email the foundation receives
// (Rogan, 2026-12-11: the inquiry should come through as the formatted PDF of the sample made on
// 2026-12-08). Drawn with pdfkit in the sample's layout: the navy masthead with the round bell and
// the motto, the organization as the title, the four figures, her fields in her order under the
// form's five groups, the documents, and a box for the foundation's own notes.
//
// Body text is the PDF's built-in Times, so nothing is embedded but the motto's script and the
// bell. Characters Times cannot show are simplified (an accent dropped) or shown as "?"; the email
// beside the PDF always carries the exact text.
import PDFDocument from "pdfkit";
import { readFileSync } from "node:fs";

const asset = (path) => { try { return readFileSync(new URL(path, import.meta.url)); } catch { return null; } };
const BELL = asset("../src/uploads/footer-bell.jpg");
// The motto's script as TrueType (pdfkit draws nothing from the site's WOFF2 copy); made from
// src/fonts/great-vibes-latin.woff2 with fontTools on 2026-12-11. SIL Open Font License, see
// src/fonts/OFL-GreatVibes.txt.
const SCRIPT = asset("./great-vibes-latin.ttf");

const C = {
  navy: "#101c34", navy2: "#1d2f4e", ink: "#1b2233", muted: "#5b6273", gold: "#a6862f", goldSoft: "#c3a254",
  goldLight: "#e6d094", wash: "#f6efdc", rule: "#ddd6c4", paper: "#fffdf8", faint: "#9a9fab", off: "#8a8f9b", hair: "#eee8da",
};
const PAGE_W = 612, PAGE_H = 792, LEFT = 54, RIGHT = 54, TOP = 54, BOTTOM = 64;
const WIDTH = PAGE_W - LEFT - RIGHT;
const ROMAN = "Times-Roman", BOLD = "Times-Bold", ITALIC = "Times-Italic";
const ZONE = "America/New_York"; // Sarasota

// Times in a PDF covers Windows-1252. Anything else is simplified or replaced.
const WIN_EXTRA = new Set([..."€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ"]);
export const pdfText = (s) => String(s ?? "").replace(/\t/g, "    ").normalize("NFC").replace(/[^\n\x20-\x7e\xa0-\xff]/gu, (ch) =>
  WIN_EXTRA.has(ch) ? ch : (ch.normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^\x20-\x7e\xa0-\xff]/g, "") || "?"));

// "40000" or "$40,000.00" reads as $40,000; anything else ("about 40k") as typed.
const money = (v) => {
  const n = String(v).replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(n)) return v;
  const num = Number(n);
  return "$" + num.toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(num) ? 0 : 2, maximumFractionDigits: 2 });
};
const fileKind = (name) => {
  const ext = (name.match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase() || "";
  if (ext === "pdf") return "PDF";
  if (ext === "doc" || ext === "docx") return "Word document";
  if (/^(jpe?g|png|heic|heif|gif|webp|tiff?)$/.test(ext)) return "Photograph";
  return ext.toUpperCase() || "File";
};

// A day as the date pickers send it ("2027-03-15"), checked to be a real one.
export const isoDay = (s) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || "")) return false;
  const d = new Date(`${s}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};
// "2027-03-15" reads "March 15, 2027"; anything else is shown as it came.
export const longDate = (s) => (isoDay(s)
  ? new Date(`${s}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" })
  : String(s ?? ""));

export const receivedAt = (when) => ({
  date: when.toLocaleDateString("en-US", { timeZone: ZONE, month: "long", day: "numeric", year: "numeric" }),
  time: when.toLocaleTimeString("en-US", { timeZone: ZONE, hour: "numeric", minute: "2-digit" }).replace(/\s?AM$/, " a.m.").replace(/\s?PM$/, " p.m."),
});

export const inquiryFileName = (values, when) => {
  const slug = String(values.org).normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-").slice(0, 60) || "Inquiry";
  return `Grant-Inquiry-${slug}-${when.toLocaleDateString("en-CA", { timeZone: ZONE })}.pdf`;
};

// values: the checked inquiry from apply.mjs; files: [{ name }]; when: a Date; types: every
// project type on the form, in its order, so the ticked ones show among them.
export const buildInquiryPdf = ({ values, files, when, types }) => new Promise((resolve, reject) => {
  const doc = new PDFDocument({
    size: "LETTER", margins: { top: TOP, bottom: BOTTOM, left: LEFT, right: RIGHT }, bufferPages: true,
    info: { Title: pdfText(`Grant Inquiry: ${values.org}`), Author: "The DingDong Foundation website" },
  });
  const chunks = [];
  doc.on("data", (c) => chunks.push(c));
  doc.on("end", () => resolve(Buffer.concat(chunks)));
  doc.on("error", reject);
  if (SCRIPT) doc.registerFont("Script", SCRIPT);

  const bottom = () => PAGE_H - BOTTOM;
  const ensure = (h) => { if (doc.y + h > bottom()) { doc.addPage(); doc.y = TOP; } };
  const at = receivedAt(when);
  // Text at a set place that never moves pdfkit's own cursor or starts a page.
  const put = (str, x, y, opts = {}) => { const keep = doc.y; doc.text(pdfText(str), x, y, { lineBreak: false, ...opts }); doc.y = keep; };
  const height = (str, font, size, width, opts = {}) => doc.font(font).fontSize(size).heightOfString(pdfText(str), { width, ...opts });
  const caps = (str, font, size, color, x, y, opts = {}) => { doc.font(font).fontSize(size).fillColor(color); put(String(str).toUpperCase(), x, y, opts); };

  // --- Masthead ---------------------------------------------------------------------------
  const MAST = 104;
  doc.rect(0, 0, PAGE_W, MAST).fill(C.navy);
  doc.rect(0, MAST - 3, PAGE_W, 3).fill(C.goldSoft);
  const cx = LEFT + 31, cy = MAST / 2 - 1;
  if (BELL) {
    doc.save(); doc.circle(cx, cy, 31).clip(); doc.image(BELL, cx - 31, cy - 31, { width: 62, height: 62 }); doc.restore();
    doc.circle(cx, cy, 31).lineWidth(1.5).strokeColor(C.goldSoft).stroke();
  }
  // The wordmark in small capitals, as on her card: capitals full size, the rest smaller.
  let x = LEFT + 80;
  const baseline = cy - 2;
  for (const run of "The DingDong Foundation".match(/[A-Z]+|[^A-Z]+/g)) {
    const big = /^[A-Z]/.test(run);
    doc.font(BOLD).fontSize(big ? 21 : 16).fillColor("#ffffff");
    const t = big ? run : run.toUpperCase();
    put(t, x, baseline, { baseline: "alphabetic" });
    x += doc.widthOfString(t);
  }
  if (SCRIPT) { doc.font("Script").fontSize(16).fillColor(C.goldLight); put("Make a Joyful Noise to the Lord", LEFT + 80, baseline + 6); }
  caps("Grant Inquiry", ROMAN, 9, C.goldLight, LEFT, cy - 14, { width: WIDTH, align: "right", characterSpacing: 1.3 });
  doc.font(ROMAN).fontSize(10.5).fillColor("#ffffff");
  put(`Received ${at.date}`, LEFT, cy + 1, { width: WIDTH, align: "right" });

  // --- Title ------------------------------------------------------------------------------
  doc.y = MAST + 24;
  caps("First inquiry from the website", ROMAN, 9, C.gold, LEFT, doc.y, { characterSpacing: 1.4 });
  doc.y += 15;
  doc.font(BOLD).fontSize(25).fillColor(C.navy).text(pdfText(values.org), LEFT, doc.y, { width: WIDTH, lineGap: -2 });
  doc.y += 6;
  // The project types as small tags, then who sent it and when.
  x = LEFT;
  for (const type of values.ptype) {
    doc.font(ROMAN).fontSize(8.5);
    const label = pdfText(type.toUpperCase());
    const w = doc.widthOfString(label, { characterSpacing: 0.7 }) + 14;
    if (x + w > LEFT + WIDTH) { x = LEFT; doc.y += 20; }
    doc.rect(x, doc.y, w, 15).fillAndStroke(C.wash, C.goldSoft);
    doc.fillColor(C.navy); put(label, x + 7, doc.y + 4, { characterSpacing: 0.7 });
    x += w + 6;
  }
  doc.y += 22;
  doc.font(ROMAN).fontSize(11).fillColor(C.muted)
    .text(pdfText(`Sent by ${values.contact}, ${values.role}, on ${at.date} at ${at.time}`), LEFT, doc.y, { width: WIDTH });
  doc.y += 12;

  // The four figures in a strip.
  const figures = [
    ["Total project cost", money(values.cost)],
    ["Funds already raised", money(values.raised)],
    ["Grant requested", money(values.requested)],
    ["Start / completion", values.start || values.completion ? `${values.start ? longDate(values.start) : "Not given"} / ${values.completion ? longDate(values.completion) : "Not given"}` : ""],
  ];
  const cellW = WIDTH / 4, pad = 12;
  const valueSize = (i) => (i === 3 ? 11.5 : 15);
  const cellH = Math.max(...figures.map(([, v], i) => 30 + height(v || "Not given", BOLD, valueSize(i), cellW - pad * 2))) + 10;
  const top = doc.y;
  doc.rect(LEFT, top, WIDTH, cellH).fillAndStroke(C.paper, C.rule);
  figures.forEach(([k, v], i) => {
    const fx = LEFT + i * cellW;
    if (i) doc.moveTo(fx, top).lineTo(fx, top + cellH).lineWidth(1).strokeColor(C.rule).stroke();
    caps(k, ROMAN, 7.5, C.muted, fx + pad, top + 11, { characterSpacing: 0.9 });
    const keep = doc.y;
    if (v) doc.font(BOLD).fontSize(valueSize(i)).fillColor(C.navy).text(pdfText(v), fx + pad, top + 27, { width: cellW - pad * 2, lineGap: -1 });
    else doc.font(ITALIC).fontSize(12).fillColor(C.faint).text("Not given", fx + pad, top + 29, { width: cellW - pad * 2 });
    doc.y = keep;
  });
  doc.y = top + cellH + 18;
  doc.moveTo(LEFT, doc.y).lineTo(LEFT + WIDTH, doc.y).lineWidth(1).strokeColor(C.rule).stroke();
  doc.y += 6;

  // --- Sections ---------------------------------------------------------------------------
  const heading = (title, room = 70) => {
    doc.y += 18;
    ensure(room);
    doc.font(BOLD).fontSize(9.5).fillColor(C.gold);
    const label = title.toUpperCase();
    put(label, LEFT, doc.y, { characterSpacing: 1.6 });
    const w = doc.widthOfString(label, { characterSpacing: 1.6 });
    doc.moveTo(LEFT + w + 10, doc.y + 5).lineTo(LEFT + WIDTH, doc.y + 5).lineWidth(1).strokeColor(C.rule).stroke();
    doc.y += 20;
  };
  const GAP = 28, COL = (WIDTH - GAP) / 2;
  // One row of the two-column list: [[label, value, wide?], ...].
  const itemHeight = ([label, value], w) => 14 + height(value || "Not given", ROMAN, 12, w);
  const item = ([label, value], ix, w) => {
    caps(label, ROMAN, 8, C.muted, ix, doc.y, { characterSpacing: 0.8 });
    const keep = doc.y;
    if (value) doc.font(ROMAN).fontSize(12).fillColor(C.ink).text(pdfText(value), ix, doc.y + 12, { width: w });
    else doc.font(ITALIC).fontSize(12).fillColor(C.faint).text("Not given", ix, doc.y + 12, { width: w });
    doc.y = keep;
  };
  const rows = (items) => {
    for (let i = 0; i < items.length;) {
      const wide = items[i][2] || !items[i + 1] || items[i + 1][2];
      const pair = wide ? [items[i]] : [items[i], items[i + 1]];
      const h = Math.max(...pair.map((it) => itemHeight(it, wide ? WIDTH : COL)));
      ensure(h);
      pair.forEach((it, j) => item(it, LEFT + j * (COL + GAP), wide ? WIDTH : COL));
      doc.y += h + 10;
      i += pair.length;
    }
  };
  const label = (str) => { caps(str, ROMAN, 8, C.muted, LEFT, doc.y, { characterSpacing: 0.8 }); doc.y += 14; };

  heading("Organization");
  rows([
    ["Legal name of organization", values.org, true],
    ["EIN", values.ein], ["Registered 501(c)(3)", values.c3],
    ["Physical address", values.address], ["Mailing address", values.mailing],
    ["Website", values.website, true],
  ]);

  heading("Contact");
  rows([["Contact person", values.contact], ["Title", values.role], ["Email", values.email], ["Phone", values.phone]]);

  heading("Project");
  label("Project type");
  x = LEFT;
  for (const type of types) {
    const on = values.ptype.includes(type);
    doc.font(on ? BOLD : ROMAN).fontSize(11);
    const w = 16 + doc.widthOfString(type);
    if (x + w > LEFT + WIDTH) { x = LEFT; doc.y += 18; }
    if (on) {
      doc.rect(x, doc.y + 1, 10, 10).fill(C.gold);
      doc.moveTo(x + 2.2, doc.y + 6.2).lineTo(x + 4.4, doc.y + 8.6).lineTo(x + 8, doc.y + 3.4).lineWidth(1.3).strokeColor("#ffffff").stroke();
    } else doc.rect(x + 0.5, doc.y + 1.5, 9, 9).lineWidth(1).strokeColor(C.faint).stroke();
    doc.font(on ? BOLD : ROMAN).fontSize(11).fillColor(on ? C.navy : C.off);
    put(type, x + 16, doc.y);
    x += w + 22;
  }
  doc.y += 24;
  ensure(60);
  label("Project description");
  // The description in a pale panel with a gold edge, a paragraph at a time so the panel can
  // carry over to the next page; a paragraph too long for the page is split at a full line.
  const textX = LEFT + 18, textW = WIDTH - 34;
  const panel = (str, first, last) => {
    const padTop = first ? 11 : 0, padBottom = last ? 11 : 8;
    const h = height(str, ROMAN, 12, textW, { lineGap: 1.5 });
    doc.rect(LEFT, doc.y, WIDTH, padTop + h + padBottom).fill(C.paper);
    doc.rect(LEFT, doc.y, 3, padTop + h + padBottom).fill(C.goldSoft);
    const keep = doc.y;
    doc.font(ROMAN).fontSize(12).fillColor(C.ink).text(pdfText(str), textX, keep + padTop, { width: textW, lineGap: 1.5 });
    doc.y = keep + padTop + h + padBottom;
  };
  const paragraphs = values.description.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  paragraphs.forEach((para, i) => {
    let rest = para;
    let first = i === 0;
    const last = i === paragraphs.length - 1;
    for (;;) {
      const room = bottom() - doc.y - (first ? 11 : 0) - 11;
      if (height(rest, ROMAN, 12, textW, { lineGap: 1.5 }) <= room) { panel(rest, first, last); break; }
      const words = rest.split(" ");
      let lo = 0, hi = words.length;
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        if (height(words.slice(0, mid).join(" "), ROMAN, 12, textW, { lineGap: 1.5 }) <= room) lo = mid; else hi = mid - 1;
      }
      if (lo > 0) { panel(words.slice(0, lo).join(" "), first, false); rest = words.slice(lo).join(" "); first = false; }
      doc.addPage(); doc.y = TOP;
    }
  });

  heading("Budget and Timing");
  rows([
    ["Total project cost", money(values.cost)], ["Funds already raised", money(values.raised)],
    ["Grant amount requested", money(values.requested), true],
    ["Approximate start date", longDate(values.start)], ["Approximate completion date", longDate(values.completion)],
  ]);

  heading("Supporting Documents", 50);
  if (!files.length) {
    doc.font(ITALIC).fontSize(11.5).fillColor(C.muted).text("No documents were attached.", LEFT, doc.y, { width: WIDTH });
  } else {
    caps("File", ROMAN, 8, C.muted, LEFT + 28, doc.y, { characterSpacing: 0.8 });
    caps("Type", ROMAN, 8, C.muted, LEFT, doc.y, { width: WIDTH, align: "right", characterSpacing: 0.8 });
    doc.y += 13;
    doc.moveTo(LEFT, doc.y).lineTo(LEFT + WIDTH, doc.y).lineWidth(1).strokeColor(C.rule).stroke();
    files.forEach((f, i) => {
      const h = height(f.name, ROMAN, 11.5, WIDTH - 140) + 12;
      ensure(h);
      doc.font(ROMAN).fontSize(11.5).fillColor(C.gold); put(String(i + 1), LEFT, doc.y + 6);
      doc.fillColor(C.muted); put(fileKind(f.name), LEFT, doc.y + 6, { width: WIDTH, align: "right" });
      const keep = doc.y;
      doc.fillColor(C.ink).text(pdfText(f.name), LEFT + 28, keep + 6, { width: WIDTH - 140 });
      doc.y = keep + h;
      doc.moveTo(LEFT, doc.y).lineTo(LEFT + WIDTH, doc.y).lineWidth(0.75).strokeColor(C.hair).stroke();
    });
    doc.font(ITALIC).fontSize(10).fillColor(C.muted);
    doc.y += 8;
    put("The files are attached to the same email.", LEFT, doc.y);
    doc.y += 14;
  }
  doc.y += 16;
  ensure(30);
  doc.font(ITALIC).fontSize(10).fillColor(C.muted).text(
    "Shown to the applicant on the form: “Funded projects may be featured on this site, including the church, the work, and the artisans who carried it out.”",
    LEFT, doc.y, { width: WIDTH });

  // --- For the foundation's own use -------------------------------------------------------
  doc.y += 20;
  ensure(170);
  const boxTop = doc.y, boxH = 164;
  doc.rect(LEFT, boxTop, WIDTH, boxH).lineWidth(1).strokeColor(C.navy2).stroke();
  doc.rect(LEFT, boxTop, WIDTH, 22).fill(C.navy);
  caps("For Foundation Use", ROMAN, 9, C.goldLight, LEFT + 14, boxTop + 7, { characterSpacing: 1.4 });
  let bx = LEFT + 14;
  const optY = boxTop + 36;
  for (const opt of ["Passes first review", "Ask for more information", "Not a fit"]) {
    doc.rect(bx + 0.5, optY + 0.5, 10, 10).lineWidth(1).strokeColor(C.faint).stroke();
    doc.font(ROMAN).fontSize(10.5).fillColor(C.ink); put(opt, bx + 17, optY);
    bx += 17 + doc.widthOfString(opt) + 28;
  }
  const colW = (WIDTH - 28 - 48) / 3;
  ["Read by", "Date", "Replied on"].forEach((l, i) => {
    const lx = LEFT + 14 + i * (colW + 24);
    doc.font(ROMAN).fontSize(10).fillColor(C.muted); put(l, lx, optY + 26);
    doc.moveTo(lx, optY + 58).lineTo(lx + colW, optY + 58).lineWidth(0.75).strokeColor("#b9b4a6").stroke();
  });
  doc.font(ROMAN).fontSize(10).fillColor(C.muted); put("Notes", LEFT + 14, optY + 68);
  [92, 112].forEach((dy) => doc.moveTo(LEFT + 14, optY + dy).lineTo(LEFT + WIDTH - 14, optY + dy).lineWidth(0.75).strokeColor("#b9b4a6").stroke());

  // --- Footer on every page -----------------------------------------------------------------
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(range.start + i);
    doc.page.margins.bottom = 0;
    doc.font(ROMAN).fontSize(8.5).fillColor(C.muted);
    put("The DingDong Foundation, Inc.  ·  A 501(c)(3) private foundation  ·  Sarasota, Florida", LEFT, PAGE_H - 40);
    put(`Page ${i + 1} of ${range.count}`, LEFT, PAGE_H - 40, { width: WIDTH, align: "right" });
    doc.page.margins.bottom = BOTTOM;
  }
  doc.end();
});
