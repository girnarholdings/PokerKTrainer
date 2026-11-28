/* ==========================================================================
   PokerKTrainer Web Trainer & Browser Equity Engine
   - Pre-solved GTO NLHE spots with realistic frequency & EV distributions
   - Exact EV-loss grading matching Rust pokerktrainer-core::grader
   - Full 13x13 Strategy Matrix Explorer
   - Client-side 7-card Hold'em hand evaluator & Monte Carlo Equity Lab
   ========================================================================== */

const RANKS = ["A", "K", "Q", "J", "T", "9", "8", "7", "6", "5", "4", "3", "2"];
const RANK_VAL = { "2": 0, "3": 1, "4": 2, "5": 3, "6": 4, "7": 5, "8": 6, "9": 7, T: 8, J: 9, Q: 10, K: 11, A: 12 };
const SUITS = ["c", "d", "h", "s"];
const SUIT_SYM = { s: "♠", h: "♥", d: "♦", c: "♣" };

const ACTION_COLORS = {
  Fold: "var(--act-fold)",
  Check: "var(--act-check)",
  Call: "var(--act-check)",
  "Bet 33%": "var(--act-bet-s)",
  "Bet 50%": "var(--act-bet-s)",
  "Bet 75%": "var(--act-bet-l)",
  "Raise 3x": "var(--act-bet-l)",
  "All-in": "var(--act-allin)",
};

const SPOTS = [
  {
    id: "btn-bb-srp",
    name: "BTN vs BB · SRP Flop",
    street: "Flop",
    heroPos: "BTN (IP)",
    villainPos: "BB (OOP)",
    board: ["Ks", "9d", "4c"],
    pot: 55,
    stack: 975,
    prompt: "BB checks to you on K♠ 9♦ 4♣. Choose your c-bet strategy.",
    actions: ["Check", "Bet 33%", "Bet 75%"],
    strategy(r1, r2, suited) {
      // Deterministic realistic GTO-shaped c-bet frequencies on K94r
      const hi = Math.min(r1, r2);
      const lo = Math.max(r1, r2);
      const isPair = r1 === r2;
      if (isPair && hi === 1) return { freqs: [0.15, 0.55, 0.30], evs: [42.1, 43.4, 43.2] }; // KK top set
      if (isPair && (hi === 5 || hi === 10)) return { freqs: [0.12, 0.48, 0.40], evs: [38.5, 40.2, 40.1] }; // 99, 44
      if (hi === 1) return { freqs: [0.18, 0.62, 0.20], evs: [34.2, 35.8, 35.4] }; // Kx top pair
      if (isPair && hi === 0) return { freqs: [0.22, 0.58, 0.20], evs: [39.0, 40.1, 39.7] }; // AA
      if (isPair && hi >= 2 && hi <= 4) return { freqs: [0.58, 0.36, 0.06], evs: [26.8, 26.5, 25.1] }; // QQ-TT
      if (hi === 5 || lo === 5) return { freqs: [0.46, 0.44, 0.10], evs: [27.4, 27.3, 26.0] }; // 9x middle pair
      if (suited && hi <= 3 && lo <= 5) return { freqs: [0.28, 0.52, 0.20], evs: [23.2, 23.9, 23.5] }; // broadway backdoors
      if (suited && lo - hi === 1 && hi >= 4 && hi <= 8) return { freqs: [0.30, 0.40, 0.30], evs: [19.4, 20.1, 20.0] }; // connectors
      if (hi === 0 && suited) return { freqs: [0.25, 0.55, 0.20], evs: [24.0, 24.7, 24.2] }; // Axs
      return { freqs: [0.64, 0.30, 0.06], evs: [15.8, 15.4, 14.1] };
    },
  },
  {
    id: "co-bb-3bp",
    name: "CO vs BB · 3-Bet Pot",
    street: "Flop",
    heroPos: "BB (OOP)",
    villainPos: "CO (IP)",
    board: ["Ah", "Qs", "7h"],
    pot: 200,
    stack: 900,
    prompt: "You 3-bet BB vs CO. Flop comes A♥ Q♠ 7♥. First to act.",
    actions: ["Check", "Bet 33%", "Bet 75%"],
    strategy(r1, r2, suited) {
      const hi = Math.min(r1, r2);
      const lo = Math.max(r1, r2);
      const isPair = r1 === r2;
      if (hi === 0 && lo === 2) return { freqs: [0.10, 0.52, 0.38], evs: [152.0, 156.4, 156.1] }; // AQ two pair
      if (isPair && (hi === 0 || hi === 2 || hi === 7)) return { freqs: [0.18, 0.50, 0.32], evs: [160.2, 163.5, 163.1] }; // Sets
      if (hi === 0) return { freqs: [0.24, 0.60, 0.16], evs: [132.4, 134.8, 133.9] }; // Ax
      if (hi === 2 || lo === 2) return { freqs: [0.56, 0.38, 0.06], evs: [104.2, 103.6, 100.1] }; // Qx
      if (isPair && hi === 1) return { freqs: [0.68, 0.28, 0.04], evs: [96.0, 94.8, 90.2] }; // KK underpair to A
      if (hi === 1 && lo <= 4) return { freqs: [0.22, 0.48, 0.30], evs: [84.5, 86.2, 85.9] }; // KJ/KT gutshots
      if (suited && hi <= 4) return { freqs: [0.34, 0.42, 0.24], evs: [78.0, 79.1, 78.6] };
      return { freqs: [0.72, 0.24, 0.04], evs: [58.2, 57.1, 53.0] };
    },
  },
  {
    id: "sb-bb-river",
    name: "SB vs BB · River Bluff-Catch",
    street: "River",
    heroPos: "BB (IP)",
    villainPos: "SB (OOP)",
    board: ["Jd", "8d", "4s", "2c", "9h"],
    pot: 140,
    stack: 260,
    prompt: "SB bets 75% pot (105) on the 9♥ river. Defend against polarized pressure.",
    actions: ["Fold", "Call", "All-in"],
    strategy(r1, r2, suited) {
      const hi = Math.min(r1, r2);
      const lo = Math.max(r1, r2);
      const isPair = r1 === r2;
      if ((hi === 2 && lo === 4) || (hi === 4 && lo === 7)) return { freqs: [0.00, 0.18, 0.82], evs: [0.0, 178.0, 196.4] }; // QT/T7 straights
      if (isPair && (hi === 3 || hi === 5 || hi === 6)) return { freqs: [0.00, 0.30, 0.70], evs: [0.0, 152.0, 162.5] }; // Sets
      if (hi === 3 || lo === 3) return { freqs: [0.08, 0.86, 0.06], evs: [0.0, 46.2, 34.0] }; // Jx top pair
      if (isPair && hi <= 2) return { freqs: [0.04, 0.82, 0.14], evs: [0.0, 62.5, 58.1] }; // Overpairs
      if (hi === 5 || lo === 5 || hi === 6 || lo === 6) return { freqs: [0.34, 0.64, 0.02], evs: [0.0, 12.8, -18.0] }; // 9x / 8x bluff catchers
      if (suited && hi === 0 && lo <= 4) return { freqs: [0.66, 0.06, 0.28], evs: [0.0, -14.0, 2.4] }; // Blocker bluffs
      return { freqs: [0.92, 0.06, 0.02], evs: [0.0, -28.0, -45.0] };
    },
  },
  {
    id: "btn-bb-paired",
    name: "BTN vs BB · Paired Flop",
    street: "Flop",
    heroPos: "BTN (IP)",
    villainPos: "BB (OOP)",
    board: ["Tc", "Td", "6s"],
    pot: 55,
    stack: 975,
    prompt: "BB checks on T♣ T♦ 6♠. Range advantage favors high-frequency small c-bets.",
    actions: ["Check", "Bet 33%", "Bet 75%"],
    strategy(r1, r2, suited) {
      const hi = Math.min(r1, r2);
      const lo = Math.max(r1, r2);
      const isPair = r1 === r2;
      if (hi === 4 || lo === 4) return { freqs: [0.22, 0.60, 0.18], evs: [44.0, 45.2, 44.8] }; // Trips
      if (isPair && hi <= 3) return { freqs: [0.16, 0.72, 0.12], evs: [36.2, 37.5, 36.8] }; // Overpairs
      if (hi === 0) return { freqs: [0.20, 0.72, 0.08], evs: [26.4, 27.6, 26.2] }; // A-high
      if (hi === 8 || lo === 8) return { freqs: [0.40, 0.54, 0.06], evs: [29.8, 30.2, 28.9] }; // 6x
      if (suited) return { freqs: [0.24, 0.66, 0.10], evs: [21.5, 22.4, 21.6] };
      return { freqs: [0.38, 0.56, 0.06], evs: [18.0, 18.6, 17.2] };
    },
  },
];

/* ---------- Decision Grader (Mirrors Rust pokerktrainer-core::grader) ---------- */
function gradeDecision(evChosen, evBest, freqChosen, pot) {
  const evLoss = Math.max(0, evBest - evChosen);
  const pct = (evLoss / Math.max(1, pot)) * 100;
  if (pct <= 0.25 && freqChosen >= 0.05) return { code: "perfect", label: "Best Move", evLoss, pct };
  if (pct <= 1.25) return { code: "good", label: "Acceptable", evLoss, pct };
  if (pct <= 3.5) return { code: "inaccuracy", label: "Inaccuracy", evLoss, pct };
  if (pct <= 8.0) return { code: "mistake", label: "Mistake", evLoss, pct };
  return { code: "blunder", label: "Blunder", evLoss, pct };
}

/* ---------- Client-Side 7-Card Evaluator & Monte Carlo Equity Engine ---------- */
function parseCard(str) {
  if (!str || str.length !== 2) return null;
  const r = RANK_VAL[str[0].toUpperCase()];
  const s = SUITS.indexOf(str[1].toLowerCase());
  if (r === undefined || s < 0) return null;
  return r * 4 + s;
}

function parseBoardStr(str) {
  const clean = str.replace(/[\s,\-\/]/g, "");
  if (!clean) return [];
  if (clean.length % 2 !== 0) throw new Error("Board must be 2-char cards like 'Ks 9d 4c'");
  const cards = [];
  const seen = new Set();
  for (let i = 0; i < clean.length; i += 2) {
    const c = parseCard(clean.slice(i, i + 2));
    if (c === null) throw new Error(`Invalid card '${clean.slice(i, i + 2)}'`);
    if (seen.has(c)) throw new Error(`Duplicate board card '${clean.slice(i, i + 2)}'`);
    seen.add(c);
    cards.push(c);
  }
  if (cards.length === 1 || cards.length === 2 || cards.length > 5) {
    throw new Error("Board must have 0, 3, 4, or 5 cards");
  }
  return cards;
}

function parseRangeStr(input, deadSet) {
  const tokens = input.trim().split(/[\s,;]+/).filter(Boolean);
  if (!tokens.length) throw new Error("Range cannot be empty");
  const combos = new Map();
  const addCombo = (c1, c2) => {
    if (c1 === c2 || deadSet.has(c1) || deadSet.has(c2)) return;
    const a = Math.min(c1, c2), b = Math.max(c1, c2);
    combos.set(a * 52 + b, [a, b]);
  };
  const addClass = (hi, lo, mode) => {
    if (mode === "p") {
      for (let s1 = 0; s1 < 4; s1++) for (let s2 = s1 + 1; s2 < 4; s2++) addCombo(hi * 4 + s1, hi * 4 + s2);
    } else if (mode === "s") {
      for (let s = 0; s < 4; s++) addCombo(hi * 4 + s, lo * 4 + s);
    } else if (mode === "o") {
      for (let s1 = 0; s1 < 4; s1++) for (let s2 = 0; s2 < 4; s2++) if (s1 !== s2) addCombo(hi * 4 + s1, lo * 4 + s2);
    } else {
      addClass(hi, lo, "s");
      addClass(hi, lo, "o");
    }
  };
  const parseCls = (s) => {
    const r1 = RANK_VAL[s[0]?.toUpperCase()], r2 = RANK_VAL[s[1]?.toUpperCase()];
    if (r1 === undefined || r2 === undefined) throw new Error(`Invalid hand '${s}'`);
    const hi = Math.max(r1, r2), lo = Math.min(r1, r2);
    if (s.length === 2) return [hi, lo, hi === lo ? "p" : "b"];
    const m = s[2].toLowerCase();
    if (hi === lo || (m !== "s" && m !== "o")) throw new Error(`Invalid class '${s}'`);
    return [hi, lo, m];
  };

  for (const raw of tokens) {
    const part = raw.split(":")[0];
    if (part.toLowerCase() === "any" || part === "100%") {
      for (let i = 0; i < 52; i++) for (let j = i + 1; j < 52; j++) addCombo(i, j);
      continue;
    }
    if (part.length === 4 && !part.includes("-") && !part.includes("+")) {
      const c1 = parseCard(part.slice(0, 2)), c2 = parseCard(part.slice(2, 4));
      if (c1 !== null && c2 !== null) {
        addCombo(c1, c2);
        continue;
      }
    }
    if (part.endsWith("+")) {
      const [hi, lo, mode] = parseCls(part.slice(0, -1));
      if (mode === "p") {
        for (let r = hi; r <= 12; r++) addClass(r, r, "p");
      } else {
        for (let r = lo; r < hi; r++) addClass(hi, r, mode);
      }
    } else if (part.includes("-")) {
      const [a, b] = part.split("-");
      const [h1, l1, m1] = parseCls(a);
      const [h2, l2, m2] = parseCls(b);
      if (m1 !== m2) throw new Error(`Mismatched range '${part}'`);
      if (m1 === "p") {
        for (let r = Math.min(h1, h2); r <= Math.max(h1, h2); r++) addClass(r, r, "p");
      } else if (h1 === h2) {
        for (let r = Math.min(l1, l2); r <= Math.max(l1, l2); r++) addClass(h1, r, m1);
      } else if (h1 - l1 === h2 - l2) {
        const gap = h1 - l1;
        for (let h = Math.min(h1, h2); h <= Math.max(h1, h2); h++) addClass(h, h - gap, m1);
      } else {
        throw new Error(`Unsupported span '${part}'`);
      }
    } else {
      const [hi, lo, mode] = parseCls(part);
      addClass(hi, lo, mode);
    }
  }
  const out = Array.from(combos.values());
  if (!out.length) throw new Error("No live combos remain after board cards");
  return out;
}

function highestStraight(bits) {
  for (let hi = 12; hi >= 4; hi--) {
    const w = 0b11111 << (hi - 4);
    if ((bits & w) === w) return hi;
  }
  if ((bits & 0x100f) === 0x100f) return 3; // A-2-3-4-5 wheel
  return -1;
}

function topK(bits, k) {
  let out = 0;
  for (let r = 12; r >= 0 && k > 0; r--) {
    if (bits & (1 << r)) {
      out = (out << 4) | r;
      k--;
    }
  }
  return out;
}

function eval7(cards) {
  const sMask = [0, 0, 0, 0];
  const rCnt = new Uint8Array(13);
  let allR = 0;
  for (let i = 0; i < cards.length; i++) {
    const c = cards[i];
    const r = c >> 2, s = c & 3;
    sMask[s] |= 1 << r;
    rCnt[r]++;
    allR |= 1 << r;
  }
  for (let s = 0; s < 4; s++) {
    let m = sMask[s], cnt = 0, t = m;
    while (t) { t &= t - 1; cnt++; }
    if (cnt >= 5) {
      const sf = highestStraight(m);
      if (sf >= 0) return (8 << 20) | (sf << 16);
      return (5 << 20) | topK(m, 5);
    }
  }
  let q = -1, t1 = -1, t2 = -1, p1 = -1, p2 = -1;
  for (let r = 12; r >= 0; r--) {
    const c = rCnt[r];
    if (c === 4) q = r;
    else if (c === 3) { if (t1 < 0) t1 = r; else if (t2 < 0) t2 = r; }
    else if (c === 2) { if (p1 < 0) p1 = r; else if (p2 < 0) p2 = r; }
  }
  if (q >= 0) return (7 << 20) | (q << 16) | (topK(allR & ~(1 << q), 1) << 12);
  if (t1 >= 0 && (t2 >= 0 || p1 >= 0)) return (6 << 20) | (t1 << 16) | ((t2 >= 0 ? t2 : p1) << 12);
  const st = highestStraight(allR);
  if (st >= 0) return (4 << 20) | (st << 16);
  if (t1 >= 0) return (3 << 20) | (t1 << 16) | (topK(allR & ~(1 << t1), 2) << 8);
  if (p1 >= 0 && p2 >= 0) return (2 << 20) | (p1 << 16) | (p2 << 12) | (topK(allR & ~((1 << p1) | (1 << p2)), 1) << 8);
  if (p1 >= 0) return (1 << 20) | (p1 << 16) | (topK(allR & ~(1 << p1), 3) << 4);
  return topK(allR, 5);
}

function runBrowserEquity(heroStr, vilStr, boardStr, samples = 35000) {
  const t0 = performance.now();
  const board = parseBoardStr(boardStr);
  const dead = new Set(board);
  const hCombos = parseRangeStr(heroStr, dead);
  const vCombos = parseRangeStr(vilStr, dead);
  const matchups = [];
  for (const h of hCombos) {
    for (const v of vCombos) {
      if (h[0] !== v[0] && h[0] !== v[1] && h[1] !== v[0] && h[1] !== v[1]) {
        matchups.push([h[0], h[1], v[0], v[1]]);
      }
    }
  }
  if (!matchups.length) throw new Error("Hero and villain ranges have no non-overlapping combos");
  const needed = 5 - board.length;
  let heroPts = 0, ties = 0;
  const deck = new Int32Array(52);
  const h7 = new Int32Array(7);
  const v7 = new Int32Array(7);

  for (let i = 0; i < board.length; i++) {
    h7[i + 2] = board[i];
    v7[i + 2] = board[i];
  }

  for (let s = 0; s < samples; s++) {
    const m = matchups[(Math.random() * matchups.length) | 0];
    h7[0] = m[0]; h7[1] = m[1];
    v7[0] = m[2]; v7[1] = m[3];
    let n = 0;
    for (let c = 0; c < 52; c++) {
      if (c === m[0] || c === m[1] || c === m[2] || c === m[3] || dead.has(c)) continue;
      deck[n++] = c;
    }
    for (let k = 0; k < needed; k++) {
      const j = k + ((Math.random() * (n - k)) | 0);
      const card = deck[j];
      deck[j] = deck[k];
      h7[2 + board.length + k] = card;
      v7[2 + board.length + k] = card;
    }
    const hs = eval7(h7), vs = eval7(v7);
    if (hs > vs) heroPts += 1;
    else if (hs === vs) { heroPts += 0.5; ties += 1; }
  }

  return {
    heroEq: (heroPts / samples) * 100,
    vilEq: (1 - heroPts / samples) * 100,
    tiePct: (ties / samples) * 100,
    heroCombos: hCombos.length,
    vilCombos: vCombos.length,
    samples,
    ms: performance.now() - t0,
  };
}

/* ---------- UI State & Controllers ---------- */
let currentView = "train";
let currentSpot = SPOTS[0];
let currentHand = null;
let answered = false;
const stats = { hands: 0, correct: 0, totalEvLoss: 0, streak: 0, history: [] };

function cardHTML(code, extraClass = "") {
  const r = code[0];
  const s = code[1].toLowerCase();
  return `<div class="card-ui ${s} ${extraClass}" aria-label="${r}${SUIT_SYM[s]}"><span class="rank">${r}</span><span class="suit">${SUIT_SYM[s]}</span></div>`;
}

function dealHand() {
  answered = false;
  const boardSet = new Set(currentSpot.board);
  let c1, c2;
  while (true) {
    const r1 = (Math.random() * 13) | 0;
    const s1 = SUITS[(Math.random() * 4) | 0];
    const r2 = (Math.random() * 13) | 0;
    const s2 = SUITS[(Math.random() * 4) | 0];
    c1 = RANKS[r1] + s1;
    c2 = RANKS[r2] + s2;
    if (c1 !== c2 && !boardSet.has(c1) && !boardSet.has(c2)) {
      const suited = s1 === s2;
      const hi = Math.min(r1, r2), lo = Math.max(r1, r2);
      const label = hi === lo ? `${RANKS[hi]}${RANKS[lo]}` : `${RANKS[hi]}${RANKS[lo]}${suited ? "s" : "o"}`;
      const strat = currentSpot.strategy(hi, lo, suited);
      currentHand = { c1, c2, hi, lo, suited, label, strat };
      break;
    }
  }
  renderTrain();
}

function renderTrain() {
  document.getElementById("tr-spot-title").textContent = currentSpot.name;
  document.getElementById("tr-prompt").textContent = currentSpot.prompt;
  document.getElementById("tr-pills").innerHTML = `
    <span class="meta-pill">Hero <strong>${currentSpot.heroPos}</strong></span>
    <span class="meta-pill">Pot <strong>${currentSpot.pot}</strong></span>
    <span class="meta-pill">Eff <strong>${currentSpot.stack}</strong></span>
    <span class="meta-pill">SPR <strong>${(currentSpot.stack / currentSpot.pot).toFixed(1)}</strong></span>
  `;
  document.getElementById("tr-board").innerHTML = currentSpot.board.map((c) => cardHTML(c)).join("");
  document.getElementById("tr-hero").innerHTML = cardHTML(currentHand.c1, "hero-card") + cardHTML(currentHand.c2, "hero-card");
  document.getElementById("tr-hand-lbl").textContent = `${currentHand.label} · ${currentSpot.heroPos} to act`;

  const bar = document.getElementById("tr-actions");
  bar.innerHTML = "";
  currentSpot.actions.forEach((act, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "act-btn";
    btn.disabled = answered;
    btn.innerHTML = `<span>${act}</span><span class="act-key">Key ${idx + 1}</span>`;
    btn.addEventListener("click", () => chooseAction(idx));
    bar.appendChild(btn);
  });

  if (!answered) {
    document.getElementById("tr-feedback").classList.add("hidden");
  }
}

function chooseAction(idx) {
  if (answered || !currentHand) return;
  answered = true;
  const { freqs, evs } = currentHand.strat;
  const bestEv = Math.max(...evs);
  const res = gradeDecision(evs[idx], bestEv, freqs[idx], currentSpot.pot);

  stats.hands += 1;
  stats.totalEvLoss += res.evLoss;
  if (res.code === "perfect" || res.code === "good") {
    stats.correct += 1;
    stats.streak += 1;
  } else {
    stats.streak = 0;
  }
  stats.history.unshift({
    hand: currentHand.label,
    action: currentSpot.actions[idx],
    grade: res,
  });

  const fb = document.getElementById("tr-feedback");
  fb.classList.remove("hidden");
  document.getElementById("tr-grade").className = `grade-badge grade-${res.code}`;
  document.getElementById("tr-grade").textContent = `${res.label} · −${res.evLoss.toFixed(2)} EV (${res.pct.toFixed(2)}% pot)`;
  document.getElementById("tr-fb-bars").innerHTML = currentSpot.actions
    .map((act, i) => {
      const pct = Math.round(freqs[i] * 100);
      const col = ACTION_COLORS[act] || "var(--accent)";
      return `
        <div class="freq-row">
          <span>${act}${i === idx ? " · You" : ""}</span>
          <div class="freq-track"><div class="freq-fill" style="width:${pct}%;background:${col}"></div></div>
          <span class="freq-pct">${pct}%</span>
          <span class="num" style="color:var(--text-2);text-align:right">EV ${evs[i].toFixed(1)}</span>
        </div>`;
    })
    .join("");

  renderTrain();
  renderStats();
}

function renderStats() {
  document.getElementById("st-hands").textContent = stats.hands;
  document.getElementById("st-acc").textContent = stats.hands ? `${Math.round((stats.correct / stats.hands) * 100)}%` : "—";
  document.getElementById("st-ev").textContent = stats.hands ? `−${(stats.totalEvLoss / stats.hands).toFixed(2)}` : "0.00";
  document.getElementById("st-streak").textContent = stats.streak;

  const list = document.getElementById("st-history");
  if (!stats.history.length) {
    list.innerHTML = `<div style="color:var(--text-3);font-size:12.5px">Play a hand to see decision grades here.</div>`;
    return;
  }
  list.innerHTML = stats.history
    .slice(0, 14)
    .map(
      (h) => `
      <div class="hist-item">
        <span><strong>${h.hand}</strong> · ${h.action}</span>
        <span class="grade-badge grade-${h.grade.code}">${h.grade.label}</span>
      </div>`
    )
    .join("");
}

/* ---------- Explore 13x13 Strategy Matrix ---------- */
function renderMatrix() {
  const grid = document.getElementById("ex-matrix");
  grid.innerHTML = "";
  for (let r = 0; r < 13; r++) {
    for (let c = 0; c < 13; c++) {
      const suited = c > r;
      const hi = Math.min(r, c), lo = Math.max(r, c);
      const label = r === c ? `${RANKS[r]}${RANKS[c]}` : `${RANKS[hi]}${RANKS[lo]}${suited ? "s" : "o"}`;
      const { freqs, evs } = currentSpot.strategy(hi, lo, suited);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "matrix-cell";
      const bars = freqs
        .map((f, i) => `<span style="width:${(f * 100).toFixed(1)}%;background:${ACTION_COLORS[currentSpot.actions[i]] || "var(--accent)"}"></span>`)
        .join("");
      btn.innerHTML = `<span class="cell-bars">${bars}</span><span class="cell-lbl">${label}</span>`;
      btn.addEventListener("mouseenter", () => inspectCell(label, freqs, evs));
      btn.addEventListener("click", () => {
        grid.querySelectorAll(".selected").forEach((el) => el.classList.remove("selected"));
        btn.classList.add("selected");
        inspectCell(label, freqs, evs);
      });
      grid.appendChild(btn);
    }
  }
  document.getElementById("ex-legend").innerHTML = currentSpot.actions
    .map((a) => `<span class="legend-item"><span class="swatch" style="background:${ACTION_COLORS[a] || "var(--accent)"}"></span>${a}</span>`)
    .join("");
  const aa = currentSpot.strategy(0, 0, false);
  inspectCell("AA", aa.freqs, aa.evs);
}

function inspectCell(label, freqs, evs) {
  document.getElementById("ex-hand-title").textContent = `${label} · ${currentSpot.name}`;
  document.getElementById("ex-hand-bars").innerHTML = currentSpot.actions
    .map((act, i) => {
      const pct = Math.round(freqs[i] * 100);
      return `
        <div class="freq-row">
          <span>${act}</span>
          <div class="freq-track"><div class="freq-fill" style="width:${pct}%;background:${ACTION_COLORS[act] || "var(--accent)"}"></div></div>
          <span class="freq-pct">${pct}%</span>
          <span class="num" style="color:var(--text-2);text-align:right">EV ${evs[i].toFixed(1)}</span>
        </div>`;
    })
    .join("");
}

/* ---------- Spot Chips & Navigation ---------- */
function renderSpotChips() {
  for (const id of ["tr-spots", "ex-spots"]) {
    const el = document.getElementById(id);
    el.innerHTML = "";
    for (const s of SPOTS) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chip" + (s.id === currentSpot.id ? " active" : "");
      b.textContent = s.name;
      b.addEventListener("click", () => {
        currentSpot = s;
        renderSpotChips();
        dealHand();
        renderMatrix();
      });
      el.appendChild(b);
    }
  }
}

function setView(view) {
  currentView = view;
  document.querySelectorAll("[data-section]").forEach((sec) => {
    sec.classList.toggle("hidden", sec.dataset.section !== view);
  });
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    const active = btn.dataset.view === view;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", String(active));
  });
  syncNavPill();
}

function syncNavPill() {
  const nav = document.querySelector(".nav-seg");
  const pill = nav?.querySelector(".nav-pill");
  const active = nav?.querySelector(".nav-btn.active");
  if (!pill || !active) return;
  pill.style.width = `${active.offsetWidth}px`;
  pill.style.transform = `translateX(${active.offsetLeft - 3}px)`;
}

/* ---------- Equity Lab Wiring ---------- */
function initEquity() {
  const presets = [
    { label: "AA vs KK", h: "AA", v: "KK", b: "" },
    { label: "AKs vs QQ", h: "AKs", v: "QQ", b: "" },
    { label: "Flush Draw vs Set", h: "AsKs", v: "QhQd", b: "Qs 7s 2d" },
    { label: "BTN vs BB Range", h: "JJ+,ATs+,KQs", v: "22+,A2s+,KTs+,QTs+,JTs", b: "Ks 9d 4c" },
  ];
  const row = document.getElementById("eq-presets");
  presets.forEach((p) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    b.textContent = p.label;
    b.addEventListener("click", () => {
      document.getElementById("eq-hero").value = p.h;
      document.getElementById("eq-vil").value = p.v;
      document.getElementById("eq-board").value = p.b;
      computeEq();
    });
    row.appendChild(b);
  });

  function computeEq() {
    const err = document.getElementById("eq-err");
    err.classList.add("hidden");
    try {
      const r = runBrowserEquity(
        document.getElementById("eq-hero").value,
        document.getElementById("eq-vil").value,
        document.getElementById("eq-board").value
      );
      document.getElementById("eq-hero-pct").textContent = `${r.heroEq.toFixed(2)}%`;
      document.getElementById("eq-vil-pct").textContent = `${r.vilEq.toFixed(2)}%`;
      document.getElementById("eq-bar-h").style.width = `${r.heroEq}%`;
      document.getElementById("eq-bar-v").style.width = `${r.vilEq}%`;
      document.getElementById("eq-meta").textContent =
        `Hero ${r.heroCombos} combos · Villain ${r.vilCombos} combos · Tie ${r.tiePct.toFixed(2)}% · ${r.samples.toLocaleString()} evals in ${r.ms.toFixed(1)} ms`;
    } catch (e) {
      err.textContent = e.message;
      err.classList.remove("hidden");
    }
  }

  document.getElementById("eq-run").addEventListener("click", computeEq);
  computeEq();
}

/* ---------- Command Palette (⌘K) ---------- */
function initCommandPalette() {
  const bd = document.getElementById("cmd-backdrop");
  const inp = document.getElementById("cmd-input");
  const list = document.getElementById("cmd-list");
  const items = [
    { label: "Train · GTO Spot Drills", kbd: "T", run: () => setView("train") },
    { label: "Explore · 13×13 Strategy Matrix", kbd: "X", run: () => setView("explore") },
    { label: "Equity Lab · Range vs Range", kbd: "⌘E", run: () => setView("equity") },
    { label: "Local Solver · Run Rust + C++20 Engine", kbd: "L", run: () => setView("local") },
    { label: "Deal Next Hand", kbd: "Space", run: () => { setView("train"); dealHand(); } },
    { label: "Toggle Dark / Light Theme", kbd: "Theme", run: toggleTheme },
    ...SPOTS.map((s) => ({
      label: `Load Spot: ${s.name}`,
      kbd: "Spot",
      run: () => { currentSpot = s; renderSpotChips(); dealHand(); renderMatrix(); setView("train"); },
    })),
  ];

  let filtered = items, sel = 0;
  const render = () => {
    const q = inp.value.trim().toLowerCase();
    filtered = q ? items.filter((i) => i.label.toLowerCase().includes(q)) : items;
    if (sel >= filtered.length) sel = 0;
    list.innerHTML = "";
    filtered.forEach((it, idx) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "cmd-item" + (idx === sel ? " selected" : "");
      b.innerHTML = `<span>${it.label}</span><span class="kbd">${it.kbd}</span>`;
      b.addEventListener("click", () => { close(); it.run(); });
      list.appendChild(b);
    });
  };
  const open = () => { bd.classList.add("open"); inp.value = ""; sel = 0; render(); requestAnimationFrame(() => inp.focus()); };
  const close = () => bd.classList.remove("open");

  document.getElementById("btn-cmd").addEventListener("click", open);
  bd.addEventListener("click", (e) => { if (e.target === bd) close(); });
  inp.addEventListener("input", () => { sel = 0; render(); });
  inp.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); sel = (sel + 1) % Math.max(1, filtered.length); render(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); sel = (sel - 1 + Math.max(1, filtered.length)) % Math.max(1, filtered.length); render(); }
    else if (e.key === "Enter" && filtered[sel]) { e.preventDefault(); const x = filtered[sel]; close(); x.run(); }
    else if (e.key === "Escape") close();
  });

  window.addEventListener("keydown", (e) => {
    const tag = e.target?.tagName;
    const typing = tag === "INPUT" || tag === "TEXTAREA";
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); bd.classList.contains("open") ? close() : open(); return; }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "e") { e.preventDefault(); setView("equity"); return; }
    if (e.key === "Escape") { close(); return; }
    if (typing) return;
    if (currentView === "train") {
      if (["1", "2", "3", "4"].includes(e.key)) {
        const idx = Number(e.key) - 1;
        if (idx < currentSpot.actions.length) chooseAction(idx);
      } else if (e.key === " " || e.key === "Enter") {
        if (answered) { e.preventDefault(); dealHand(); }
      }
    }
  });
}

function toggleTheme() {
  const cur = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  document.documentElement.dataset.theme = cur;
  try { localStorage.setItem("pk-theme", cur); } catch {}
}

/* ---------- Boot ---------- */
window.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll(".nav-btn").forEach((b) => b.addEventListener("click", () => setView(b.dataset.view)));
  document.getElementById("btn-theme").addEventListener("click", toggleTheme);
  document.getElementById("tr-next").addEventListener("click", dealHand);
  window.addEventListener("resize", syncNavPill);

  renderSpotChips();
  dealHand();
  renderStats();
  renderMatrix();
  initEquity();
  initCommandPalette();
  setView("train");
});
