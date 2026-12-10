// WCAG contrast check for every text/background pair the site uses (navy/gold dark theme).
// Tokens are parsed from src/css/tokens/colors.css.
// Usage: node tests/contrast.mjs   (run from site/)
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/css/tokens/colors.css", import.meta.url), "utf8");
const tokens = {};
for (const m of css.matchAll(/--([a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)) tokens[m[1]] = m[2];

function luminance(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) =>
    v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  );
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
// Frosted-glass buttons are a translucent navy tint over the page; the effective colour is
// the tint composited on the surface beneath. Alpha mirrors --glass-frost in src/css/site.css.
const GLASS = { "navy glass": ["navy-800", 0.5] };
function over(tintHex, alpha, bgHex) {
  const ch = (h, i) => parseInt(h.slice(i, i + 2), 16);
  return "#" + [1, 3, 5].map((i) => Math.round(alpha * ch(tintHex, i) + (1 - alpha) * ch(bgHex, i)).toString(16).padStart(2, "0")).join("");
}
function ratio(a, b) {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

// Nothing on the site is WCAG "large text" at 21.33px/400, so 4.5:1 applies to everything.
const PAIRS = [];
for (const bg of ["navy-900", "navy-925", "navy-800", "navy-700"]) {
  PAIRS.push(
    ["white", bg, "body text, headings"],
    ["ivory-50", bg, "engaged fund card text (legacy pair, still approved)"],
    ["ivory-300", bg, "muted text, nav"],
    ["ivory-400", bg, "faint text, attributions, placeholders"],
    ["gold-300", bg, "eyebrows, links, wordmark, headline emphasis"],
    ["gold-200", bg, "link hover"],
    ["rose-300", bg, "errors"],
    ["sage-300", bg, "correct marks"],
  );
}
PAIRS.push(
  ["navy-950", "gold-400", "primary/warm button label, active nav"],
  ["navy-950", "gold-300", "primary/warm button hover label, Give line button pressed"],
  ["gold-200", "navy-600", "tag label"],
  ["rose-200", "navy-600", "rose tag label"],
  ["white", "navy-950", "footer name and email"],
  ["ivory-50", "navy-950", "footer wordmark"],
  ["ivory-300", "navy-950", "footer links, contact"],
  ["ivory-400", "navy-950", "footer legal line, Ave Maria"],
  ["gold-400", "navy-950", "footer Ding Dong"],
  ["white", "navy-700", "header wordmark (white since 2026-11-13, on surface-card)"],
  ["gold-200", "navy-950", "footer link hover"],
);
PAIRS.push(
  ["navy-950", "ivory-50", "entrance button label (hairline pill)"],
  ["gold-700", "ivory-50", "entrance motto (script)"],
  ["gold-300", "navy-wash-peak", "motto on the hero wash"],
  ["white", "navy-wash-peak", "lede on the hero wash"],
  ["ivory-50", "navy-wash-peak", "lede on the hero wash (legacy pair)"],
);
// The entrance overlay is not flat ivory-50: .intro__glow sits behind the motto and button (a
// gold-300 -> gold-400 radial, opacity 0.7 once introGlow finishes), so their real background
// is that glow composited on the ivory ground. Model it the same way the glass buttons are
// modelled above, with the shared over() helper.
tokens["intro glow on ivory"] = over(tokens["gold-400"], 0.7, tokens["ivory-50"]);
PAIRS.push(
  ["gold-700", "intro glow on ivory", "entrance motto over the glow"],
  ["navy-950", "intro glow on ivory", "entrance button label over the glow"],
);
// Home hero: no words sit over the bell photo at any width since 2026-12-02 (client, relayed:
// the text was covering the bell). The motto, the citation, and the paragraph sit under the
// photo on the page navy (--surface-page, navy-900), with the next section's navy-925 fade
// behind the foot of the paragraph. Until then the words lay over the photo on a 0.85 navy
// wash, modelled here over pure white. tests/structure.mjs holds that nothing is laid over
// the photo, so the pairs to check are the plain ones.
PAIRS.push(
  ["gold-300", "navy-900", "Jubilate Deo and the English motto under the hero photo"],
  ["white", "navy-900", "Psalm 100:1 citation and the hero paragraph under the photo"],
  ["white", "navy-925", "foot of the hero paragraph over the next section's fade"],
);

for (const [name, [tint, alpha]] of Object.entries(GLASS)) {
  for (const bg of ["navy-900", "navy-925", "navy-800", "navy-700"]) {
    const key = `${name} on ${bg}`;
    tokens[key] = over(tokens[tint], alpha, tokens[bg]);
    PAIRS.push(["white", key, "glass button label"], ["ivory-50", key, "glass button label (legacy pair)"], ["gold-300", key, "glass button accent"]);
  }
}

// Warm/primary buttons (.btn, .btn--warm) push their frost pane to a near-opaque gold tint
// instead of navy glass, so the label reads navy-950-on-gold. Alphas mirror .btn::after /
// .btn:hover::after / .btn:active::after in site.css. Checked against every surface a bare
// .btn can sit on (guidelines.njk and questions.njk put it directly on --surface-sunk).
const WARM_GLASS = {
  "warm rest": ["gold-400", 0.7],
  "warm hover": ["gold-400", 0.85],
  "warm active": ["gold-400", 0.75],
};
for (const [name, [tint, alpha]] of Object.entries(WARM_GLASS)) {
  for (const bg of ["navy-900", "navy-925", "navy-800", "navy-700"]) {
    const key = `${name} on ${bg}`;
    tokens[key] = over(tokens[tint], alpha, tokens[bg]);
    PAIRS.push(["navy-950", key, "warm button label"]);
  }
}

// Open FAQ bar: the pane takes a gentle gold tint but keeps the light label (see
// .faq__bar[aria-expanded="true"]::after, rgba(217, 189, 120, 0.3)). The Give amount buttons
// that shared this tint left with the mock donate flow on 2026-09-29.
const TINTED_GLASS = {
  "open rest": ["gold-400", 0.3],
};
for (const [name, [tint, alpha]] of Object.entries(TINTED_GLASS)) {
  for (const bg of ["navy-900", "navy-925", "navy-800", "navy-700"]) {
    const key = `${name} on ${bg}`;
    tokens[key] = over(tokens[tint], alpha, tokens[bg]);
    PAIRS.push(["white", key, "open FAQ bar label"], ["ivory-50", key, "open FAQ bar label (legacy pair)"]);
  }
}

let failures = 0;
for (const [fg, bg, why] of PAIRS) {
  if (!tokens[fg] || !tokens[bg]) { console.log(`FAIL missing token --${tokens[fg] ? bg : fg}`); failures++; continue; }
  const r = ratio(tokens[fg], tokens[bg]);
  const ok = r >= 4.5;
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} --${fg} on --${bg} = ${r.toFixed(2)} — ${why}`);
}
if (failures) { console.error(`\n${failures} contrast failure(s)`); process.exit(1); }
console.log(`\nAll ${PAIRS.length} contrast checks passed`);
