/* ==========================================================================
   PokerKTrainer UX Controller
   - Sliding Apple segmented pill on topbar navigation
   - Spotlight-style Command Palette (⌘K / Ctrl+K)
   - Non-blocking translucent Rust Equity Lab slide-over sheet (⌘E)
   - Anchored Rust Hardening & Telemetry popover
   - 1-Click Quick-Start NLHE Spot Presets
   - Pro keyboard shortcuts (1/2/3 Strategy/Range/EV, O/I OOP/IP, ?)
   ========================================================================== */

const QUICK_SPOTS = [
  {
    id: "btn-bb-srp",
    title: "Betting After the Flop (Button vs Big Blind)",
    meta: "Board K♠ 9♦ 4♣ · Pot $55 · Stack $975",
    pot: 55,
    stack: 975,
    board: ["Ks", "9d", "4c"],
    oop: "22+,A2s+,K2s+,Q2s+,J5s+,T6s+,96s+,85s+,75s+,64s+,54s,A2o+,K8o+,Q9o+,J9o+,T9o",
    ip: "22+,A2s+,K2s+,Q4s+,J6s+,T6s+,96s+,86s+,75s+,65s,54s,A2o+,K7o+,Q9o+,J9o+,T9o",
  },
  {
    id: "co-bb-3bp",
    title: "Big Pot on an Ace Flop (3-Bet Pot)",
    meta: "Board A♥ Q♠ 7♥ · Pot $200 · Stack $900",
    pot: 200,
    stack: 900,
    board: ["Ah", "Qs", "7h"],
    oop: "QQ+,AKs,AQs,AJs,ATs,A5s,A4s,KQs,KJs,QJs,JTs,T9s,AKo,AQo",
    ip: "JJ-66,AQs,AJs,ATs,KQs,KJs,KTs,QJs,QTs,JTs,T9s,98s,87s,AQo,KQo",
  },
  {
    id: "sb-bb-river",
    title: "Call or Fold on the River?",
    meta: "Board J♦ 8♦ 4♠ 2♣ 9♥ · Pot $140 · Stack $260",
    pot: 140,
    stack: 260,
    board: ["Jd", "8d", "4s", "2c", "9h"],
    oop: "AA-99,AJs,KJs,QJs,JTs,T9s,98s,AdQd,AdTd,KdQd,KdTd,QdTd,76s,65s",
    ip: "QQ-88,AJs,KJs,QJs,JTs,J9s,T9s,98s,87s,AdTd,KdTd,QdTd,AJo,KJo",
  },
  {
    id: "btn-bb-paired",
    title: "Paired Board Continuation (Two Tens)",
    meta: "Board T♣ T♦ 6♠ · Pot $55 · Stack $975",
    pot: 55,
    stack: 975,
    board: ["Tc", "Td", "6s"],
    oop: "22+,A2s+,K4s+,Q6s+,J7s+,T7s+,97s+,86s+,76s,65s,A7o+,K9o+,QTo+,JTo",
    ip: "22+,A2s+,K2s+,Q5s+,J7s+,T7s+,97s+,86s+,75s+,65s,54s,A4o+,K8o+,Q9o+,J9o+,T9o",
  },
];

const EQUITY_PRESETS = [
  { label: "Aces vs Kings", hero: "AA", villain: "KK", board: "" },
  { label: "Ace-King vs Queens", hero: "AKs", villain: "QQ", board: "" },
  { label: "Flush Draw vs Set", hero: "AsKs", villain: "QhQd", board: "Qs 7s 2d" },
  { label: "Strong vs Wide Range", hero: "22+,ATs+,KTs+,QTs+,JTs,AJo+,KQo", villain: "66-22,A9s-A2s,K9s-K5s,Q9s-Q7s,J8s+,T8s+,97s+,87s,76s", board: "Ks 9d 4c" },
];

function isTypingTarget(el) {
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
}

/* ---------- 1. Sliding Segmented Navigation Pill ---------- */
function initNavPill() {
  const nav = document.querySelector(".topbar .views");
  if (!nav) return;
  let pill = nav.querySelector(".pk-nav-pill");
  if (!pill) {
    pill = document.createElement("span");
    pill.className = "pk-nav-pill";
    pill.setAttribute("aria-hidden", "true");
    nav.prepend(pill);
  }

  const sync = () => {
    const active = nav.querySelector(".view-tab.active");
    if (!active) {
      pill.style.opacity = "0";
      return;
    }
    pill.style.opacity = "1";
    pill.style.width = `${active.offsetWidth}px`;
    pill.style.transform = `translateX(${active.offsetLeft - 3}px)`;
  };

  const obs = new MutationObserver(sync);
  obs.observe(nav, { attributes: true, subtree: true, attributeFilter: ["class"] });
  window.addEventListener("resize", sync);
  requestAnimationFrame(sync);
  setTimeout(sync, 120);
}

/* ---------- 2. Quick-Start Spot Loader ---------- */
function applyQuickSpot(spot) {
  const buildTab = document.querySelector('.view-tab[data-view="build"]');
  if (buildTab) buildTab.click();

  setTimeout(() => {
    const potEl = document.getElementById("f-pot");
    const stackEl = document.getElementById("f-stack");
    if (potEl) {
      potEl.value = String(spot.pot);
      potEl.dispatchEvent(new Event("input", { bubbles: true }));
      potEl.dispatchEvent(new Event("change", { bubbles: true }));
    }
    if (stackEl) {
      stackEl.value = String(spot.stack);
      stackEl.dispatchEvent(new Event("input", { bubbles: true }));
      stackEl.dispatchEvent(new Event("change", { bubbles: true }));
    }

    // Populate OOP / IP range textareas if mounted
    for (const [player, rangeStr] of [["OOP", spot.oop], ["IP", spot.ip]]) {
      const ta = document.querySelector(`.editor[data-player="${player}"] textarea`);
      if (ta) {
        ta.value = rangeStr;
        ta.dispatchEvent(new Event("input", { bubbles: true }));
        ta.dispatchEvent(new Event("change", { bubbles: true }));
      }
    }

    // Clear and click board cards via the built-in deck picker buttons
    const clearBtn = document.getElementById("board-clear");
    if (clearBtn) clearBtn.click();
    for (const card of spot.board) {
      const btn = document.querySelector(`#deck [data-card="${card}"]`);
      if (btn) btn.click();
    }

    const nameEl = document.getElementById("spot-name");
    if (nameEl) nameEl.textContent = spot.title;
  }, 60);
}

function initEmptyPresets() {
  const container = document.getElementById("pk-empty-presets");
  if (!container) return;
  container.innerHTML = "";
  for (const spot of QUICK_SPOTS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "pk-preset";
    btn.innerHTML = `<span class="pk-preset-title">${spot.title}</span><span class="pk-preset-meta">${spot.meta}</span>`;
    btn.addEventListener("click", () => applyQuickSpot(spot));
    container.appendChild(btn);
  }
}

/* ---------- 3. Rust Equity Lab Slide-Over Sheet ---------- */
function initEquityLab() {
  const sheet = document.getElementById("pk-equity-sheet");
  const openBtn = document.getElementById("pk-btn-equity");
  const closeBtn = document.getElementById("pk-eq-close");
  const runBtn = document.getElementById("pk-eq-run");
  const heroEl = document.getElementById("pk-eq-hero");
  const vilEl = document.getElementById("pk-eq-villain");
  const boardEl = document.getElementById("pk-eq-board");
  const heroMeta = document.getElementById("pk-eq-hero-meta");
  const vilMeta = document.getElementById("pk-eq-vil-meta");
  const resBox = document.getElementById("pk-eq-result");
  const errBox = document.getElementById("pk-eq-err");
  const presetsRow = document.getElementById("pk-eq-presets");

  if (!sheet) return;

  const toggle = (force) => {
    const next = typeof force === "boolean" ? force : !sheet.classList.contains("open");
    sheet.classList.toggle("open", next);
    sheet.setAttribute("aria-hidden", String(!next));
    if (next) heroEl?.focus();
  };

  window.pkToggleEquityLab = toggle;
  openBtn?.addEventListener("click", () => toggle());
  closeBtn?.addEventListener("click", () => toggle(false));

  // Populate quick matchup chips
  if (presetsRow) {
    presetsRow.innerHTML = "";
    for (const p of EQUITY_PRESETS) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "pk-chip";
      chip.textContent = p.label;
      chip.addEventListener("click", () => {
        heroEl.value = p.hero;
        vilEl.value = p.villain;
        boardEl.value = p.board;
        validateRangeField(heroEl.value, heroMeta);
        validateRangeField(vilEl.value, vilMeta);
        runEquity();
      });
      presetsRow.appendChild(chip);
    }
  }

  async function validateRangeField(val, targetEl) {
    if (!targetEl) return;
    if (!val.trim()) {
      targetEl.textContent = "";
      return;
    }
    try {
      const r = await fetch("/api/rust/validate-range", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ range: val }),
      });
      const data = await r.json();
      if (data.valid) {
        targetEl.textContent = `${data.combos} combos (${data.pct_of_hands.toFixed(1)}%)`;
        targetEl.style.color = "";
      } else {
        targetEl.textContent = data.error || "Invalid range";
        targetEl.style.color = "var(--danger)";
      }
    } catch {
      targetEl.textContent = "";
    }
  }

  let heroTimer, vilTimer;
  heroEl?.addEventListener("input", () => {
    clearTimeout(heroTimer);
    heroTimer = setTimeout(() => validateRangeField(heroEl.value, heroMeta), 160);
  });
  vilEl?.addEventListener("input", () => {
    clearTimeout(vilTimer);
    vilTimer = setTimeout(() => validateRangeField(vilEl.value, vilMeta), 160);
  });

  async function runEquity() {
    errBox.classList.add("hidden");
    runBtn.disabled = true;
    runBtn.textContent = "Computing…";
    try {
      const resp = await fetch("/api/rust/equity", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hero: heroEl.value.trim(),
          villain: vilEl.value.trim(),
          board: boardEl.value.trim(),
          samples: 150000,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || data.error) {
        errBox.textContent = data.error || "Equity computation failed";
        errBox.classList.remove("hidden");
        return;
      }

      resBox.classList.remove("hidden");
      document.getElementById("pk-eq-hero-pct").textContent = `${data.hero_equity.toFixed(2)}%`;
      document.getElementById("pk-eq-vil-pct").textContent = `${data.villain_equity.toFixed(2)}%`;
      document.getElementById("pk-eq-hero-fill").style.width = `${data.hero_equity}%`;
      document.getElementById("pk-eq-vil-fill").style.width = `${data.villain_equity}%`;
      document.getElementById("pk-eq-mode").textContent = data.exact ? "Exact" : "Monte Carlo";
      document.getElementById("pk-eq-time").textContent = `${data.elapsed_ms.toFixed(1)} ms`;
      document.getElementById("pk-eq-threads").textContent = `${data.threads} threads`;
      document.getElementById("pk-eq-tie").textContent = `Tie ${data.tie_pct.toFixed(2)}%`;
      document.getElementById("pk-eq-iters").textContent = `${Number(data.iterations).toLocaleString()} evals`;
    } catch (e) {
      errBox.textContent = "Rust equity engine unavailable";
      errBox.classList.remove("hidden");
    } finally {
      runBtn.disabled = false;
      runBtn.textContent = "Compute Equity";
    }
  }

  runBtn?.addEventListener("click", runEquity);
  [heroEl, vilEl, boardEl].forEach((el) => {
    el?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        runEquity();
      }
    });
  });

  // Initial range count validation
  validateRangeField(heroEl.value, heroMeta);
  validateRangeField(vilEl.value, vilMeta);
}

/* ---------- 4. Rust Hardening & Telemetry Popover ---------- */
function initTelemetryPopover() {
  const pill = document.getElementById("pk-rust-pill");
  const pop = document.getElementById("pk-telemetry-pop");
  if (!pill || !pop) return;

  async function refresh() {
    try {
      const r = await fetch("/api/rust/health");
      const d = await r.json();
      document.getElementById("pk-tel-engine").textContent = d.engine || "PokerKTrainer-Rust";
      document.getElementById("pk-tel-safety").textContent = d.unsafe_code === "forbidden" ? "0 unsafe" : "checked";
      document.getElementById("pk-tel-cores").textContent = `${d.cpu_cores} cores`;
      document.getElementById("pk-tel-uptime").textContent = `${d.uptime_sec}s`;
      document.getElementById("pk-tel-reqs").textContent = `${d.requests_served}`;
      document.getElementById("pk-tel-backend").textContent = d.backend_healthy ? "Healthy" : "Recovering";
    } catch {
      document.getElementById("pk-tel-backend").textContent = "Offline";
    }
  }

  pill.addEventListener("click", (e) => {
    e.stopPropagation();
    const opening = !pop.classList.contains("open");
    pop.classList.toggle("open", opening);
    if (opening) refresh();
  });

  document.addEventListener("click", (e) => {
    if (!pop.contains(e.target) && e.target !== pill) {
      pop.classList.remove("open");
    }
  });
}

/* ---------- 5. Command Palette (⌘K / Ctrl+K) ---------- */
function initCommandPalette() {
  const backdrop = document.getElementById("pk-cmd-backdrop");
  const input = document.getElementById("pk-cmd-input");
  const list = document.getElementById("pk-cmd-list");
  const trigger = document.getElementById("pk-cmd-trigger");
  if (!backdrop || !input || !list) return;

  const actions = [
    { label: "Open Rust Equity Lab", sub: "Parallel exact & MC equity calculator", kbd: "⌘E", run: () => window.pkToggleEquityLab?.(true) },
    { label: "Go to Build", sub: "Configure ranges, board, and bet tree", kbd: "G B", run: () => document.querySelector('.view-tab[data-view="build"]')?.click() },
    { label: "Go to Analyze", sub: "Explore solved GTO strategies & EVs", kbd: "G A", run: () => document.querySelector('.view-tab[data-view="study"]')?.click() },
    { label: "Go to Train", sub: "Practice spots against the GTO solver", kbd: "G T", run: () => document.querySelector('.view-tab[data-view="drill"]')?.click() },
    { label: "Go to Queue", sub: "Batch solve flop subsets & aggregate reports", kbd: "G Q", run: () => document.querySelector('.view-tab[data-view="jobs"]')?.click() },
    { label: "Go to Settings", sub: "Solver hardware, threads, and preferences", kbd: "G S", run: () => document.querySelector('.view-tab[data-view="settings"]')?.click() },
    { label: "Toggle Light / Dark Theme", sub: "Switch between Obsidian Studio & Studio Paper", kbd: "T", run: () => document.getElementById("btn-theme")?.click() },
    ...QUICK_SPOTS.map((s) => ({
      label: `Load Spot: ${s.title}`,
      sub: s.meta,
      kbd: "Spot",
      run: () => applyQuickSpot(s),
    })),
  ];

  let filtered = actions;
  let sel = 0;

  function render() {
    const q = input.value.trim().toLowerCase();
    filtered = q
      ? actions.filter((a) => a.label.toLowerCase().includes(q) || a.sub.toLowerCase().includes(q))
      : actions;
    if (sel >= filtered.length) sel = 0;
    list.innerHTML = "";
    filtered.forEach((a, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "pk-cmd-item" + (idx === sel ? " selected" : "");
      btn.innerHTML = `<div><div>${a.label}</div><div class="pk-cmd-item-sub">${a.sub}</div></div><span class="pk-kbd">${a.kbd}</span>`;
      btn.addEventListener("click", () => {
        close();
        a.run();
      });
      list.appendChild(btn);
    });
  }

  function open() {
    backdrop.classList.add("open");
    backdrop.setAttribute("aria-hidden", "false");
    input.value = "";
    sel = 0;
    render();
    requestAnimationFrame(() => input.focus());
  }

  function close() {
    backdrop.classList.remove("open");
    backdrop.setAttribute("aria-hidden", "true");
  }

  trigger?.addEventListener("click", open);
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) close();
  });

  input.addEventListener("input", () => {
    sel = 0;
    render();
  });

  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      sel = (sel + 1) % Math.max(1, filtered.length);
      render();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      sel = (sel - 1 + Math.max(1, filtered.length)) % Math.max(1, filtered.length);
      render();
    } else if (e.key === "Enter" && filtered[sel]) {
      e.preventDefault();
      const item = filtered[sel];
      close();
      item.run();
    } else if (e.key === "Escape") {
      close();
    }
  });

  // Global keyboard shortcuts
  window.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      backdrop.classList.contains("open") ? close() : open();
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "e") {
      e.preventDefault();
      window.pkToggleEquityLab?.();
      return;
    }
    if (e.key === "Escape") {
      close();
      window.pkToggleEquityLab?.(false);
      document.getElementById("pk-telemetry-pop")?.classList.remove("open");
      return;
    }
    if (isTypingTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;

    if (e.key === "1") document.querySelector('#view-seg button[data-mode="strategy"]')?.click();
    else if (e.key === "2") document.querySelector('#view-seg button[data-mode="range"]')?.click();
    else if (e.key === "3") document.querySelector('#view-seg button[data-mode="ev"]')?.click();
    else if (e.key.toLowerCase() === "o") document.querySelector('#player-seg button[data-player="OOP"]')?.click();
    else if (e.key.toLowerCase() === "i") document.querySelector('#player-seg button[data-player="IP"]')?.click();
  });
}

/* ---------- Boot ---------- */
window.addEventListener("DOMContentLoaded", () => {
  initNavPill();
  initEmptyPresets();
  initEquityLab();
  initTelemetryPopover();
  initCommandPalette();
});
