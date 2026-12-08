// A fresh id per build, appended to the stylesheet and script URLs as ?v=<id>. Caddy sends
// no Cache-Control, so browsers kept the old site.css across deploys and drew new pages with
// old styles (seen live on 2026-09-23 after v4 and v5 shipped together). A new query string
// per build forces a fresh download without any server configuration.
// notesLab: review tool only (Rogan, 2026-11-13 and 2026-11-16). Building with NOTES_LAB=1
// includes the music-notes switcher (_includes/home-notes-lab.njk) so it can go on a temporary
// link for the client. Never set on the live site; remove with the lab file.
module.exports = function () {
  return { id: Date.now().toString(36), notesLab: process.env.NOTES_LAB === "1" };
};
