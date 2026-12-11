# The DingDong Foundation — Website

Public source for [TheDingDongFoundation.org](https://thedingdongfoundation.org). Eight static pages built with [Eleventy](https://www.11ty.dev/) from the Claude Design handoff (design system + 7-page prototype).

- Client preview and live (today): Railway, deploys on every push to `main`. A separate preview link is planned, see CLAUDE.md.
- https://web-production-af1a6.up.railway.app (builds the Dockerfile)

Planning docs and client materials live in the private [ding-dong-foundation](https://github.com/Obsidian-Strategies/ding-dong-foundation) repo. Managed by Obsidian Strategies.

## Layout

```
src/
  _includes/base.njk         shared layout: sticky header, footer, nav
  index.njk                  Home            /
  inspirations.njk           Inspirations    /inspirations/
  story.njk                  redirect        /story/ → /inspirations/
  guidelines.njk             Guidelines      /guidelines/
  apply.njk                  Apply           /apply/       (her first-inquiry form, the dates as two fields since 2026-12-11, plus up to ten documents; sent by server/apply.mjs as an email with a PDF of the inquiry, and a confirmation to the applicant; last nav link, 2026-10-10)
  grants.njk                 held, permalink false (hidden until the first grant, 2026-09-29)
  questions.njk              redirect        /questions/ → /guidelines/#questions (on Guidelines since 2026-12-08; on Resources from 2026-10-05)
  donate.njk                 Give            /donate/      (Stripe Payment Link button plus check; fee absorbed, receipts automatic)
  resources.njk              Resources       /resources/   (her maker lists of 2026-09-29 in three trades, then the questions)
  prayer-for-the-world.njk   held, permalink false
  _data/site.json            stripePaymentLink (empty until the Stripe account is connected; then the Give button links to it)
  css/tokens/*.css           design tokens, ported verbatim from the design system
  css/styles.css             token entry point (@imports)
  css/site.css                component + page styles
  js/site.js                 bell intro (strikes, skip, exit) + apply/donate UI states (submissions are stubbed)
  fonts/                     Great Vibes latin woff2 (OFL), the only webfont
  favicon.svg                the entrance bell, gold on navy
  uploads/                   client photography, plus fund-bells.jpg (generated, to be replaced); see CREDITS.md. No photo has words under it since 2026-12-07; the three verses stand under the Home fund cards.
  audio/bell.mp3             intro bell strike (Pixabay #293423, Pixabay Content License)
tests/                       dependency-free checks (see below)
```

## Develop

```
npm install
npx @11ty/eleventy --serve     # http://localhost:8080/
```

## Test

```
npx @11ty/eleventy
node tests/contrast.mjs        # every text/background token pair clears WCAG AA (4.5:1)
node tests/structure.mjs       # per-page contract: nav, footer, verbatim texts, forms, 16pt type floor
```

## Design rules that must hold

The full design system (palette, type scale, spacing, components, and how to change them) is `docs/design-system/README.md` in the private repo. The token files here are the machine source; that document explains them.

- Nothing smaller than 12pt (16px); body text 20px (client, 2026-09-29). The token scale has no smaller size.
- Title case on every heading (client, 2026-11-13), small words lowercase as in "Apply for a Grant"; questions and field labels are not headings; the nav link "Apply for a Grant" is capitalized to match the page title since 2026-12-02. No emoji. Buttons are verb phrases — never "Submit" or "Learn more".
- The founder is anonymous: no name, no bio, no photo credits. No email address, contact link, or ask form anywhere (client, 2026-09-29). The footer is the legal name and "Sarasota, Florida" only; a PO Box line is pending.
- Verbatim texts are never rewritten: every Home text from Judy's 2026-09-10 PDF (hero paragraph, Why we ring, What we fund). The Lord's Prayer, Psalm 23, and Psalm 91, hers line for line (email of 2026-11-22), end Inspirations since 2026-12-03 from `src/_data/scriptures.json`: italic in the motto's gold, white labels, drifting upward with script and whole and still without it or under reduced motion. The credibility line and the hero photo caption left Home on 2026-09-27. The filed purpose statement is not on the site.
- Every page has the same shape (2026-09-29): one 1200px column, one left edge, a plain h1 and one white paragraph on the hero, then h2 plus white paragraphs (`.section-p`) per section. Exceptions since 2026-11-13: on Inspirations the title, three paragraphs, and one photo (the crucifix photo since 2026-12-07) are one block, then Carried With Prayer (the row of three photos between them came off on 2026-12-08); the questions are the last section of Guidelines since 2026-12-08; on Give and Resources the title block shares its section and its photo with the text under it. Home since 2026-12-07 (Rogan): no side photo; Why We Ring and What We Fund are centred like the opening paragraph (`.why__blocks`), and each fund card has under it the verse that speaks of it (`.fund__item`, `.verse`): Psalm 100:1, 150:4, 36:9, King James wording, italic in the motto's gold, the reference white. On desktop every side photo is as tall as the text beside it. No eyebrows, no italic words in headings, no cards around plain text, no hover lift on static content, no alternating backgrounds on inner pages. Cards: Home fund cards and the Questions answer panel only. The header spans the screen edge to edge. The last section of each page fades into the footer; there is no band on any page since the prayer moved to Inspirations (2026-09-29).
- Questions has eight questions and no ask-your-own form. The footer email is the way to write.
- Home hero is the bell photo full width with no words on it (client, relayed 2026-12-02: the text was covering the bell). Under it, on the page navy: "Jubilate Deo", the English motto one step smaller and 24px below it (Rogan, 2026-12-02), "Psalm 100:1", and the opening paragraph. Until then computers had the words over the photo on a 0.85 navy scrim. On computers the photo's height follows the screen (34vw to 55.86vw); phones and tablets use a 4:3 frame. The English motto also stands alone on the entrance overlay. The header wordmark is small capitals, as on her business card. The entrance overlay carries no name (client, 2026-09-29).
- Resources (Rogan, 2026-12-02): the title block and the Bell Foundries heading stand beside the organ photo on the split Give was built on (`grid--aside grid--aside-pair grid--aside-wide`: words in the first seven of twelve columns, the photo in the last five); the jump links are one to a line; the makers are a ledger of rows with three shared columns from 901px. The same split was tried on Home, Inspirations, and Guidelines that day and taken back; only Give and Resources use it.
- Guidelines (Rogan, 2026-12-02): no photo. One sheet of four rows (`outline`, `outline__row`): from 901px each section's heading on the left edge and its text on the fifth of twelve columns, a hairline above each row and under the last; below 901px the heading stands over its text. Her order and words are unchanged.
- No newsletter signup, events calendar, cookie bar or sticky donate ribbon. The header is the only sticky element.
- The bell intro waits for the visitor to press "Ring the bell" — that click is the browser's permission for sound, so `audio/bell.mp3` (second strike pitched down a minor third) and the two swings always play together, then the curtain lifts. Esc lifts it quietly. It shows at most once per 24h (`localStorage` key `ddf-intro-v1`) and never under reduced motion. Add `?intro` to the URL to force it for review.
- No "Ave Maria" dedication (client, 2026-09-29). "Jubilate Deo" appears once, as the Home heading, with the English motto and "Psalm 100:1" under it (client, 2026-10-16).
- The public name is The DingDong Foundation, one word; `Ding Dong` and `public charity` are banned strings.
- Times New Roman everywhere except the motto, set in Great Vibes through `--font-script`.
- The entrance overlay is the one light surface (ivory); every page behind it is navy.
- "Apply for a Grant" is a plain nav link, last of six, and appears nowhere else (client: top navigation only). No Apply button anywhere. Apply is never in a page body or the footer.
- Applications are online only: no paper form, no mailing option, email required. Funded projects are shared on the site and applicants do not opt out (client, 2026-09-17).
