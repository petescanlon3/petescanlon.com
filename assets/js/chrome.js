/* Shared page chrome: small-screen menu sheet and the persistent logo bar. */
(function () {
  var html = document.documentElement;
  var SITE = window.SITE || {};
  var M = window.MANIFEST || {};
  var reduced = matchMedia("(prefers-reduced-motion: reduce)").matches || /[?&]motion=reduce\b/.test(location.search);

  /* ---------- Menu sheet ---------- */
  var btn = document.querySelector(".menu-toggle");
  var menu = document.getElementById("menu");
  if (btn && menu) {
    var set = function (open) {
      btn.setAttribute("aria-expanded", String(open));
      btn.textContent = open ? "Close" : "Menu";
      menu.classList.toggle("is-open", open);
      html.classList.toggle("menu-open", open);
    };
    btn.addEventListener("click", function () { set(btn.getAttribute("aria-expanded") !== "true"); });
    menu.addEventListener("click", function (e) { if (e.target.closest("a")) set(false); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && btn.getAttribute("aria-expanded") === "true") { set(false); btn.focus(); }
    });
    matchMedia("(max-width: 860px)").addEventListener("change", function () { set(false); });
  }

  /* ---------- Cursor: a small dot trailed by a fine blue line ---------- */
  // Mouse and trackpad only; touch devices keep their own behaviour.
  if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
    var NS = "http://www.w3.org/2000/svg";
    var cur = document.createElementNS(NS, "svg");
    cur.setAttribute("class", "cursor");
    cur.setAttribute("aria-hidden", "true");
    var trail = document.createElementNS(NS, "polyline");
    var dot = document.createElementNS(NS, "circle");
    dot.setAttribute("r", "3.5");
    cur.appendChild(trail);
    cur.appendChild(dot);
    document.body.appendChild(cur);
    html.classList.add("has-cursor");
    var pts = [], mx = 0, my = 0, live = false, craf = 0;
    for (var i = 0; i < (reduced ? 1 : 14); i++) pts.push({ x: 0, y: 0 });
    var follow = function () {
      craf = 0;
      pts[0].x = mx; pts[0].y = my;
      var moving = false;
      // Each point eases toward the one ahead of it, so the line drags behind the dot.
      for (var k = 1; k < pts.length; k++) {
        var p = pts[k], q = pts[k - 1];
        p.x += (q.x - p.x) * 0.42; p.y += (q.y - p.y) * 0.42;
        if (Math.abs(q.x - p.x) + Math.abs(q.y - p.y) > 0.2) moving = true;
      }
      dot.setAttribute("cx", mx); dot.setAttribute("cy", my);
      trail.setAttribute("points", pts.map(function (p) { return p.x.toFixed(1) + " " + p.y.toFixed(1); }).join(","));
      if (moving) craf = requestAnimationFrame(follow);
    };
    window.addEventListener("pointermove", function (e) {
      if (e.pointerType && e.pointerType !== "mouse") return;
      mx = e.clientX; my = e.clientY;
      if (!live) { pts.forEach(function (p) { p.x = mx; p.y = my; }); live = true; cur.classList.add("is-on"); }
      cur.classList.toggle("is-link", !!(e.target.closest && e.target.closest("a, button, [role=tab], label, summary")));
      if (!craf) craf = requestAnimationFrame(follow);
    }, { passive: true });
    html.addEventListener("mouseleave", function () { live = false; cur.classList.remove("is-on"); });
  }

  /* ---------- Logo bar: alphabetical, seamless loop, pausable ---------- */
  if (!SITE.logos) return;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  var logos = SITE.logos.slice().sort(function (a, b) {
    return (a[2] || a[1]).localeCompare(b[2] || b[1], "en", { sensitivity: "base" });
  });
  function items(hidden) {
    return logos.map(function (l) {
      var d = M["logos/" + l[0] + ".webp"] || [600, 200];
      // Optical balance: roughly equal visual area, clamped for extremes.
      var h = Math.max(0.42, Math.min(1, 0.62 * Math.sqrt(3.2 / (d[0] / d[1])))).toFixed(2);
      return "<li" + (hidden ? ' aria-hidden="true"' : "") + '><img src="/assets/img/logos/' + l[0] + '.webp" width="' + d[0] +
        '" height="' + d[1] + '" alt="' + (hidden ? "" : esc(l[1])) + '" style="--h:' + h + '" decoding="async"></li>';
    }).join("");
  }
  var bar = document.createElement("aside");
  bar.className = "logobar";
  bar.setAttribute("aria-label", "Brands from Pete’s experience");
  bar.innerHTML = '<div class="logobar-window"><ul class="logobar-track" role="list">' + items(false) + items(true) + "</ul></div>" +
    '<button class="logobar-pause" type="button" aria-pressed="false" aria-label="Pause logos"></button>';
  document.body.appendChild(bar);
  html.classList.add("has-logobar");

  var track = bar.querySelector(".logobar-track");
  var pause = bar.querySelector(".logobar-pause");
  function speed() { bar.style.setProperty("--logobar-dur", Math.round(track.scrollWidth / 2 / 38) + "s"); }
  window.addEventListener("load", speed);
  window.addEventListener("resize", speed);
  speed();
  pause.addEventListener("click", function () {
    var paused = bar.classList.toggle("is-paused");
    pause.setAttribute("aria-pressed", String(paused));
    pause.setAttribute("aria-label", paused ? "Play logos" : "Pause logos");
  });
  if (reduced) bar.classList.add("is-static");
  document.addEventListener("visibilitychange", function () { bar.classList.toggle("is-hidden-tab", document.hidden); });

  /* ==========================================================================
     Sound: quiet clicks, on by default, on every device.
     Every browser holds a page's audio until the visitor's first click, tap or
     key press anywhere on it (scrolling does not count), so the clicks begin
     from then. Until that happens the control reads "Unmute", and one click
     on it starts the sound; it only ever reads Mute or Unmute. It appears
     only in the scenes that make sound: Collective Memory and Kind Words.
     Shared by every page (case studies click too), so it lives in chrome.js.
     Muting lasts for the visit.
     ========================================================================== */
  var Feedback = window.Feedback = (function () {
    var KEY = "sound-muted";
    var btn = document.querySelector(".feedback-toggle");
    // Phones used to get a short vibration instead of sound; they now get the clicks too,
    // a little louder, since phone speakers are small.
    var haptic = false;
    var phone = matchMedia("(pointer: coarse)").matches;
    // iPhones silence web audio when the ring/silent switch is on silent unless the page
    // declares its sound as media playback (as video sites do). Safari 17+ supports this.
    try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) {}
    var muted = false;
    try { muted = sessionStorage.getItem(KEY) === "1"; } catch (e) {}
    var ctx = null, buf = null;
    var lastT = 0, lastN = -1, prevN = -1;

    function ensure() {
      if (ctx || haptic) return;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      ctx.onstatechange = render;
      // 20 ms of filtered noise with a fast decay: a dry, tactile tick.
      var len = Math.round(ctx.sampleRate * 0.02);
      buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.0022));
    }

    // Called from genuine user gestures (pointer, key, touch), which is what
    // browsers require before audio may start.
    function unlock() {
      if (muted || haptic || document.hidden) return;
      ensure();
      if (!ctx || ctx.state === "running") return;
      ctx.resume();
      // Some mobile browsers also need a sound started inside the gesture: a silent one.
      var s = ctx.createBufferSource();
      s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      s.connect(ctx.destination);
      s.start();
    }

    // True until the browser lets the page make sound.
    function blocked() {
      if (haptic) return !!navigator.userActivation && !navigator.userActivation.hasBeenActive;
      return !ctx || ctx.state !== "running";
    }

    function render() {
      if (!btn) return;
      var waiting = !muted && blocked();
      btn.textContent = muted || waiting ? "Unmute" : "Mute"; // one click on Unmute also starts the sound
      btn.setAttribute("aria-pressed", String(muted || waiting));
      btn.setAttribute("aria-label", muted ? "Unmute sound" : waiting ? "Turn sound on" : "Mute sound");
    }

    function play() {
      if (muted || document.hidden) return;
      if (haptic) { try { navigator.vibrate(7); } catch (e) {} return; }
      if (ctx && ctx.state === "running") sound();
    }

    // A click on a control is itself permission to start audio, so wait for it to start.
    function click() {
      if (muted || document.hidden) return;
      if (haptic) { try { navigator.vibrate(7); } catch (e) {} return; }
      unlock();
      if (ctx) ctx.state === "running" ? sound() : ctx.resume().then(sound, function () {});
    }

    function sound() {
      var src = ctx.createBufferSource();
      src.buffer = buf;
      var f = ctx.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.value = 2300 + Math.random() * 600;
      f.Q.value = 1.1;
      var g = ctx.createGain();
      g.gain.value = phone ? 0.35 : 0.16;
      src.connect(f); f.connect(g); g.connect(ctx.destination);
      src.start();
    }

    // One tick per assembly step, rate-limited so fast scrolling never builds a backlog.
    function tick(n) {
      var now = performance.now();
      var oscillating = n === prevN && now - lastT < 280; // hovering on a threshold
      var tooSoon = now - lastT < 55;
      prevN = lastN; lastN = n;
      if (oscillating || tooSoon) return;
      lastT = now;
      play();
    }

    // The control shows while any sound-making scene is on screen.
    var scenes = {}, shown = false;
    function show(scene, v) {
      scenes[scene] = v;
      var any = Object.keys(scenes).some(function (k) { return scenes[k]; });
      if (!btn || any === shown) return;
      shown = any;
      btn.classList.toggle("is-shown", any);
      btn.tabIndex = any ? 0 : -1;
    }

    if (btn) {
      btn.hidden = false;
      btn.tabIndex = -1;
      btn.addEventListener("click", function () {
        // If the browser was still holding audio when this press began, the press
        // is what releases it: play a click rather than muting.
        if (releasing) { releasing = false; click(); render(); return; }
        muted = !muted;
        try { sessionStorage.setItem(KEY, muted ? "1" : "0"); } catch (e) {}
        if (muted) { if (ctx) ctx.suspend(); } else unlock();
        render();
      });
    }
    // Each browser recognises a slightly different set of events as permission.
    var releasing = false;
    ["pointerdown", "mousedown", "mouseup", "click", "keydown", "touchend"].forEach(function (ev) {
      window.addEventListener(ev, function () {
        if (ev === "pointerdown" || ev === "keydown") releasing = !muted && blocked();
        unlock();
        render();
      }, { passive: true, capture: true });
    });
    document.addEventListener("visibilitychange", function () {
      if (!ctx) return;
      if (document.hidden) ctx.suspend();
      else if (!muted) ctx.resume();
    });
    render();
    return { tick: tick, click: click, show: show };
  })();

  /* ---------- Case study images click like the recommendations ---------- */
  // Plain clicks on a tile that leaves the page wait a beat so the click is heard.
  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("#work-grid a[data-slug], #work-grid button[data-locked], a.case-next");
    if (!t || e.defaultPrevented) return;
    Feedback.click();
    if (t.tagName !== "A" || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
    e.preventDefault();
    var href = t.href;
    setTimeout(function () { location.href = href; }, 140);
  });
})();
