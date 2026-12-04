/* ==========================================================================
   PokerKTrainer Web Trainer & Browser Win-Odds Engine
   - Crisp vector SVG playing cards on warm ivory stock
   - Oval baize poker table with opponent callout, pot, and live hand detector
   - Plain-English coaching + exact EV-loss grading (mirrors Rust grader)
   - Full 13x13 Starting Hand Chart & Monte Carlo Win-Odds Calculator
   ========================================================================== */

const RANKS = ["A", "K", "Q", "J", "T", "9", "8", "7", "6", "5", "4", "3", "2"];
const RANK_VAL = { "2": 0, "3": 1, "4": 2, "5": 3, "6": 4, "7": 5, "8": 6, "9": 7, T: 8, J: 9, Q: 10, K: 11, A: 12 };
const RANK_NAME = {
  A: "Ace", K: "King", Q: "Queen", J: "Jack", T: "Ten",
  "9": "Nine", "8": "Eight", "7": "Seven", "6": "Six", "5": "Five", "4": "Four", "3": "Three", "2": "Two",
};
const RANK_PLURAL = {
  A: "Aces", K: "Kings", Q: "Queens", J: "Jacks", T: "Tens",
  "9": "Nines", "8": "Eights", "7": "Sevens", "6": "Sixes", "5": "Fives", "4": "Fours", "3": "Threes", "2": "Twos",
};
const SUITS = ["c", "d", "h", "s"];

const SUIT_SVG = {
  s: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.2C8.3 7.1 4 10.6 4 14.4c0 2.7 2.1 4.6 4.6 4.6 1.4 0 2.6-.6 3.4-1.6.8 1 2 1.6 3.4 1.6 2.5 0 4.6-1.9 4.6-4.6 0-3.8-4.3-7.3-8-12.2Zm-2.4 19.6h4.8l-1.5-3.6h-1.8l-1.5 3.6Z"/></svg>`,
  h: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21.2 4.6 13.7C2.6 11.7 2.5 8.4 4.5 6.3c1.9-2 5.1-2 7 0l.5.6.5-.6c1.9-2 5.1-2 7 0 2 2.1 1.9 5.4-.1 7.4L12 21.2Z"/></svg>`,
  d: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.2 20.2 12 12 21.8 3.8 12 12 2.2Z"/></svg>`,
  c: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3.2a4.1 4.1 0 0 0-3.7 5.9A4.2 4.2 0 1 0 10.7 17c.5-.2.9-.5 1.3-.9.4.4.8.7 1.3.9a4.2 4.2 0 1 0 2.4-7.9A4.1 4.1 0 0 0 12 3.2Zm-2.3 18.6h4.6l-1.4-4h-1.8l-1.4 4Z"/></svg>`,
};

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
    name: "Flop Continuation",
    street: "Flop",
    heroIsDealer: true,
    villainPos: "Big Blind",
    villainAction: "Checked to you",
    board: ["Ks", "9d", "4c"],
    pot: 55,
    stack: 975,
    prompt: "You raised before the flop and the Big Blind called. They check to you — check back or bet?",
    actions: ["Check", "Bet 33%", "Bet 75%"],
    actionHints: ["Free turn card", "$18 small bet", "$41 big bet"],
    strategy(r1, r2, suited) {
      const hi = Math.min(r1, r2);
      const lo = Math.max(r1, r2);
      const isPair = r1 === r2;
      if (isPair && hi === 1) return { freqs: [0.15, 0.55, 0.30], evs: [42.1, 43.4, 43.2], tip: "You flopped top set (three Kings). Betting builds the pot right away while worse pairs and draws are still willing to call." };
      if (isPair && (hi === 5 || hi === 10)) return { freqs: [0.12, 0.48, 0.40], evs: [38.5, 40.2, 40.1], tip: "Three of a kind is a monster on a dry board. Bet now to start building a big pot against any King or Nine." };
      if (hi === 1) return { freqs: [0.18, 0.62, 0.20], evs: [34.2, 35.8, 35.4], tip: "Top pair on a dry King-high board plays best with a small 33% bet — it gets called by weaker pairs and Ace-high without risking too much." };
      if (isPair && hi === 0) return { freqs: [0.22, 0.58, 0.20], evs: [39.0, 40.1, 39.7], tip: "Pocket Aces is an overpair. A small bet extracts steady value from Kings, Nines, and floaters." };
      if (isPair && hi >= 2 && hi <= 4) return { freqs: [0.58, 0.36, 0.06], evs: [26.8, 26.5, 25.1], tip: "A medium pocket pair below the King has solid showdown value. Checking keeps the pot small so you don't get blown off your hand." };
      if (hi === 5 || lo === 5) return { freqs: [0.46, 0.44, 0.10], evs: [27.4, 27.3, 26.0], tip: "Middle pair (Nines) can mix between checking to control the pot and betting small for thin value." };
      if (suited && hi <= 3 && lo <= 5) return { freqs: [0.28, 0.52, 0.20], evs: [23.2, 23.9, 23.5], tip: "High cards with backdoor flush/straight potential make great small-bet bluffs — they force folds now and can improve on the turn." };
      if (suited && lo - hi === 1 && hi >= 4 && hi <= 8) return { freqs: [0.30, 0.40, 0.30], evs: [19.4, 20.1, 20.0], tip: "Suited connectors have draw potential. Betting puts pressure on weak pairs while keeping a chance to hit a straight or flush." };
      if (hi === 0 && suited) return { freqs: [0.25, 0.55, 0.20], evs: [24.0, 24.7, 24.2], tip: "Suited Ace-high has backdoor equity and blocks Ace-King. A small bet often wins the pot on the spot." };
      return { freqs: [0.64, 0.30, 0.06], evs: [15.8, 15.4, 14.1], tip: "With little connection to this board, checking back saves chips instead of bluffing into a player who can easily call." };
    },
  },
  {
    id: "co-bb-3bp",
    name: "Big Pot on Ace Flop",
    street: "Flop",
    heroIsDealer: false,
    villainPos: "Cutoff",
    villainAction: "Waiting on your move",
    board: ["Ah", "Qs", "7h"],
    pot: 200,
    stack: 900,
    prompt: "You re-raised before the flop and your opponent called. You act first on an Ace-Queen-Seven flop.",
    actions: ["Check", "Bet 33%", "Bet 75%"],
    actionHints: ["Let opponent act", "$66 small bet", "$150 big bet"],
    strategy(r1, r2, suited) {
      const hi = Math.min(r1, r2);
      const lo = Math.max(r1, r2);
      const isPair = r1 === r2;
      if (hi === 0 && lo === 2) return { freqs: [0.10, 0.52, 0.38], evs: [152.0, 156.4, 156.1], tip: "Top two pair (Aces & Queens) wants to build a big pot immediately and charge heart draws." };
      if (isPair && (hi === 0 || hi === 2 || hi === 7)) return { freqs: [0.18, 0.50, 0.32], evs: [160.2, 163.5, 163.1], tip: "You flopped a set in a big pot. Betting gets paid by any Ace, Queen, or flush draw." };
      if (hi === 0) return { freqs: [0.24, 0.60, 0.16], evs: [132.4, 134.8, 133.9], tip: "Top pair of Aces is strong here. A small 33% bet keeps worse Queens, pocket pairs, and draws calling." };
      if (hi === 2 || lo === 2) return { freqs: [0.56, 0.38, 0.06], evs: [104.2, 103.6, 100.1], tip: "Second pair (Queens) is a good medium-strength hand. Checking protects your range and avoids bloating the pot against an Ace." };
      if (isPair && hi === 1) return { freqs: [0.68, 0.28, 0.04], evs: [96.0, 94.8, 90.2], tip: "Pocket Kings is strong, but an Ace on the board is scary. Checking keeps the pot controlled so you can comfortably call a bet." };
      if (hi === 1 && lo <= 4) return { freqs: [0.22, 0.48, 0.30], evs: [84.5, 86.2, 85.9], tip: "You have a gutshot straight draw (and high cards). Betting puts pressure on medium pairs while you still have outs to the nuts." };
      if (suited && hi <= 4) return { freqs: [0.34, 0.42, 0.24], evs: [78.0, 79.1, 78.6], tip: "Suited broadway cards have strong draw potential; mixing in a bet applies pressure and builds the pot when you hit." };
      return { freqs: [0.72, 0.24, 0.04], evs: [58.2, 57.1, 53.0], tip: "Out of position with a weak hand in a large pot, checking is the disciplined play — don't throw chips away." };
    },
  },
  {
    id: "sb-bb-river",
    name: "River Call or Fold",
    street: "River",
    heroIsDealer: true,
    villainPos: "Small Blind",
    villainAction: "Bet $105 (75% pot)",
    board: ["Jd", "8d", "4s", "2c", "9h"],
    pot: 140,
    stack: 260,
    prompt: "Final card is out. Your opponent bets $105 into a $140 pot — they either have a monster or a bluff.",
    actions: ["Fold", "Call", "All-in"],
    actionHints: ["Give up pot", "Pay $105 to see", "Shove $260"],
    strategy(r1, r2, suited) {
      const hi = Math.min(r1, r2);
      const lo = Math.max(r1, r2);
      const isPair = r1 === r2;
      if ((hi === 2 && lo === 4) || (hi === 4 && lo === 7)) return { freqs: [0.00, 0.18, 0.82], evs: [0.0, 178.0, 196.4], tip: "You made a straight on the river! Going all-in gets maximum value from two pairs, sets, and stubborn top pairs." };
      if (isPair && (hi === 3 || hi === 5 || hi === 6)) return { freqs: [0.00, 0.30, 0.70], evs: [0.0, 152.0, 162.5], tip: "Three of a kind is near the top of your range. Shoving all-in extracts big value from strong one-pair and two-pair hands." };
      if (hi === 3 || lo === 3) return { freqs: [0.08, 0.86, 0.06], evs: [0.0, 46.2, 34.0], tip: "Top pair (Jacks) beats all of your opponent's bluffs and worse pairs, but isn't strong enough to shove. Calling is clearly best." };
      if (isPair && hi <= 2) return { freqs: [0.04, 0.82, 0.14], evs: [0.0, 62.5, 58.1], tip: "Your overpair crushes bluffs and Jacks. Calling catches bluffs without running into straights or sets." };
      if (hi === 5 || lo === 5 || hi === 6 || lo === 6) return { freqs: [0.34, 0.64, 0.02], evs: [0.0, 12.8, -18.0], tip: "A pair of Nines or Eights is a classic bluff-catcher: it loses to value bets but beats missed diamond draws, making a call profitable." };
      if (suited && hi === 0 && lo <= 4) return { freqs: [0.66, 0.06, 0.28], evs: [0.0, -14.0, 2.4], tip: "You missed the board, so calling loses money. Usually fold — or occasionally turn your high cards into a bold all-in bluff." };
      return { freqs: [0.92, 0.06, 0.02], evs: [0.0, -28.0, -45.0], tip: "No pair on the river against a big bet means you can't win at showdown. Folding saves $105." };
    },
  },
  {
    id: "btn-bb-paired",
    name: "Paired Board",
    street: "Flop",
    heroIsDealer: true,
    villainPos: "Big Blind",
    villainAction: "Checked to you",
    board: ["Tc", "Td", "6s"],
    pot: 55,
    stack: 975,
    prompt: "The flop has two Tens and your opponent checks. Neither player hits trips often, so small bets shine.",
    actions: ["Check", "Bet 33%", "Bet 75%"],
    actionHints: ["Free turn card", "$18 small bet", "$41 big bet"],
    strategy(r1, r2, suited) {
      const hi = Math.min(r1, r2);
      const lo = Math.max(r1, r2);
      const isPair = r1 === r2;
      if (hi === 4 || lo === 4) return { freqs: [0.22, 0.60, 0.18], evs: [44.0, 45.2, 44.8], tip: "You have three Tens (trips)! A small bet keeps opponent's Ace-high and Sixes in the pot so you can build value." };
      if (isPair && hi <= 3) return { freqs: [0.16, 0.72, 0.12], evs: [36.2, 37.5, 36.8], tip: "An overpair on a paired board is very strong. Bet small to get called by Sixes, pocket pairs, and high cards." };
      if (hi === 0) return { freqs: [0.20, 0.72, 0.08], evs: [26.4, 27.6, 26.2], tip: "Ace-high is often the best hand on a paired board. A small 33% bet denies your opponent free cards to pair up." };
      if (hi === 8 || lo === 8) return { freqs: [0.40, 0.54, 0.06], evs: [29.8, 30.2, 28.9], tip: "A pair of Sixes is solid here. Betting small protects against overcards while checking occasionally keeps your range balanced." };
      if (suited) return { freqs: [0.24, 0.66, 0.10], evs: [21.5, 22.4, 21.6], tip: "Because paired boards miss most hands, a cheap 33% bet with suited cards wins the pot immediately a huge share of the time." };
      return { freqs: [0.38, 0.56, 0.06], evs: [18.0, 18.6, 17.2], tip: "Even with unpaired cards, betting small puts tough pressure on an opponent who rarely holds a Ten." };
    },
  },
];

/* ---------- Authentic Ivory Playing Card Renderer ---------- */
function cardHTML(code, variant = "") {
  const r = code[0].toUpperCase();
  const s = code[1].toLowerCase();
  const dispRank = r === "T" ? "10" : r;
  const svg = SUIT_SVG[s] || "";
  const showBottomRight = variant.includes("hero-card");
  return `
    <div class="playing-card ${s} ${variant}" aria-label="${RANK_NAME[r] || r} of ${s}">
      <span class="card-corner">
        <span class="card-rank">${dispRank}</span>
        <span class="card-pip-sm">${svg}</span>
      </span>
      <span class="card-center-pip">${svg}</span>
      ${showBottomRight ? `<span class="card-corner card-corner-br" aria-hidden="true"><span class="card-rank">${dispRank}</span><span class="card-pip-sm">${svg}</span></span>` : ""}
    </div>`;
}

/* ---------- Decision Grader (Mirrors Rust pokerktrainer-core::grader) ---------- */
function gradeDecision(evChosen, evBest, freqChosen, pot) {
  const evLoss = Math.max(0, evBest - evChosen);
  const pct = (evLoss / Math.max(1, pot)) * 100;
  if (pct <= 0.25 && freqChosen >= 0.05) return { code: "perfect", label: "Best Play", evLoss, pct };
  if (pct <= 1.25) return { code: "good", label: "Good Play", evLoss, pct };
  if (pct <= 3.5) return { code: "inaccuracy", label: "Small Mistake", evLoss, pct };
  if (pct <= 8.0) return { code: "mistake", label: "Mistake", evLoss, pct };
  return { code: "blunder", label: "Big Mistake", evLoss, pct };
}

/* ---------- Plain-English Made-Hand Detector ---------- */
function describeMadeHand(c1Str, c2Str, boardStrs) {
  const hole = [parseCard(c1Str), parseCard(c2Str)];
  const board = boardStrs.map(parseCard);
  const all = [...hole, ...board];
  const score = eval7(all);
  const cat = score >> 20;

  const hRanks = hole.map((c) => c >> 2).sort((a, b) => b - a);
  const bRanks = board.map((c) => c >> 2).sort((a, b) => b - a);
  const hSuits = hole.map((c) => c & 3);

  let hasFlushDraw = false;
  if (board.length < 5 && cat < 5) {
    const suitCounts = [0, 0, 0, 0];
    all.forEach((c) => { suitCounts[c & 3]++; });
    if (suitCounts.some((n) => n === 4) && (suitCounts[hSuits[0]] === 4 || suitCounts[hSuits[1]] === 4)) {
      hasFlushDraw = true;
    }
  }

  let primary = "High Card";
  if (cat === 8) primary = "Straight Flush";
  else if (cat === 7) primary = "Four of a Kind";
  else if (cat === 6) primary = "Full House";
  else if (cat === 5) primary = "Flush";
  else if (cat === 4) primary = "Straight";
  else if (cat === 3) {
    primary = hRanks[0] === hRanks[1] ? `Set of ${RANK_PLURAL[RANKS[12 - hRanks[0]]]}` : "Three of a Kind";
  } else if (cat === 2) {
    primary = "Two Pair";
  } else if (cat === 1) {
    const pairRank = (score >> 16) & 0xf;
    const pairWord = RANK_PLURAL[RANKS[12 - pairRank]];
    const boardPairCounts = {};
    bRanks.forEach((r) => { boardPairCounts[r] = (boardPairCounts[r] || 0) + 1; });
    if (boardPairCounts[pairRank] >= 2 && !hRanks.includes(pairRank)) {
      primary = `${RANK_NAME[RANKS[12 - hRanks[0]]]}-High`;
    } else if (hRanks[0] === hRanks[1]) {
      primary = pairRank > bRanks[0] ? `Overpair (${pairWord})` : `Pocket ${pairWord}`;
    } else if (pairRank === bRanks[0]) {
      primary = `Top Pair (${pairWord})`;
    } else if (bRanks.length >= 2 && pairRank === bRanks[1]) {
      primary = `Second Pair (${pairWord})`;
    } else {
      primary = `Pair of ${pairWord}`;
    }
  } else {
    primary = `${RANK_NAME[RANKS[12 - hRanks[0]]]}-High`;
  }

  return hasFlushDraw ? `${primary} + Flush Draw` : primary;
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
  if (clean.length % 2 !== 0) throw new Error("Board must be 2-character cards like 'Ks 9d 4c'");
  const cards = [];
  const seen = new Set();
  for (let i = 0; i < clean.length; i += 2) {
    const c = parseCard(clean.slice(i, i + 2));
    if (c === null) throw new Error(`Unrecognized card '${clean.slice(i, i + 2)}'`);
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
  if (!tokens.length) throw new Error("Enter at least one hand (e.g. AsKs or AA)");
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
    if (r1 === undefined || r2 === undefined) throw new Error(`Unrecognized hand '${s}'`);
    const hi = Math.max(r1, r2), lo = Math.min(r1, r2);
    if (s.length === 2) return [hi, lo, hi === lo ? "p" : "b"];
    const m = s[2].toLowerCase();
    if (hi === lo || (m !== "s" && m !== "o")) throw new Error(`Invalid hand class '${s}'`);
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
        throw new Error(`Unsupported range '${part}'`);
      }
    } else {
      const [hi, lo, mode] = parseCls(part);
      addClass(hi, lo, mode);
    }
  }
  const out = Array.from(combos.values());
  if (!out.length) throw new Error("Those cards are already on the board");
  return out;
}

function highestStraight(bits) {
  for (let hi = 12; hi >= 4; hi--) {
    const w = 0b11111 << (hi - 4);
    if ((bits & w) === w) return hi;
  }
  if ((bits & 0x100f) === 0x100f) return 3;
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
  if (!matchups.length) throw new Error("Both hands share the same card — pick different cards");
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
let chosenIndex = -1;
const stats = { hands: 0, correct: 0, totalEvLoss: 0, streak: 0, history: [] };

function dealHand() {
  answered = false;
  chosenIndex = -1;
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
      const madeHand = describeMadeHand(c1, c2, currentSpot.board);
      currentHand = { c1, c2, hi, lo, suited, label, madeHand, strat };
      break;
    }
  }
  renderTrain();
}

function renderTrain() {
  document.getElementById("tr-spot-title").textContent = currentSpot.name;
  document.getElementById("tr-prompt").textContent = currentSpot.prompt;
  document.getElementById("tr-vil-name").textContent = currentSpot.villainPos;
  document.getElementById("tr-vil-action").textContent = currentSpot.villainAction;
  document.getElementById("tr-pot").textContent = `$${currentSpot.pot}`;
  document.getElementById("tr-board").innerHTML = currentSpot.board.map((c) => cardHTML(c)).join("");
  document.getElementById("tr-hero").innerHTML = cardHTML(currentHand.c1, "hero-card") + cardHTML(currentHand.c2, "hero-card");
  document.getElementById("tr-dealer").classList.toggle("hidden", !currentSpot.heroIsDealer);
  document.getElementById("tr-hand-lbl").textContent = currentHand.madeHand;
  document.getElementById("tr-hand-code").textContent = currentHand.label;
  document.getElementById("tr-stack").textContent = `Stack $${currentSpot.stack}`;

  const bar = document.getElementById("tr-actions");
  bar.innerHTML = "";
  currentSpot.actions.forEach((act, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "act-btn" + (answered && idx === chosenIndex ? " chosen" : "");
    btn.style.setProperty("--act-color", ACTION_COLORS[act] || "var(--accent)");
    btn.disabled = answered;
    const hint = currentSpot.actionHints?.[idx] || "";
    btn.innerHTML = `
      <span class="act-left">
        <span class="act-name">${act}</span>
        <span class="act-sub">${hint}</span>
      </span>
      <span class="kbd">${idx + 1}</span>`;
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
  chosenIndex = idx;
  const { freqs, evs, tip } = currentHand.strat;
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
  document.getElementById("tr-grade").textContent = res.label;
  document.getElementById("tr-ev-note").textContent =
    res.evLoss < 0.05 ? "Optimal EV" : `−$${res.evLoss.toFixed(2)} EV (${res.pct.toFixed(1)}% pot)`;
  document.getElementById("tr-why").textContent = tip;

  document.getElementById("tr-fb-bars").innerHTML = currentSpot.actions
    .map((act, i) => {
      const pct = Math.round(freqs[i] * 100);
      const col = ACTION_COLORS[act] || "var(--accent)";
      return `
        <div class="freq-row">
          <span class="freq-action">${act}${i === idx ? " (you)" : ""}</span>
          <div class="freq-track"><div class="freq-fill" style="width:${pct}%;background:${col}"></div></div>
          <span class="freq-pct">${pct}%</span>
          <span class="freq-ev">EV ${evs[i].toFixed(1)}</span>
        </div>`;
    })
    .join("");

  renderTrain();
  renderStats();
}

function renderStats() {
  document.getElementById("st-hands").textContent = stats.hands;
  document.getElementById("st-acc").textContent = stats.hands ? `${Math.round((stats.correct / stats.hands) * 100)}%` : "—";
  document.getElementById("st-streak").textContent = stats.streak;

  const list = document.getElementById("st-history");
  if (!stats.history.length) {
    list.innerHTML = `<span style="color:var(--subtle)">Play a hand above to track your decisions.</span>`;
    return;
  }
  list.innerHTML = stats.history
    .slice(0, 10)
    .map(
      (h) => `
      <span class="hist-pill">
        <span class="hist-dot ${h.grade.code}" aria-hidden="true"></span>
        <strong>${h.hand}</strong>
        <span>${h.action}</span>
      </span>`
    )
    .join("");
}

/* ---------- Starting Hand Chart (13x13 Matrix) ---------- */
function renderMatrix() {
  const grid = document.getElementById("ex-matrix");
  grid.innerHTML = "";
  for (let r = 0; r < 13; r++) {
    for (let c = 0; c < 13; c++) {
      const suited = c > r;
      const hi = Math.min(r, c), lo = Math.max(r, c);
      const label = r === c ? `${RANKS[r]}${RANKS[c]}` : `${RANKS[hi]}${RANKS[lo]}${suited ? "s" : "o"}`;
      const strat = currentSpot.strategy(hi, lo, suited);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "matrix-cell";
      const bars = strat.freqs
        .map((f, i) => `<span style="width:${(f * 100).toFixed(1)}%;background:${ACTION_COLORS[currentSpot.actions[i]] || "var(--accent)"}"></span>`)
        .join("");
      btn.innerHTML = `<span class="cell-bars">${bars}</span><span class="cell-lbl">${label}</span>`;
      btn.addEventListener("mouseenter", () => inspectCell(label, strat));
      btn.addEventListener("click", () => {
        grid.querySelectorAll(".selected").forEach((el) => el.classList.remove("selected"));
        btn.classList.add("selected");
        inspectCell(label, strat);
      });
      grid.appendChild(btn);
    }
  }
  document.getElementById("ex-legend").innerHTML = currentSpot.actions
    .map((a) => `<span class="legend-item"><span class="swatch" style="background:${ACTION_COLORS[a] || "var(--accent)"}"></span>${a}</span>`)
    .join("");
  inspectCell("AA", currentSpot.strategy(0, 0, false));
}

function inspectCell(label, strat) {
  const { freqs, evs, tip } = strat;
  const bestIdx = freqs.indexOf(Math.max(...freqs));
  const bestAct = currentSpot.actions[bestIdx];
  const bestPct = Math.round(freqs[bestIdx] * 100);
  document.getElementById("ex-hand-title").textContent = `${label} — ${bestAct} (${bestPct}%)`;
  document.getElementById("ex-hand-summary").textContent = tip;
  document.getElementById("ex-hand-bars").innerHTML = currentSpot.actions
    .map((act, i) => {
      const pct = Math.round(freqs[i] * 100);
      return `
        <div class="freq-row">
          <span class="freq-action">${act}</span>
          <div class="freq-track"><div class="freq-fill" style="width:${pct}%;background:${ACTION_COLORS[act] || "var(--accent)"}"></div></div>
          <span class="freq-pct">${pct}%</span>
          <span class="freq-ev">EV ${evs[i].toFixed(1)}</span>
        </div>`;
    })
    .join("");
}

/* ---------- Scenario Tabs & Navigation ---------- */
function renderSpotChips() {
  for (const id of ["tr-spots", "ex-spots"]) {
    const el = document.getElementById(id);
    el.innerHTML = "";
    for (const s of SPOTS) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "spot-tab" + (s.id === currentSpot.id ? " active" : "");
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
}

/* ---------- Win Odds Calculator + Live Card Preview ---------- */
function extractExactCards(str) {
  const clean = str.trim().replace(/[\s,\-\/]/g, "");
  if (!clean || clean.length % 2 !== 0 || clean.length > 10) return [];
  const out = [];
  for (let i = 0; i < clean.length; i += 2) {
    const tok = clean.slice(i, i + 2);
    if (parseCard(tok) === null) return [];
    out.push(tok);
  }
  return out;
}

function renderEqPreview(hStr, vStr, bStr) {
  const box = document.getElementById("eq-preview");
  const hc = extractExactCards(hStr);
  const vc = extractExactCards(vStr);
  const bc = extractExactCards(bStr);
  const parts = [];
  if (hc.length === 2) {
    parts.push(`<div class="eq-preview-group"><span class="stat-k">You</span><div class="eq-preview-cards">${hc.map((c) => cardHTML(c, "mini")).join("")}</div></div>`);
  }
  if (vc.length === 2) {
    parts.push(`<div class="eq-preview-group"><span class="stat-k">Opponent</span><div class="eq-preview-cards">${vc.map((c) => cardHTML(c, "mini")).join("")}</div></div>`);
  }
  if (bc.length >= 3) {
    parts.push(`<div class="eq-preview-group"><span class="stat-k">Board</span><div class="eq-preview-cards">${bc.map((c) => cardHTML(c, "mini")).join("")}</div></div>`);
  }
  box.innerHTML = parts.join("");
  box.classList.toggle("hidden", parts.length === 0);
}

function initEquity() {
  const presets = [
    { label: "Aces vs Kings", h: "AA", v: "KK", b: "" },
    { label: "Ace-King vs Queens", h: "AKs", v: "QQ", b: "" },
    { label: "Flush Draw vs Set", h: "AsKs", v: "QhQd", b: "Qs 7s 2d" },
    { label: "Strong vs Wide Range", h: "JJ+,ATs+,KQs", v: "22+,A2s+,KTs+,QTs+,JTs", b: "Ks 9d 4c" },
  ];
  const row = document.getElementById("eq-presets");
  presets.forEach((p, idx) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "spot-tab" + (idx === 2 ? " active" : "");
    b.textContent = p.label;
    b.addEventListener("click", () => {
      row.querySelectorAll(".spot-tab").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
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
    const hVal = document.getElementById("eq-hero").value;
    const vVal = document.getElementById("eq-vil").value;
    const bVal = document.getElementById("eq-board").value;
    renderEqPreview(hVal, vVal, bVal);
    try {
      const r = runBrowserEquity(hVal, vVal, bVal);
      document.getElementById("eq-hero-pct").textContent = `${r.heroEq.toFixed(1)}%`;
      document.getElementById("eq-vil-pct").textContent = `${r.vilEq.toFixed(1)}%`;
      document.getElementById("eq-bar-h").style.width = `${r.heroEq}%`;
      document.getElementById("eq-bar-v").style.width = `${r.vilEq}%`;
      document.getElementById("eq-meta").textContent =
        `Split pot: ${r.tiePct.toFixed(1)}% · ${r.samples.toLocaleString()} simulated boards in ${r.ms.toFixed(0)} ms`;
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
    { label: "Practice Poker Hands", kbd: "1", run: () => setView("train") },
    { label: "Starting Hand Chart (13×13)", kbd: "2", run: () => setView("explore") },
    { label: "Win Odds Calculator", kbd: "⌘E", run: () => setView("equity") },
    { label: "Run Full Desktop Solver", kbd: "4", run: () => setView("local") },
    { label: "Deal Next Hand", kbd: "Space", run: () => { setView("train"); dealHand(); } },
    { label: "Switch Light / Dark Theme", kbd: "Theme", run: toggleTheme },
    ...SPOTS.map((s) => ({
      label: `Practice: ${s.name}`,
      kbd: s.street,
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

  renderSpotChips();
  dealHand();
  renderStats();
  renderMatrix();
  initEquity();
  initCommandPalette();
  setView("train");
});
