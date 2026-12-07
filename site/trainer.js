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
const SUIT_NAME = { c: "Clubs", d: "Diamonds", h: "Hearts", s: "Spades" };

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

/* ---------- Spots ----------
   Each spot buckets a hand by what it actually makes on the board (via classifyHand and the
   real 7-card evaluator), then looks up that bucket's strategy. Strategy rows are
   freqs/evs per action (in spot.actions order) plus a plain-English tip; "{hand}" and
   "{draw}" in a tip are filled from the dealt hand.
   Invariant, checked by tests/test_trainer.mjs: the most frequent action is the highest-EV
   action, and any action played 25%+ of the time is within 0.25% pot of it (a true mix). */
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
    bucket(h) {
      if (MONSTER.has(h.key)) return "monster";
      if (h.key === "overpair") return "overpair";
      if (h.key === "top-pair") return h.kicker >= 8 ? "tp-good" : "tp-weak";
      if (h.key === "underpair-high") return "pp-mid";
      if (h.key === "middle-pair") return "mid-pair";
      if (h.key === "bottom-pair" || h.key === "small-pair") return "weak-pair";
      if (h.draw) return "draw";
      if (h.key === "ace-high") return "ace-high";
      return h.bdfd ? "bdfd-air" : "air";
    },
    table: {
      monster: { freqs: [0.15, 0.35, 0.50], evs: [43.9, 44.4, 44.5], tip: "{hand} on a dry board. Bet big now — Kings, Nines and draws pay you off, and checking hands out a free card." },
      overpair: { freqs: [0.20, 0.55, 0.25], evs: [39.6, 40.1, 40.0], tip: "{hand} beat every King. A small bet gets called by Kings, Nines and pocket pairs." },
      "tp-good": { freqs: [0.10, 0.60, 0.30], evs: [35.2, 35.9, 35.8], tip: "{hand}. A small bet gets value from weaker Kings, Nines and Ace-high without risking much." },
      "tp-weak": { freqs: [0.30, 0.65, 0.05], evs: [31.3, 31.4, 30.6], tip: "{hand}. Bet small for value, but don't build a big pot that only better Kings will call." },
      "pp-mid": { freqs: [0.58, 0.36, 0.06], evs: [26.8, 26.7, 25.6], tip: "{hand} sit below the King. Checking keeps the pot small and gets you to showdown cheaply." },
      "mid-pair": { freqs: [0.55, 0.40, 0.05], evs: [24.9, 24.8, 23.6], tip: "{hand} has showdown value but hates a raise. Mostly check, sometimes bet small." },
      "weak-pair": { freqs: [0.62, 0.35, 0.03], evs: [19.9, 19.8, 18.3], tip: "{hand} wins some showdowns but can't take pressure. Check and take the free card." },
      draw: { freqs: [0.35, 0.55, 0.10], evs: [20.9, 21.0, 20.6], tip: "{draw}. A small bet can win the pot now, and you still have outs when called." },
      "ace-high": { freqs: [0.30, 0.62, 0.08], evs: [17.9, 18.0, 17.4], tip: "Ace-high often wins the pot with a cheap bet, and it blocks your opponent's best Aces." },
      "bdfd-air": { freqs: [0.40, 0.50, 0.10], evs: [14.9, 15.0, 14.5], tip: "No pair, but two more cards of your suit make a flush. A cheap bet wins often and you can still improve." },
      air: { freqs: [0.64, 0.30, 0.06], evs: [12.0, 11.9, 11.2], tip: "You missed this board. Checking saves chips — a bet here gets called by too many Kings and Nines." },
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
    bucket(h) {
      if (MONSTER.has(h.key)) return "monster";
      if (h.draw === "flush-draw") return "flush-draw";
      if (h.key === "top-pair") return h.kicker >= 9 ? "tp-good" : "tp-weak";
      if (h.key === "underpair-high") return "kk";
      if (h.key === "middle-pair") return "second-pair";
      if (h.key === "bottom-pair" || h.key === "small-pair") return "weak-pair";
      if (h.draw) return "draw";
      return h.bdfd ? "bdfd-air" : "air";
    },
    table: {
      monster: { freqs: [0.15, 0.50, 0.35], evs: [159.0, 160.4, 160.2], tip: "{hand} in a big pot. Bet now — Aces, Queens and heart draws will all pay you." },
      "flush-draw": { freqs: [0.20, 0.35, 0.45], evs: [95.0, 96.0, 96.2], tip: "{hand}. Bet big: you can win the pot right away, and you have plenty of outs when called." },
      "tp-good": { freqs: [0.20, 0.60, 0.20], evs: [133.8, 134.8, 134.2], tip: "{hand}. A small bet keeps worse Aces, Queens and draws calling." },
      "tp-weak": { freqs: [0.45, 0.50, 0.05], evs: [119.6, 119.8, 117.4], tip: "{hand}. Bet small for thin value or check — don't bloat the pot against better Aces." },
      kk: { freqs: [0.68, 0.28, 0.04], evs: [96.0, 95.7, 90.2], tip: "Pocket Kings are strong, but the Ace is scary. Check to keep the pot controlled, then call a bet." },
      "second-pair": { freqs: [0.56, 0.38, 0.06], evs: [100.4, 100.1, 96.5], tip: "{hand} is medium strength. Check and keep the pot manageable against Aces." },
      "weak-pair": { freqs: [0.75, 0.22, 0.03], evs: [70.0, 69.0, 64.0], tip: "{hand} out of position in a big pot. Check, and be ready to let it go." },
      draw: { freqs: [0.25, 0.50, 0.25], evs: [84.1, 84.5, 84.2], tip: "{draw}. A small bet pressures medium pairs while you still have outs." },
      "bdfd-air": { freqs: [0.50, 0.40, 0.10], evs: [62.1, 62.0, 60.0], tip: "No pair, but two more hearts would make a flush. Mostly check; a small bet works as an occasional bluff." },
      air: { freqs: [0.72, 0.24, 0.04], evs: [55.0, 54.2, 50.5], tip: "Out of position with nothing in a big pot. Check — don't throw chips away." },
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
    bucket(h) {
      if (h.key === "straight" || h.key === "flush" || h.key === "boat-plus") return "nuts";
      if (h.key === "set") return "set";
      if (h.key === "two-pair") return h.h1 === 9 ? "two-pair-top" : "two-pair"; // includes a Jack
      if (h.key === "overpair") return "overpair";
      if (h.key === "top-pair") return h.kicker >= 10 ? "tp-good" : "tp-weak";
      if (h.key === "underpair-high") return "second-pair";
      if (h.key === "middle-pair" || h.key === "bottom-pair") return h.pairRank >= 6 ? "second-pair" : "weak-pair";
      if (h.key === "small-pair") return "weak-pair";
      // No pair: a Queen or Ten blocks the straights (QT, T7); two diamonds is a missed flush draw.
      if ([h.h1, h.h2].some((r) => r === 10 || r === 8) || h.suitedIn === 1) return "bluff-candidate";
      return "air";
    },
    table: {
      nuts: { freqs: [0.00, 0.12, 0.88], evs: [0.0, 196.1, 196.4], tip: "{hand} — the best hand possible here. Shove: two pairs, sets and stubborn top pairs will call." },
      set: { freqs: [0.00, 0.30, 0.70], evs: [0.0, 162.3, 162.5], tip: "{hand} is near the top of your range. Shove all-in — strong pairs and two pairs will pay." },
      "two-pair-top": { freqs: [0.00, 0.45, 0.55], evs: [0.0, 128.1, 128.2], tip: "{hand} beats most of their value bets. Raising all-in and calling are close; shoving earns slightly more." },
      "two-pair": { freqs: [0.00, 0.80, 0.20], evs: [0.0, 104.0, 103.5], tip: "{hand} is far too strong to fold, but raising runs into straights and sets. Call." },
      overpair: { freqs: [0.04, 0.86, 0.10], evs: [0.0, 62.5, 60.0], tip: "{hand} beat every bluff and every Jack. Call — a raise only gets called by straights and sets." },
      "tp-good": { freqs: [0.04, 0.90, 0.06], evs: [0.0, 46.2, 40.0], tip: "{hand} beats all their bluffs and worse pairs, but isn't strong enough to shove. Call." },
      "tp-weak": { freqs: [0.15, 0.83, 0.02], evs: [0.0, 28.0, 10.0], tip: "{hand} is a bluff-catcher here, and folding gives up too often. Call." },
      "second-pair": { freqs: [0.34, 0.64, 0.02], evs: [0.0, 0.3, -18.0], tip: "{hand} only beats bluffs like missed diamond draws. Calling is barely better than folding." },
      "weak-pair": { freqs: [0.70, 0.30, 0.00], evs: [0.0, -0.3, -42.0], tip: "{hand} rarely beats anything that bets this big. Fold most of the time." },
      "bluff-candidate": { freqs: [0.66, 0.04, 0.30], evs: [0.0, -30.0, -0.2], tip: "No pair, but your cards block their straights (or you missed diamonds). Fold, or now and then shove as a bluff." },
      air: { freqs: [0.96, 0.02, 0.02], evs: [0.0, -30.0, -45.0], tip: "No pair against a big river bet can't win at showdown. Fold and save $105." },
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
    bucket(h) {
      if (h.key === "boat-plus" || h.key === "straight" || h.key === "flush") return "boat";
      if (h.key === "trips") return h.kicker >= 9 ? "trips-good" : "trips-weak";
      if (h.key === "overpair") return "overpair";
      if (h.key === "underpair-high") return "pp-mid";
      if (h.key === "top-pair" || h.key === "middle-pair" || h.key === "bottom-pair") return "six";
      if (h.key === "small-pair") return "weak-pair";
      if (h.draw) return "draw";
      if (h.key === "ace-high") return "ace-high";
      return "air";
    },
    table: {
      boat: { freqs: [0.45, 0.40, 0.15], evs: [46.0, 45.9, 45.4], tip: "{hand} — you have almost everything beat. Check to let them catch up; a small bet works too." },
      "trips-good": { freqs: [0.22, 0.60, 0.18], evs: [44.9, 45.2, 45.1], tip: "{hand}. A small bet keeps Ace-high and Sixes in the pot so you can build it later." },
      "trips-weak": { freqs: [0.30, 0.55, 0.15], evs: [40.1, 40.2, 39.9], tip: "{hand}. The kicker is weak, but you're still far ahead — bet small." },
      overpair: { freqs: [0.16, 0.72, 0.12], evs: [37.0, 37.5, 37.2], tip: "{hand} on a paired board is very strong. Bet small to get called by Sixes and pocket pairs." },
      "pp-mid": { freqs: [0.45, 0.52, 0.03], evs: [27.0, 27.1, 25.5], tip: "{hand} beat Sixes and high cards. Mix small bets with checks to keep the pot manageable." },
      six: { freqs: [0.40, 0.54, 0.06], evs: [29.7, 29.8, 28.9], tip: "{hand} is solid here. A small bet protects it against overcards." },
      "weak-pair": { freqs: [0.55, 0.42, 0.03], evs: [20.1, 20.0, 18.5], tip: "{hand} sit under the Six. Mostly check to reach showdown cheaply." },
      draw: { freqs: [0.30, 0.62, 0.08], evs: [22.3, 22.4, 21.8], tip: "{draw}. A cheap bet wins the pot often, and you can still hit." },
      "ace-high": { freqs: [0.20, 0.72, 0.08], evs: [24.0, 24.4, 23.6], tip: "Ace-high is often the best hand on a paired board. A small bet denies a free card." },
      air: { freqs: [0.38, 0.56, 0.06], evs: [18.5, 18.6, 17.6], tip: "Paired boards miss most hands, so a cheap bet pressures an opponent who rarely holds a Ten." },
    },
  },
];

/* ---------- Hand Classifier (real 7-card evaluator, not rank guesses) ---------- */
const MADE_NAME = { 4: "Straight", 5: "Flush", 6: "Full House", 7: "Four of a Kind", 8: "Straight Flush" };
const MONSTER = new Set(["boat-plus", "flush", "straight", "set", "two-pair", "trips"]);
const rName = (r) => RANK_NAME[RANKS[12 - r]];
const rPlural = (r) => RANK_PLURAL[RANKS[12 - r]];

function straightOutRanks(bits) {
  let n = 0;
  for (let r = 0; r < 13; r++) {
    if (!(bits & (1 << r)) && highestStraight(bits | (1 << r)) >= 0) n++;
  }
  return n;
}

/** What two hole cards (card ints) make on a board: made-hand bucket, kicker, and draws. */
function classifyHand(hole, board) {
  const v = eval7(hole.concat(board));
  const cat = v >> 20;
  const [h1, h2] = hole.map((c) => c >> 2).sort((a, b) => b - a);
  const bCnt = new Array(13).fill(0);
  let bBits = 0;
  for (const c of board) { bCnt[c >> 2]++; bBits |= 1 << (c >> 2); }
  const bRanks = [];
  for (let r = 12; r >= 0; r--) if (bCnt[r]) bRanks.push(r);
  const suitedIn = (hole[0] & 3) === (hole[1] & 3) ? hole[0] & 3 : -1;

  // Draws only matter before the river, and must use at least one hole card.
  let draw = null, bdfd = false;
  if (board.length < 5 && cat < 4) {
    for (let s = 0; s < 4; s++) {
      const inHole = hole.filter((c) => (c & 3) === s).length;
      const onBoard = board.filter((c) => (c & 3) === s).length;
      if (inHole && inHole + onBoard === 4) draw = "flush-draw";
      if (inHole && inHole + onBoard === 3 && board.length === 3) bdfd = true;
    }
    if (!draw) {
      const outs = straightOutRanks(bBits | (1 << h1) | (1 << h2)) - straightOutRanks(bBits);
      if (outs >= 2) draw = "oesd";
      else if (outs === 1) draw = "gutshot";
    }
  }
  const base = { cat, draw, bdfd, h1, h2, suitedIn };

  if (cat >= 4 && v > eval7(board)) {
    return { ...base, key: cat >= 6 ? "boat-plus" : cat === 5 ? "flush" : "straight", name: MADE_NAME[cat] };
  }
  if (h1 === h2) {
    if (bCnt[h1]) return { ...base, key: "set", name: `Set of ${rPlural(h1)}` };
    if (h1 > bRanks[0]) return { ...base, key: "overpair", name: `Overpair (${rPlural(h1)})` };
    if (h1 > bRanks[1]) return { ...base, key: "underpair-high", name: `Pocket ${rPlural(h1)}` };
    return { ...base, key: "small-pair", name: `Pocket ${rPlural(h1)}` };
  }
  const m1 = bCnt[h1] > 0, m2 = bCnt[h2] > 0;
  if (cat === 3) {
    const tr = bCnt[h1] >= 2 ? h1 : h2;
    const kicker = tr === h1 ? h2 : h1;
    return { ...base, key: "trips", pairRank: tr, kicker, name: `Trip ${rPlural(tr)}, ${rName(kicker)} kicker` };
  }
  if (m1 && m2) return { ...base, key: "two-pair", name: `Two Pair (${rPlural(h1)} & ${rPlural(h2)})` };
  if (m1 || m2) {
    const pr = m1 ? h1 : h2;
    const kicker = m1 ? h2 : h1;
    const idx = bRanks.indexOf(pr);
    if (idx === 0) return { ...base, key: "top-pair", pairRank: pr, kicker, name: `Top Pair (${rPlural(pr)}), ${rName(kicker)} kicker` };
    if (idx === bRanks.length - 1) return { ...base, key: "bottom-pair", pairRank: pr, kicker, name: `${idx === 1 ? "Pair" : "Bottom Pair"} (${rPlural(pr)})` };
    return { ...base, key: "middle-pair", pairRank: pr, kicker, name: `${idx === 1 ? "Second Pair" : "Pair"} (${rPlural(pr)})` };
  }
  return { ...base, key: h1 === 12 ? "ace-high" : "air", name: `${rName(h1)}-High` };
}

const DRAW_NAME = { "flush-draw": "Flush Draw", oesd: "Straight Draw", gutshot: "Gutshot" };
const DRAW_SENTENCE = {
  "flush-draw": "You have a flush draw",
  oesd: "You have an open-ended straight draw",
  gutshot: "You have a gutshot straight draw",
};

function describeHand(h) {
  return h.draw ? `${h.name} + ${DRAW_NAME[h.draw]}` : h.name;
}

/** Strategy for concrete hole cards (card ints) in a spot. */
function spotStrategy(spot, hole) {
  const hand = classifyHand(hole, spot.board.map(parseCard));
  const bucket = spot.bucket(hand);
  const row = spot.table[bucket];
  const tip = row.tip
    .replace("{hand}", describeHand(hand))
    .replace("{draw}", DRAW_SENTENCE[hand.draw] || "You have a draw");
  return { hand, bucket, freqs: row.freqs, evs: row.evs, tip };
}

/** Average strategy over every live combo of a chart square (e.g. "AKs"), for the Hand Chart. */
const classCache = new Map();
function classStrategy(spot, hiIdx, loIdx, suited) {
  const key = `${spot.id}|${hiIdx}|${loIdx}|${suited}`;
  if (classCache.has(key)) return classCache.get(key);
  const dead = new Set(spot.board.map(parseCard));
  const rHi = 12 - hiIdx, rLo = 12 - loIdx; // chart index -> evaluator rank
  const n = spot.actions.length;
  const freqs = new Array(n).fill(0), evs = new Array(n).fill(0);
  const tips = new Map();
  let count = 0;
  for (let s1 = 0; s1 < 4; s1++) {
    for (let s2 = 0; s2 < 4; s2++) {
      if (rHi === rLo ? s2 <= s1 : suited ? s1 !== s2 : s1 === s2) continue;
      const c1 = rHi * 4 + s1, c2 = rLo * 4 + s2;
      if (dead.has(c1) || dead.has(c2)) continue;
      const st = spotStrategy(spot, [c1, c2]);
      for (let i = 0; i < n; i++) { freqs[i] += st.freqs[i]; evs[i] += st.evs[i]; }
      tips.set(st.tip, (tips.get(st.tip) || 0) + 1);
      count++;
    }
  }
  let out;
  if (!count) {
    out = { freqs: new Array(n).fill(0), evs: new Array(n).fill(0), combos: 0, tip: "Every combo of this hand is blocked by the board." };
  } else {
    const [tip] = [...tips.entries()].sort((a, b) => b[1] - a[1])[0];
    const note = tips.size > 1 ? " Exact play depends on suits, so the bars blend every combo." : "";
    out = { freqs: freqs.map((f) => f / count), evs: evs.map((e) => e / count), combos: count, tip: tip + note };
  }
  classCache.set(key, out);
  return out;
}

/* ---------- Authentic Ivory Playing Card Renderer ---------- */
function cardHTML(code, variant = "") {
  const r = code[0].toUpperCase();
  const s = code[1].toLowerCase();
  const dispRank = r === "T" ? "10" : r;
  const svg = SUIT_SVG[s] || "";
  const showBottomRight = variant.includes("hero-card");
  return `
    <div class="playing-card ${s} ${variant}" role="img" aria-label="${RANK_NAME[r] || r} of ${SUIT_NAME[s] || s}">
      <span class="card-corner">
        <span class="card-rank">${dispRank}</span>
        <span class="card-pip-sm">${svg}</span>
      </span>
      <span class="card-center-pip">${svg}</span>
      ${showBottomRight ? `<span class="card-corner card-corner-br" aria-hidden="true"><span class="card-rank">${dispRank}</span><span class="card-pip-sm">${svg}</span></span>` : ""}
    </div>`;
}

/* ---------- Decision Grader (mirrors Rust pokerktrainer-core::grader) ----------
   Only "perfect" is the best play. "good" is a near-miss and is labelled "Close" so it never
   reads as correct when a better action exists. */
function gradeDecision(evChosen, evBest, freqChosen, pot) {
  const evLoss = Math.max(0, evBest - evChosen);
  const pct = (evLoss / Math.max(1, pot)) * 100;
  if (pct <= 0.25 && freqChosen >= 0.05) return { code: "perfect", label: "Best Play", evLoss, pct };
  if (pct <= 1.25) return { code: "good", label: "Close", evLoss, pct };
  if (pct <= 3.5) return { code: "inaccuracy", label: "Small Mistake", evLoss, pct };
  if (pct <= 8.0) return { code: "mistake", label: "Mistake", evLoss, pct };
  return { code: "blunder", label: "Big Mistake", evLoss, pct };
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
const stats = { hands: 0, best: 0, totalEvLoss: 0, streak: 0, history: [] };

function dealHand() {
  answered = false;
  chosenIndex = -1;
  const dead = new Set(currentSpot.board.map(parseCard));
  const deck = [];
  for (let c = 0; c < 52; c++) if (!dead.has(c)) deck.push(c);
  const i = (Math.random() * deck.length) | 0;
  let j = (Math.random() * (deck.length - 1)) | 0;
  if (j >= i) j++;
  const hole = [deck[i], deck[j]].sort((a, b) => b - a);
  const code = (c) => RANKS[12 - (c >> 2)] + SUITS[c & 3];
  const [r1, r2] = hole.map((c) => RANKS[12 - (c >> 2)]);
  const suited = (hole[0] & 3) === (hole[1] & 3);
  const label = r1 === r2 ? r1 + r2 : `${r1}${r2}${suited ? "s" : "o"}`;
  const strat = spotStrategy(currentSpot, hole);
  currentHand = { c1: code(hole[0]), c2: code(hole[1]), label, madeHand: describeHand(strat.hand), strat };
  renderTrain();
}

/** Index of the highest-EV action (the one graded "Best Play"). */
function bestIndex(evs) {
  return evs.indexOf(Math.max(...evs));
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

  const bestIdx = bestIndex(currentHand.strat.evs);
  const bar = document.getElementById("tr-actions");
  bar.innerHTML = "";
  currentSpot.actions.forEach((act, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    const isBest = answered && idx === bestIdx;
    btn.className = "act-btn" + (answered && idx === chosenIndex ? " chosen" : "") + (isBest ? " best" : "");
    btn.style.setProperty("--act-color", ACTION_COLORS[act] || "var(--accent)");
    btn.disabled = answered;
    const hint = currentSpot.actionHints?.[idx] || "";
    const marker = isBest
      ? `<span class="act-tag best">Best</span>`
      : answered && idx === chosenIndex
        ? `<span class="act-tag">You</span>`
        : `<span class="kbd">${idx + 1}</span>`;
    btn.innerHTML = `
      <span class="act-left">
        <span class="act-name"><span class="act-swatch" aria-hidden="true"></span>${act}</span>
        <span class="act-sub">${hint}</span>
      </span>
      ${marker}`;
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
  const bestIdx = bestIndex(evs);
  const res = gradeDecision(evs[idx], evs[bestIdx], freqs[idx], currentSpot.pot);
  const isBest = res.code === "perfect";

  stats.hands += 1;
  stats.totalEvLoss += res.evLoss;
  if (isBest) {
    stats.best += 1;
    stats.streak += 1;
  } else {
    stats.streak = 0;
  }
  stats.history.unshift({ hand: currentHand.label, action: currentSpot.actions[idx], grade: res });

  const bestAct = currentSpot.actions[bestIdx];
  const grade = document.getElementById("tr-grade");
  grade.className = `grade-badge grade-${res.code}`;
  grade.textContent = res.label;
  document.getElementById("tr-ev-note").textContent = isBest
    ? idx === bestIdx ? "Highest EV" : `Solver mixes this with ${bestAct}`
    : `−$${res.evLoss.toFixed(2)} EV vs ${bestAct}`;
  document.getElementById("tr-why").textContent = tip;

  document.getElementById("tr-fb-bars").innerHTML = currentSpot.actions
    .map((act, i) => {
      const pct = Math.round(freqs[i] * 100);
      const col = ACTION_COLORS[act] || "var(--accent)";
      const tags = (i === bestIdx ? `<span class="act-tag best">Best</span>` : "") + (i === idx ? `<span class="act-tag">You</span>` : "");
      return `
        <div class="freq-row${i === bestIdx ? " is-best" : ""}">
          <span class="freq-action">${act}${tags}</span>
          <div class="freq-track"><div class="freq-fill" style="width:${pct}%;background:${col}"></div></div>
          <span class="freq-pct">${pct}%</span>
          <span class="freq-ev">EV ${evs[i].toFixed(1)}</span>
        </div>`;
    })
    .join("");

  renderTrain();
  renderStats();
  const fb = document.getElementById("tr-feedback");
  fb.classList.remove("hidden");
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  fb.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
}

function renderStats() {
  document.getElementById("st-hands").textContent = stats.hands;
  document.getElementById("st-acc").textContent = stats.hands ? `${Math.round((stats.best / stats.hands) * 100)}%` : "—";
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
        <span class="hist-dot ${h.grade.code}" title="${h.grade.label}"></span>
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
      const strat = classStrategy(currentSpot, hi, lo, suited);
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
  inspectCell("AA", classStrategy(currentSpot, 0, 0, false));
}

function inspectCell(label, strat) {
  const { freqs, evs, tip } = strat;
  const bestIdx = bestIndex(evs);
  const bestAct = currentSpot.actions[bestIdx];
  document.getElementById("ex-hand-title").textContent = `${label} — ${bestAct}`;
  document.getElementById("ex-hand-summary").textContent = tip;
  document.getElementById("ex-hand-bars").innerHTML = currentSpot.actions
    .map((act, i) => {
      const pct = Math.round(freqs[i] * 100);
      return `
        <div class="freq-row${i === bestIdx ? " is-best" : ""}">
          <span class="freq-action">${act}${i === bestIdx ? `<span class="act-tag best">Best</span>` : ""}</span>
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
