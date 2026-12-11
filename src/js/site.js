// Apply and Give page behaviour. The Apply form is sent by server/apply.mjs (2026-12-09); online
// giving is stubbed until the Stripe Payment Link exists.
(function () {
  // --- Apply -------------------------------------------------------------
  // The first-inquiry form (client, 2026-09-29): her seventeen fields, the date filled in here,
  // every required field checked, then sent; the thank-you shows once it has gone.
  var applyForm = document.querySelector("[data-apply-form]");
  if (applyForm) {
    var applyCard = document.querySelector("[data-apply-card]");
    var applySuccess = document.querySelector("[data-apply-success]");
    var dateField = applyForm.querySelector("[data-apply-date]");
    if (dateField) dateField.value = new Date().toISOString().slice(0, 10);
    var status = applyForm.querySelector("[data-apply-status]");
    var sendButton = applyForm.querySelector("[data-apply-send]");
    var sendLabel = sendButton.textContent;
    var sending = false;
    var emailOk = function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); };
    // The script checks the fields itself, so the browser's own bubbles stay off; without
    // script the browser checks the required fields before posting.
    applyForm.noValidate = true;
    // Documents (2026-12-09): the files travel in the email, so all together stay under
    // data-max-mb, as the sender requires.
    // Documents (Rogan, 2026-12-11): a browser forgets the files of an earlier choice when the
    // picker is opened again, so the script keeps every file chosen here, lists them with a
    // Remove button each, and sends them all. The picker is given the whole list back where the
    // browser allows it, so it shows the right count.
    var fileInput = applyForm.querySelector('input[type="file"][name="files"]');
    var chosen = [];
    var filesOf = function (control) { return control === fileInput ? chosen : Array.prototype.slice.call(control.files); };
    var tooLarge = function (field) {
      var control = field.querySelector('input[type="file"]');
      var mb = parseFloat(field.getAttribute("data-max-mb") || "0");
      if (!control || !mb) return false;
      var bytes = filesOf(control).reduce(function (n, f) { return n + f.size; }, 0);
      return bytes > mb * 1024 * 1024;
    };
    var errorFor = function (field) {
      return (tooLarge(field) && field.getAttribute("data-error-size")) || field.getAttribute("data-error") || "This is needed.";
    };

    // A field is complete when its text control has a value (and, for email, a plausible
    // one), or when at least one of its radios or checkboxes is ticked.
    var fieldOk = function (field) {
      var boxes = field.querySelectorAll('input[type="radio"], input[type="checkbox"]');
      if (boxes.length) return Array.prototype.some.call(boxes, function (b) { return b.checked; });
      var control = field.querySelector("input, textarea");
      if (!control) return true;
      // Documents (Rogan, 2026-10-12): optional, at most data-max-files of them.
      if (control.type === "file") {
        var max = parseInt(field.getAttribute("data-max-files") || "0", 10);
        var count = filesOf(control).length;
        return !(max > 0 && count > max) && !tooLarge(field) && (!field.hasAttribute("data-required") || count > 0);
      }
      var v = control.value.trim();
      if (control.type === "email") return emailOk(v);
      return v.length > 0;
    };
    var showError = function (field, msg) {
      var err = field.querySelector(".field__error");
      field.classList.add("field--error");
      if (err) { err.textContent = msg; err.hidden = false; }
    };
    var clearError = function (field) {
      var err = field.querySelector(".field__error");
      field.classList.remove("field--error");
      if (err) err.hidden = true;
    };

    applyForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var fields = applyForm.querySelectorAll("[data-required], [data-max-files]");
      var first = null;
      Array.prototype.forEach.call(fields, function (field) {
        if (fieldOk(field)) { clearError(field); return; }
        showError(field, errorFor(field));
        if (!first) first = field;
      });
      if (first) {
        var control = first.querySelector("input, textarea");
        if (control) control.focus();
        return;
      }
      // Send it (2026-12-09). The thank-you shows only once the sender says the email went.
      if (sending) return;
      sending = true;
      status.hidden = true;
      sendButton.disabled = true;
      sendButton.textContent = "Sending…";
      var data = new FormData(applyForm);
      if (fileInput) {
        data.delete("files");
        chosen.forEach(function (f) { data.append("files", f, f.name); });
      }
      fetch(applyForm.action, { method: "POST", body: data, headers: { Accept: "application/json" } })
        .then(function (r) { return r.json().catch(function () { return { ok: false }; }); })
        .then(function (result) {
          if (!result.ok) throw new Error(result.message || "");
          applyCard.hidden = true;
          applySuccess.hidden = false;
          applySuccess.scrollIntoView({ block: "start" });
        })
        .catch(function (err) {
          status.textContent = (err && err.message) || "Your inquiry could not be sent. Please try again in a few minutes.";
          status.hidden = false;
          sending = false;
          sendButton.disabled = false;
          sendButton.textContent = sendLabel;
        });
    });

    // Clear a field's error as soon as it is completed.
    applyForm.addEventListener("input", function (e) {
      var field = e.target.closest && e.target.closest("[data-required]");
      if (field && fieldOk(field)) clearError(field);
    });
    var fileField = fileInput && fileInput.closest("[data-max-files]");
    var fileList = fileField && fileField.querySelector("[data-file-list]");
    var syncFiles = function () {
      // Give the picker the whole list (not every older browser allows it; the list is sent anyway).
      try {
        var dt = new DataTransfer();
        chosen.forEach(function (f) { dt.items.add(f); });
        fileInput.files = dt.files;
      } catch (err) { /* the list below and the send still carry every file */ }
      fileList.textContent = "";
      chosen.forEach(function (f, i) {
        var li = document.createElement("li");
        var name = document.createElement("span");
        name.className = "file-list__name";
        name.textContent = f.name;
        var remove = document.createElement("button");
        remove.type = "button";
        remove.className = "file-list__remove";
        remove.textContent = "Remove";
        remove.setAttribute("aria-label", "Remove " + f.name);
        remove.addEventListener("click", function () {
          chosen.splice(i, 1);
          syncFiles();
          if (fieldOk(fileField)) clearError(fileField); else showError(fileField, errorFor(fileField));
          fileInput.focus();
        });
        li.appendChild(name);
        li.appendChild(remove);
        fileList.appendChild(li);
      });
    };
    applyForm.addEventListener("change", function (e) {
      var field = e.target.closest && e.target.closest("[data-required], [data-max-files]");
      if (!field) return;
      if (e.target === fileInput && fileList) {
        // Add the new choice to the earlier ones; the same file chosen twice is kept once.
        Array.prototype.forEach.call(fileInput.files, function (f) {
          var dup = chosen.some(function (c) { return c.name === f.name && c.size === f.size && c.lastModified === f.lastModified; });
          if (!dup) chosen.push(f);
        });
        syncFiles();
      }
      if (fieldOk(field)) clearError(field); else showError(field, errorFor(field));
    });
  }

  // --- Give ---------------------------------------------------------------
  // Online giving is a Stripe Payment Link set in src/_data/site.json. While the link is
  // empty the page renders a stub button; a click shows the note under it (client, 2026-09-29).
  var giveStub = document.querySelector("[data-give-stub]");
  var giveNote = document.querySelector("[data-give-note]");
  if (giveStub && giveNote) {
    giveStub.addEventListener("click", function () {
      giveNote.hidden = false;
      giveStub.setAttribute("aria-expanded", "true");
    });
  }

  // --- Scripture (Inspirations: the Lord's Prayer, Psalm 23, Psalm 91; client, 2026-11-22) ---
  // Each text drifts upward through a short window, slowly, in a seamless loop: the lines are
  // followed by a second copy (hidden from screen readers) and the track moves by exactly one
  // copy plus the gap. One speed for all three, about ten pixels a second, so the time is set
  // from each text's own length. A text waits at its first line until it first comes into
  // view, then never pauses (no button, no hover pause). Never under reduced motion; then the
  // page keeps the plain full text.
  var scriptureCalm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var scriptures = document.querySelectorAll("[data-scripture]");
  if (scriptures.length && !scriptureCalm) {
    // The time is measured when a text starts, not when the page is still loading: measured
    // early, Safari reported a fraction of the text's height and it ran several times too fast.
    var startScripture = function (block) {
      var scriptureTrack = block.querySelector(".scripture__track");
      var scriptureLines = scriptureTrack.querySelector(".scripture__lines");
      var scriptureGap = parseFloat(window.getComputedStyle(scriptureTrack).rowGap) || 0;
      scriptureTrack.style.setProperty("--scripture-seconds", Math.max(20, Math.round((scriptureLines.offsetHeight + scriptureGap) / 10)) + "s");
      block.setAttribute("data-scripture-drift", "running");
    };
    Array.prototype.forEach.call(scriptures, function (block) {
      var scriptureWindow = block.querySelector("[data-scripture-window]");
      var scriptureLines = scriptureWindow.querySelector(".scripture__lines");
      var scriptureTrack = document.createElement("div");
      scriptureTrack.className = "scripture__track";
      var scriptureCopy = scriptureLines.cloneNode(true);
      scriptureCopy.setAttribute("aria-hidden", "true");
      scriptureWindow.appendChild(scriptureTrack);
      scriptureTrack.appendChild(scriptureLines);
      scriptureTrack.appendChild(scriptureCopy);
      block.setAttribute("data-scripture-drift", "waiting");
    });
    var watchScriptures = function () {
      var scriptureWatch = "IntersectionObserver" in window ? new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) { startScripture(entry.target); scriptureWatch.unobserve(entry.target); }
        });
      }, { threshold: 0.35 }) : null;
      Array.prototype.forEach.call(scriptures, function (block) {
        if (scriptureWatch) scriptureWatch.observe(block); else startScripture(block);
      });
    };
    if (document.readyState === "complete") watchScriptures(); else window.addEventListener("load", watchScriptures);
  }

  // --- Questions (hover to preview, click to pin) ------------------------------
  // Without this script every answer is visible beneath its question. With it, the answers
  // move into the panel on the right. Hovering a question previews its answer; clicking one
  // pins it, and from then on hovering changes nothing until another question is clicked
  // (client, 2026-09-07). Clicking the pinned question again unpins it. Keyboard focus and
  // taps behave like clicks.
  // Under 900px the panel is hidden and the open answer shows beneath its question instead.
  var faq = document.querySelector("[data-faq]");
  if (faq) {
    var faqItems = [].slice.call(faq.querySelectorAll("[data-faq-item]"));
    var faqPanel = faq.querySelector("[data-faq-panel]");
    var faqActive = -1;
    var faqPinned = -1;
    var canHover = window.matchMedia && window.matchMedia("(hover: hover)").matches;

    function faqOpen(i, soft) {
      if (i === faqActive) return;
      if (soft && faqPinned !== -1) return;
      faqActive = i;
      faqItems.forEach(function (item, j) {
        item.querySelector("[data-faq-bar]").setAttribute("aria-expanded", String(j === i));
      });
      var item = faqItems[i];
      var q = item.querySelector("[data-faq-bar] span").textContent;
      var body = item.querySelector("[data-faq-body]");
      var article = document.createElement("article");
      article.className = "card card--lg card--accent card--interactive faq__answer";
      var h = document.createElement("h3");
      h.textContent = q;
      article.appendChild(h);
      [].slice.call(body.children).forEach(function (el) { article.appendChild(el.cloneNode(true)); });
      faqPanel.innerHTML = "";
      faqPanel.appendChild(article);
    }

    faqItems.forEach(function (item, i) {
      var bar = item.querySelector("[data-faq-bar]");
      bar.addEventListener("click", function () {
        // on touch screens a second tap on the open question closes it
        if (!canHover && faqActive === i) {
          faqActive = -1;
          faqPinned = -1;
          bar.setAttribute("aria-expanded", "false");
          return;
        }
        // a second click on the pinned question lets hover take over again
        faqPinned = faqPinned === i ? -1 : i;
        faqOpen(i);
      });
      bar.addEventListener("focus", function () { faqOpen(i); });
      if (canHover) bar.addEventListener("mouseenter", function () { faqOpen(i, true); });
    });

    faq.setAttribute("data-faq", "enhanced");
    faqOpen(0);
  }

  // --- Fund cards (homepage photo reveal) ------------------------------------
  // After Opal's showcase: one data-focus on the grid, set from JS rather than :hover so
  // it cannot flicker while the siblings move, held until the pointer leaves the grid.
  var fund = document.querySelector("[data-fund]");
  if (fund) {
    var fundCards = [].slice.call(fund.querySelectorAll("[data-fund-card]"));
    var fundEngage = function (i) {
      if (fund.getAttribute("data-focus") === String(i)) return;
      fund.setAttribute("data-focus", String(i));
      fundCards.forEach(function (c, j) { if (j === i) c.setAttribute("data-engaged", ""); else c.removeAttribute("data-engaged"); });
    };
    var fundClear = function () {
      fund.removeAttribute("data-focus");
      fundCards.forEach(function (c) { c.removeAttribute("data-engaged"); });
    };
    var fundHoverable = window.matchMedia && window.matchMedia("(hover: hover)").matches;

    if (fundHoverable) {
      fundCards.forEach(function (c, i) {
        c.addEventListener("mousemove", function () { fundEngage(i); });
        c.addEventListener("focusin", function () { fundEngage(i); });
      });
      fund.addEventListener("mouseleave", fundClear);
      // The verse under each card is inside the grid since 2026-12-07; a pointer that moves
      // down onto a verse has left the cards, so the reveal lets go there too.
      [].slice.call(fund.querySelectorAll(".verse")).forEach(function (v) { v.addEventListener("mouseenter", fundClear); });
      fund.addEventListener("focusout", function (e) { if (!fund.contains(e.relatedTarget)) fundClear(); });
    } else {
      // Touch: there is no hover to reveal the photo, so a tap does it (client, 2026-08-31).
      // Tapping the open card closes it; tapping another switches; tapping off the cards clears.
      // The cards hold no links, so a tap can't collide with navigation, and the browser only
      // fires click on a real tap — never while the finger is scrolling the page.
      fundCards.forEach(function (c, i) {
        c.setAttribute("role", "button");
        c.setAttribute("tabindex", "0");
        c.setAttribute("aria-expanded", "false");
        var toggle = function () {
          if (c.hasAttribute("data-engaged")) fundClear();
          else fundEngage(i);
          fundCards.forEach(function (o) { o.setAttribute("aria-expanded", o.hasAttribute("data-engaged") ? "true" : "false"); });
        };
        c.addEventListener("click", toggle);
        c.addEventListener("keydown", function (e) {
          if (e.key === "Enter" || e.key === " " || e.key === "Spacebar") { e.preventDefault(); toggle(); }
        });
      });
      // Off the cards includes the verse under each one (inside the grid since 2026-12-07).
      document.addEventListener("click", function (e) {
        if (!e.target.closest || !e.target.closest("[data-fund-card]")) {
          fundClear();
          fundCards.forEach(function (o) { o.setAttribute("aria-expanded", "false"); });
        }
      });
    }
  }

  // --- Home: widths taken from the text (Rogan, 2026-12-08) -------------------
  // Two things on Home are as wide as a piece of text. CSS cannot say that: a wrapped
  // paragraph is as wide as its column, not as its longest line. So the text is measured.
  // 1. Why We Ring and What We Fund are as wide as the opening paragraph above them ("make
  //    sure these sections sit aligned with the text above them"): its longest line is
  //    measured and handed down as --lede-width.
  // 2. Each verse under a card is as wide as its own longest line, so it stands centred
  //    under its card ("the scriptures seem to not be centered under the cards") with its
  //    reference at the right end of it ("aligned to the right of the scripture"), as
  //    "Psalm 100:1" stands at the right end of the motto.
  // Both are measured again when the window changes size. Without this script the two
  // sections keep the prose measure and each reference is centred under its verse.
  var homeLede = document.querySelector(".hero-bleed__lede");
  var homeBlocks = document.querySelector(".why__blocks");
  var homeParas = homeBlocks ? [].slice.call(homeBlocks.querySelectorAll(".section-p")) : [];
  var verses = [].slice.call(document.querySelectorAll(".verse"));
  if ((verses.length || (homeLede && homeBlocks)) && document.createRange) {
    // The width of the longest line of an element's text.
    var lineWidth = function (el) {
      var range = document.createRange();
      range.selectNodeContents(el);
      var rects = range.getClientRects();
      var left = Infinity;
      var right = -Infinity;
      for (var i = 0; i < rects.length; i++) {
        if (!rects[i].width) continue;
        left = Math.min(left, rects[i].left);
        right = Math.max(right, rects[i].right);
      }
      return right > left ? right - left : 0;
    };
    var fitHome = function () {
      if (homeLede && homeBlocks) {
        var ledeWidth = lineWidth(homeLede);
        if (ledeWidth) {
          homeBlocks.style.setProperty("--lede-width", Math.ceil(ledeWidth) + "px");
          // Centred lines seldom fill their box to the last pixel (Safari's engine left up to
          // 36px a side), so each paragraph's box is let out a little, up to 48px, to wherever
          // its longest line comes nearest the opening paragraph's width without passing it.
          homeParas.forEach(function (p) {
            var best = 0;
            var bestGap = Infinity;
            for (var extra = 0; extra <= 48; extra += 2) {
              p.style.maxWidth = Math.ceil(ledeWidth) + extra + "px";
              var gap = ledeWidth - lineWidth(p);
              if (gap < -1) continue;
              if (gap < bestGap) { bestGap = gap; best = extra; }
              if (bestGap < 1.5) break;
            }
            p.style.maxWidth = Math.ceil(ledeWidth) + best + "px";
          });
        }
      }
      verses.forEach(function (v) {
        var verseLine = v.querySelector(".verse__line");
        var verseRef = v.querySelector(".verse__ref");
        if (!verseLine || !verseRef) return;
        v.style.width = "";
        var verseWidth = Math.max(lineWidth(verseLine), verseRef.getBoundingClientRect().width);
        if (verseWidth) {
          v.style.width = Math.ceil(verseWidth) + "px";
          v.setAttribute("data-fitted", "");
        }
      });
    };
    var homeFrame = 0;
    fitHome();
    window.addEventListener("load", fitHome);
    window.addEventListener("resize", function () {
      window.cancelAnimationFrame(homeFrame);
      homeFrame = window.requestAnimationFrame(fitHome);
    });
  }

  // --- Intro (bell) --------------------------------------------------------
  // The inline script in base.njk decides visibility before first paint (data-intro="active").
  // The overlay then waits for the visitor to press "Ring the bell": that click is the
  // browser's permission to play sound, so the ding dong and the two swings always run
  // together (data-intro="ringing"), then the curtain lifts (data-intro="leaving").
  // Esc lifts it quietly without ringing. A second click during the ring lifts it early.
  var html = document.documentElement;
  var overlay = document.querySelector("[data-intro-overlay]");
  if (overlay && html.getAttribute("data-intro") === "active") {
    var RING_MS = 2600;                 // swings + hold before the curtain lifts
    var EXIT_MS = 750;                  // curtain lift (keep in sync with site.css)
    // [ms after the click, playback rate]. The visual strikes land at 300ms and 900ms; the
    // recording swells for ~0.2s before it peaks, so each play starts a little ahead.
    var STRIKES = [[100, 1], [700, 0.84]];
    var button = overlay.querySelector("[data-intro-ring]");
    var src = overlay.getAttribute("data-intro-audio");
    var timers = [];
    var bytes = null;   // the mp3, fetched ahead of the click (preloaded in <head>)
    var ctx = null;

    if (src && window.fetch) {
      fetch(src).then(function (r) { return r.arrayBuffer(); }).then(function (b) { bytes = b; }).catch(function () {});
    }

    function playStrikes(t0) {
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC || !bytes) return;
        ctx = ctx || new AC();
        if (ctx.state !== "running") ctx.resume();
        ctx.decodeAudioData(bytes.slice(0)).then(function (buf) {
          var elapsed = performance.now() - t0;
          STRIKES.forEach(function (st) {
            var s = ctx.createBufferSource();
            var g = ctx.createGain();
            s.buffer = buf;
            s.playbackRate.value = st[1];
            g.gain.value = 0.8;
            s.connect(g);
            g.connect(ctx.destination);
            s.start(ctx.currentTime + Math.max(0, st[0] - elapsed) / 1000);
          });
        }).catch(function () {});
      } catch (e) {}
    }

    function finish() {
      var state = html.getAttribute("data-intro");
      if (state === "leaving" || !state) return;
      timers.forEach(clearTimeout);
      window.removeEventListener("pointerdown", finish);
      window.removeEventListener("wheel", finish);
      window.removeEventListener("touchstart", finish);
      html.setAttribute("data-intro", "leaving");
      setTimeout(function () {
        html.removeAttribute("data-intro");
        overlay.remove();
      }, EXIT_MS);
    }

    function ring() {
      if (html.getAttribute("data-intro") !== "active") return;
      html.setAttribute("data-intro", "ringing");
      button.disabled = true;
      playStrikes(performance.now());
      timers.push(setTimeout(finish, RING_MS));
      // Any further interaction lifts the curtain early (the sound keeps ringing).
      setTimeout(function () {
        window.addEventListener("pointerdown", finish);
        window.addEventListener("wheel", finish, { passive: true });
        window.addEventListener("touchstart", finish, { passive: true });
      }, 0);
    }

    button.addEventListener("click", ring);
    window.addEventListener("keydown", function (e) {
      if (e.key === "Escape") finish();
    });
    // No programmatic focus: it would draw a focus ring on load. The button is the first
    // thing in the document, so one Tab reaches it.
  }

  // --- Collapsing header --------------------------------------------------
  // Scrolling down condenses the header; scrolling up restores it. The styling that
  // responds to data-condensed is inside a max-width:900px query, so on desktop this
  // attribute is set but has no visual effect.
  var header = document.querySelector(".site-header");
  var navToggle = header && header.querySelector("[data-nav-toggle]");
  if (header) {
    var TOP_ZONE = 120; // above this the bar is always shown
    var DEADBAND = 6;   // ignore jitter and rubber-banding
    var lastY = window.pageYOffset || 0;
    var queued = false;

    var closeNav = function () {
      if (!navToggle) return;
      header.removeAttribute("data-nav-open");
      navToggle.setAttribute("aria-expanded", "false");
    };
    var navOpen = function () { return header.hasAttribute("data-nav-open"); };

    // Only ever transform the bar — never its height. Changing the header's height would
    // change the document height mid-scroll, which is what left dead space below the footer
    // on iOS. A transform is purely visual, so the page keeps exactly one length.
    var apply = function () {
      queued = false;
      var y = window.pageYOffset || 0;
      // While the menu is open the bar must stay put; it holds the links being read.
      if (navOpen()) { lastY = y; return; }
      if (y <= TOP_ZONE) header.removeAttribute("data-hidden");
      else if (y > lastY + DEADBAND) header.setAttribute("data-hidden", "");
      else if (y < lastY - DEADBAND) header.removeAttribute("data-hidden");
      if (Math.abs(y - lastY) > DEADBAND || y <= TOP_ZONE) lastY = y;
    };

    window.addEventListener("scroll", function () {
      if (queued) return;
      queued = true;
      window.requestAnimationFrame(apply);
    }, { passive: true });

    if (navToggle) {
      navToggle.addEventListener("click", function () {
        var open = !navOpen();
        if (open) {
          header.setAttribute("data-nav-open", "");
          header.removeAttribute("data-hidden"); // never open a panel on a hidden bar
        } else {
          header.removeAttribute("data-nav-open");
        }
        navToggle.setAttribute("aria-expanded", String(open));
      });
      // Following a link ends the panel's job; so does Escape, or a tap outside it.
      header.querySelectorAll(".site-nav a").forEach(function (a) {
        a.addEventListener("click", closeNav);
      });
      document.addEventListener("keydown", function (e) {
        if (e.key === "Escape" && navOpen()) { closeNav(); navToggle.focus(); }
      });
      document.addEventListener("click", function (e) {
        if (navOpen() && !header.contains(e.target)) closeNav();
      });
    }
  }
})();
