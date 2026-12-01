(() => {
  "use strict";

  /* Fixed-date holiday: United States Independence Day — July 4 */
  const HOLIDAY_MONTH = 6; // July (0-based)
  const HOLIDAY_DAY = 4;

  const FUN_FACTS = [
    "The Second Continental Congress adopted the Declaration of Independence in Philadelphia on July 4, 1776.",
    "The very first Fourth of July fireworks illuminated the sky over Philadelphia in 1777.",
    "Every July 4, the Liberty Bell in Philadelphia is ceremonially tapped 13 times for the original 13 states.",
    "Over 16,000 professional fireworks displays light up American towns, harbors, and parks each Fourth of July.",
    "The 50 stars on the American flag represent the 50 states, while the 13 stripes honor the original 13 colonies.",
    "John Adams wrote in 1776 that Independence Day would be celebrated with 'Pomp and Parade, Bonfires and Illuminations.'",
    "Tap anywhere across the star-spangled night sky to launch booming red, white, and blue fireworks!"
  ];

  const canvas = document.getElementById("bg-canvas");
  const ctx = canvas.getContext("2d");
  const flagCanvas = document.getElementById("flag-canvas");
  const fctx = flagCanvas.getContext("2d");

  const targetDateLabel = document.getElementById("target-date-label");
  const milestoneBadge = document.getElementById("milestone-badge");
  const finalPulseEl = document.getElementById("final-pulse");
  const progressFill = document.getElementById("progress-fill");
  const progressPercent = document.getElementById("progress-percent");
  const progressLabel = document.getElementById("progress-label");
  const factEl = document.getElementById("fact-text");
  const celebrationEl = document.getElementById("celebration");
  const stageEl = document.getElementById("stage");
  const soundBtn = document.getElementById("sound-btn");
  const shareBtn = document.getElementById("share-btn");
  const fullscreenBtn = document.getElementById("fullscreen-btn");
  const toastEl = document.getElementById("toast");

  const digitContainers = {
    days: document.getElementById("days-digits"),
    hours: document.getElementById("hours-digits"),
    minutes: document.getElementById("minutes-digits"),
    seconds: document.getElementById("seconds-digits")
  };

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const params = new URLSearchParams(window.location.search);
  const testSeconds = parseInt(params.get("test"), 10);
  const isTestMode = Number.isFinite(testSeconds) && testSeconds > 0;
  const testTargetMs = isTestMode ? Date.now() + testSeconds * 1000 : null;
  const testStartMs = isTestMode ? Date.now() : null;
  let celebrationTriggered = false;

  /* =========================================================
     ANIMATED WAVING US FLAG CANVAS (OFFSCREEN + SINE WAVE)
     ========================================================= */
  const flagSrc = document.createElement("canvas");
  flagSrc.width = 190;
  flagSrc.height = 100;
  const sctx = flagSrc.getContext("2d");

  // Draw crisp 13 stripes + blue star canton once onto offscreen canvas
  const stripeH = flagSrc.height / 13;
  for (let i = 0; i < 13; i++) {
    sctx.fillStyle = i % 2 === 0 ? "#c81d34" : "#ffffff";
    sctx.fillRect(0, i * stripeH, flagSrc.width, Math.ceil(stripeH));
  }
  const cantonW = flagSrc.width * 0.42;
  const cantonH = stripeH * 7;
  sctx.fillStyle = "#10285e";
  sctx.fillRect(0, 0, cantonW, cantonH);
  sctx.fillStyle = "#ffffff";
  for (let row = 0; row < 5; row++) {
    const cols = row % 2 === 0 ? 6 : 5;
    for (let col = 0; col < cols; col++) {
      const sx = (cantonW / 7) * (col + (row % 2 === 0 ? 0.9 : 1.4));
      const sy = (cantonH / 6) * (row + 0.95);
      sctx.beginPath();
      sctx.arc(sx, sy, 1.85, 0, Math.PI * 2);
      sctx.fill();
    }
  }

  function renderWavingFlag(time) {
    fctx.clearRect(0, 0, flagCanvas.width, flagCanvas.height);
    const ox = 15;
    const oy = 13;
    const fw = flagSrc.width;
    const fh = flagSrc.height;

    for (let x = 0; x < fw; x++) {
      const progress = x / fw;
      const amp = prefersReducedMotion ? 0 : 6.5 * progress;
      const wave = Math.sin(progress * 5.2 - time * 0.055) * amp;
      const shade = prefersReducedMotion ? 0 : Math.cos(progress * 5.2 - time * 0.055) * 0.16 * progress;

      fctx.drawImage(flagSrc, x, 0, 1, fh, ox + x, oy + wave, 1, fh);
      if (shade > 0) {
        fctx.fillStyle = `rgba(255,255,255,${shade.toFixed(3)})`;
        fctx.fillRect(ox + x, oy + wave, 1, fh);
      } else if (shade < 0) {
        fctx.fillStyle = `rgba(0,0,0,${(-shade).toFixed(3)})`;
        fctx.fillRect(ox + x, oy + wave, 1, fh);
      }
    }
  }

  function getTargetInfo(now) {
    if (isTestMode) {
      return {
        isCelebration: testTargetMs - now.getTime() <= 0,
        target: new Date(testTargetMs),
        prev: new Date(testStartMs),
        year: now.getFullYear()
      };
    }
    const year = now.getFullYear();
    const start = new Date(year, HOLIDAY_MONTH, HOLIDAY_DAY, 0, 0, 0, 0);
    const end = new Date(year, HOLIDAY_MONTH, HOLIDAY_DAY + 1, 0, 0, 0, 0);
    if (now >= start && now < end) {
      return { isCelebration: true, target: start, prev: new Date(year - 1, HOLIDAY_MONTH, HOLIDAY_DAY), year };
    }
    const targetYear = now >= end ? year + 1 : year;
    return {
      isCelebration: false,
      target: new Date(targetYear, HOLIDAY_MONTH, HOLIDAY_DAY, 0, 0, 0, 0),
      prev: new Date(targetYear - 1, HOLIDAY_MONTH, HOLIDAY_DAY, 0, 0, 0, 0),
      year: targetYear
    };
  }

  const prevStrings = { days: "", hours: "", minutes: "", seconds: "" };
  function renderDigits(unit, valueStr) {
    const container = digitContainers[unit];
    const prev = prevStrings[unit];
    if (prev === valueStr) return;

    if (container.children.length !== valueStr.length) {
      container.innerHTML = "";
      for (let i = 0; i < valueStr.length; i++) {
        const slot = document.createElement("span");
        slot.className = "digit-slot";
        const ch = document.createElement("span");
        ch.className = "digit-char active";
        ch.textContent = valueStr[i];
        slot.appendChild(ch);
        container.appendChild(slot);
      }
      prevStrings[unit] = valueStr;
      return;
    }

    for (let i = 0; i < valueStr.length; i++) {
      if (prev[i] === valueStr[i]) continue;
      const slot = container.children[i];
      if (prefersReducedMotion) { slot.firstChild.textContent = valueStr[i]; continue; }
      slot.querySelectorAll(".digit-char").forEach((el) => {
        el.classList.remove("active", "enter");
        el.classList.add("exit");
        setTimeout(() => el.remove(), 340);
      });
      const nextEl = document.createElement("span");
      nextEl.className = "digit-char enter";
      nextEl.textContent = valueStr[i];
      slot.appendChild(nextEl);
      void nextEl.offsetHeight;
      nextEl.classList.remove("enter");
      nextEl.classList.add("active");
    }
    prevStrings[unit] = valueStr;
  }

  /* Web Audio: Patriotic Brass Fanfare */
  let audioCtx = null;
  let soundEnabled = false;
  function ensureAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
  }

  function playBrass(freq, delay = 0, vol = 0.06, dur = 0.5) {
    if (!soundEnabled || !audioCtx) return;
    const t = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.04);
  }

  function playFanfarePop() {
    playBrass(523.25, 0, 0.055, 0.35);
    playBrass(659.25, 0.07, 0.05, 0.45);
  }

  /* Red, White & Blue Fireworks + Starry Sky Canvas */
  let w = 0, h = 0, dpr = 1;
  const mouse = { x: -9999, y: -9999, active: false };
  const stars = [];
  const sparks = [];

  function resize() {
    w = window.innerWidth;
    h = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function initStars() {
    stars.length = 0;
    const count = prefersReducedMotion ? 24 : 80;
    for (let i = 0; i < count; i++) {
      stars.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 0.9 + Math.random() * 2,
        phase: Math.random() * Math.PI * 2
      });
    }
  }

  function launchUSFirework(x, y, count = 48) {
    const sets = [
      ["#ff3852", "#ffffff", "#ff9eab"],
      ["#3b82f6", "#ffffff", "#93c5fd"],
      ["#ff3852", "#ffffff", "#3b82f6"]
    ];
    const colors = sets[Math.floor(Math.random() * sets.length)];
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.22;
      const spd = 2 + Math.random() * 5.8;
      sparks.push({
        x, y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 1,
        decay: 0.014 + Math.random() * 0.014,
        size: 1.8 + Math.random() * 2.6,
        color: colors[i % colors.length]
      });
    }
  }

  let frame = 0;
  function animate() {
    frame++;
    renderWavingFlag(frame);

    ctx.fillStyle = "rgba(6, 16, 38, 0.24)";
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      if (!prefersReducedMotion && mouse.active) {
        const dx = s.x - mouse.x;
        const dy = s.y - mouse.y;
        const d = Math.hypot(dx, dy);
        if (d < 120 && d > 1) {
          s.x += (dx / d) * 0.8;
          s.y += (dy / d) * 0.8;
        }
      }
      ctx.globalAlpha = 0.35 + 0.45 * Math.sin(frame * 0.03 + s.phase);
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx;
      s.y += s.vy;
      s.vy += 0.06;
      s.vx *= 0.975;
      s.life -= s.decay;
      if (s.life <= 0) { sparks.splice(i, 1); continue; }
      ctx.globalAlpha = s.life;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.size;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x - s.vx * 1.9, s.y - s.vy * 1.9);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    if (!prefersReducedMotion) {
      const interval = celebrationTriggered ? 26 : 110;
      if (frame % interval === 0) {
        launchUSFirework(w * (0.14 + Math.random() * 0.72), h * (0.12 + Math.random() * 0.42), celebrationTriggered ? 56 : 36);
      }
    }
    requestAnimationFrame(animate);
  }

  let factIdx = 0;
  factEl.textContent = FUN_FACTS[0];
  setInterval(() => {
    factIdx = (factIdx + 1) % FUN_FACTS.length;
    factEl.classList.add("fading");
    setTimeout(() => {
      factEl.textContent = FUN_FACTS[factIdx];
      factEl.classList.remove("fading");
    }, prefersReducedMotion ? 0 : 300);
  }, 6000);

  let lastFinalSec = null;
  function tick() {
    const now = new Date();
    const info = getTargetInfo(now);

    if (info.isCelebration) {
      if (!celebrationTriggered) {
        celebrationTriggered = true;
        document.body.classList.remove("final-ten");
        celebrationEl.hidden = false;
        stageEl.style.opacity = "0.14";
        progressFill.style.width = "100%";
        progressPercent.textContent = "100%";
        [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => playBrass(f, i * 0.11, 0.075, 0.7));
        if (!prefersReducedMotion) {
          launchUSFirework(w * 0.28, h * 0.3, 60);
          launchUSFirework(w * 0.72, h * 0.3, 60);
        }
      }
      return;
    }

    if (celebrationTriggered) {
      celebrationTriggered = false;
      celebrationEl.hidden = true;
      stageEl.style.opacity = "1";
    }

    targetDateLabel.textContent = isTestMode
      ? `★ Test Mode (${testSeconds}s Preview) ★`
      : `★ July 4, ${info.year} · United States ★`;

    const diffMs = Math.max(0, info.target.getTime() - now.getTime());
    const totalSec = Math.ceil(diffMs / 1000);
    const days = Math.floor(diffMs / 86400000);
    const hours = Math.floor((diffMs / 3600000) % 24);
    const minutes = Math.floor((diffMs / 60000) % 60);
    const seconds = Math.floor((diffMs / 1000) % 60);

    const p2 = (n) => String(n).padStart(2, "0");
    renderDigits("days", days >= 100 ? String(days) : p2(days));
    renderDigits("hours", p2(hours));
    renderDigits("minutes", p2(minutes));
    renderDigits("seconds", p2(seconds));

    const span = Math.max(1, info.target.getTime() - info.prev.getTime());
    const pct = Math.min(100, Math.max(0, ((now.getTime() - info.prev.getTime()) / span) * 100));
    progressFill.style.width = `${pct.toFixed(2)}%`;
    progressPercent.textContent = `${pct.toFixed(1)}%`;
    progressLabel.textContent = isTestMode ? "Fireworks preview" : `Countdown to July 4, ${info.year}`;

    if (totalSec <= 10 && totalSec > 0) {
      milestoneBadge.textContent = "FINAL 10 SECONDS — IGNITE THE FIREWORKS!";
      milestoneBadge.hidden = false;
      document.body.classList.add("final-ten");
      if (lastFinalSec !== totalSec) {
        lastFinalSec = totalSec;
        finalPulseEl.textContent = String(totalSec);
        finalPulseEl.classList.remove("pop");
        void finalPulseEl.offsetWidth;
        finalPulseEl.classList.add("pop");
        playBrass(440 + (10 - totalSec) * 38, 0, 0.06, 0.3);
        if (!prefersReducedMotion) launchUSFirework(w * (0.2 + Math.random() * 0.6), h * 0.25, 34);
      }
    } else {
      document.body.classList.remove("final-ten");
      lastFinalSec = null;
      if ([100, 50, 10, 1].includes(days)) {
        milestoneBadge.textContent = days === 1 ? "INDEPENDENCE DAY IS TOMORROW!" : `${days} DAYS UNTIL JULY 4!`;
        milestoneBadge.hidden = false;
      } else {
        milestoneBadge.hidden = true;
      }
    }
  }

  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2200);
  }

  soundBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    soundEnabled = !soundEnabled;
    soundBtn.setAttribute("aria-pressed", String(soundEnabled));
    soundBtn.title = soundEnabled ? "Sound: On" : "Sound: Off";
    if (soundEnabled) { ensureAudio(); playFanfarePop(); showToast("Fanfare chimes enabled"); }
    else showToast("Sound muted");
  });

  shareBtn.addEventListener("click", async (e) => {
    e.stopPropagation();
    try { await navigator.clipboard.writeText(window.location.href); showToast("July 4 link copied!"); }
    catch { showToast("Copy URL from address bar"); }
  });

  fullscreenBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.().catch(() => {});
  });
  document.addEventListener("fullscreenchange", () => document.body.classList.toggle("is-fullscreen", Boolean(document.fullscreenElement)));

  window.addEventListener("pointermove", (e) => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.active = true; });
  window.addEventListener("pointerleave", () => { mouse.active = false; });
  window.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".controls")) return;
    launchUSFirework(e.clientX, e.clientY, 48);
    if (soundEnabled) { ensureAudio(); playFanfarePop(); }
  });
  window.addEventListener("resize", () => { resize(); initStars(); });

  resize();
  initStars();
  animate();
  tick();
  setInterval(tick, 200);
})();
