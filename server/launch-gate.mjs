// Launch at midnight (Judy, relayed by Rogan 2026-12-11: the site goes live on
// thedingdongfoundation.org "at exactly midnight tonight", the night of 11 to 12 December, Sarasota
// time). The domain points at the site some hours early, so its certificate is ready, and Caddy
// asks this gate before every request for the domain (forward_auth, see Caddyfile). Until the
// launch time the gate answers with a short holding page; from the launch time it lets every
// request through, so the site opens on the second with nothing to change at midnight. The
// Railway address is never gated. Remove the gate and its Caddyfile lines after the launch.
//
// Setting (environment): LAUNCH_AT, an ISO time; default midnight Eastern on 12 December 2026.

export const LAUNCH_AT = Date.parse(process.env.LAUNCH_AT || "2026-12-12T05:00:00Z");

const page = (msLeft) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>The DingDong Foundation</title>
<style>
  html, body { height: 100%; margin: 0; }
  body { display: grid; place-items: center; background: #101c34; color: #ffffff;
    font-family: "Times New Roman", Times, serif; text-align: center; padding: 24px; box-sizing: border-box; }
  .name { font-variant: small-caps; font-weight: 700; font-size: clamp(32px, 6vw, 56px); letter-spacing: 0.02em; margin: 0; }
  .line { width: 64px; height: 1px; background: #e6d094; margin: 28px auto; border: 0; }
  .when { font-size: 22px; margin: 0; }
</style>
</head>
<body>
<main>
  <h1 class="name">The DingDong Foundation</h1>
  <hr class="line">
  <p class="when">Opening at midnight on Saturday, December 12.</p>
</main>
<script>setTimeout(function () { location.reload(); }, ${Math.max(1000, msLeft + 1500)});</script>
</body>
</html>
`;

// Answers Caddy's question for one request. Returns true if it handled the request.
export const launchGate = (req, res, now = Date.now(), launchAt = LAUNCH_AT) => {
  if (req.url.split("?")[0] !== "/launch-gate") return false;
  if (!(now < launchAt)) { res.writeHead(204).end(); return true; }
  const msLeft = launchAt - now;
  res.writeHead(503, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "Retry-After": String(Math.ceil(msLeft / 1000)),
  }).end(page(msLeft));
  return true;
};
