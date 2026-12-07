// Logic tests for site/trainer.js (hand classifier, spot strategies, grader).
// Run: node tests/test_trainer.mjs
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const src = readFileSync(fileURLToPath(new URL("../site/trainer.js", import.meta.url)), "utf8");
const ctx = { window: { addEventListener() {} }, performance, Math, console };
vm.createContext(ctx);
vm.runInContext(`${src}\n;globalThis.__t = { SPOTS, classifyHand, spotStrategy, classStrategy, gradeDecision, parseCard, eval7, summarize, handKind, validEntry };`, ctx);
const { SPOTS, spotStrategy, classStrategy, gradeDecision, parseCard, summarize, handKind, validEntry } = ctx.__t;

let failed = 0, passed = 0;
const check = (cond, msg) => { if (cond) passed++; else { failed++; console.log(`  FAIL: ${msg}`); } };
const spot = (id) => SPOTS.find((s) => s.id === id);
const play = (id, a, b) => spotStrategy(spot(id), [parseCard(a), parseCard(b)]);
const best = (st, s) => s.actions[st.evs.indexOf(Math.max(...st.evs))];

// --- Reported bug: 44 on J♦8♦4♠2♣9♥ is a set, and shoving must not be graded as bad.
{
  const st = play("sb-bb-river", "4h", "4d");
  check(st.hand.key === "set", `44 on river is a set (got ${st.hand.key})`);
  check(best(st, spot("sb-bb-river")) === "All-in", `44 river best action is All-in (got ${best(st, spot("sb-bb-river"))})`);
  const allIn = st.evs[2], g = gradeDecision(allIn, Math.max(...st.evs), st.freqs[2], 140);
  check(g.code === "perfect", `shoving 44 grades Best Move (got ${g.code})`);
}
for (const [a, b] of [["2h", "2d"], ["9c", "9s"], ["8h", "8s"], ["Jh", "Js"]]) {
  check(play("sb-bb-river", a, b).hand.key === "set", `${a}${b} is a set on the river`);
}
// Straights, two pair, and pairs on the river.
check(play("sb-bb-river", "Qh", "Ts").bucket === "nuts", "QT is a straight on J8429");
check(play("sb-bb-river", "Th", "7s").bucket === "nuts", "T7 is a straight on J8429");
check(play("sb-bb-river", "9s", "8h").hand.key === "two-pair", "98 is two pair, not a bluff-catcher");
check(play("sb-bb-river", "Js", "9c").bucket === "two-pair-top", "J9 is top two pair");
check(play("sb-bb-river", "Ah", "Jc").bucket === "tp-good", "AJ is top pair good kicker");
check(play("sb-bb-river", "Ah", "Ac").bucket === "overpair", "AA is an overpair");
check(play("sb-bb-river", "4h", "3c").bucket === "weak-pair", "43 is a weak pair");

// --- K♠9♦4♣ flop: AK is top pair (was mis-bucketed as junk), K9 two pair, 44 set.
check(play("btn-bb-srp", "Ah", "Kd").bucket === "tp-good", "AKo is top pair top kicker on K94");
check(play("btn-bb-srp", "Kh", "9c").bucket === "monster", "K9 is two pair on K94");
check(play("btn-bb-srp", "4h", "4d").bucket === "monster", "44 is a set on K94");
check(play("btn-bb-srp", "Qh", "Jd").hand.draw === "gutshot", "QJ has a gutshot on K94");
check(play("btn-bb-srp", "Qh", "Qd").bucket === "pp-mid", "QQ is below the K");

// --- A♥Q♠7♥: AQ/A7 two pair, KhJh flush draw, KK under the ace.
check(play("co-bb-3bp", "Ad", "7c").bucket === "monster", "A7 is two pair on AQ7");
check(play("co-bb-3bp", "Kh", "Jh").bucket === "flush-draw", "KhJh is a flush draw on AhQs7h");
check(play("co-bb-3bp", "Kc", "Kd").bucket === "kk", "KK is below the ace");

// --- T♣T♦6♠: 66 and T6 are full houses, 6x is a pair of sixes, AT trips.
check(play("btn-bb-paired", "6h", "6d").bucket === "boat", "66 is a full house on TT6");
check(play("btn-bb-paired", "Th", "6d").bucket === "boat", "T6 is a full house on TT6");
check(play("btn-bb-paired", "Ah", "Ts").bucket === "trips-good", "AT is trips good kicker");
check(play("btn-bb-paired", "7h", "6d").bucket === "six", "76 is a pair of sixes");

// --- Table invariants: no "GTO says X" while "best EV is Y" contradictions.
for (const s of SPOTS) {
  const tol = s.pot * 0.0025 + 1e-9;
  for (const [name, row] of Object.entries(s.table)) {
    const bestEv = Math.max(...row.evs);
    const topFreq = row.freqs.indexOf(Math.max(...row.freqs));
    check(Math.abs(row.freqs.reduce((a, b) => a + b, 0) - 1) < 1e-9, `${s.id}/${name} freqs sum to 1`);
    check(row.evs[topFreq] === bestEv, `${s.id}/${name}: most frequent action is the highest-EV action`);
    row.freqs.forEach((f, i) => {
      if (f >= 0.25) check(bestEv - row.evs[i] <= tol, `${s.id}/${name}: ${s.actions[i]} played ${f * 100}% is within 0.25% pot of best`);
    });
  }
  // Every live combo maps to a defined table row.
  const dead = new Set(s.board.map(parseCard));
  for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) {
    if (dead.has(a) || dead.has(b)) continue;
    const st = spotStrategy(s, [a, b]);
    if (!st.freqs) { check(false, `${s.id}: bucket '${st.bucket}' has no table row`); }
    if (st.tip.includes("{")) check(false, `${s.id}/${st.bucket}: tip has an unfilled placeholder`);
  }
  for (let r = 0; r < 13; r++) for (let c = 0; c < 13; c++) {
    const cs = classStrategy(s, Math.min(r, c), Math.max(r, c), c > r);
    check(cs.combos > 0 || r === c, `${s.id}: class ${r},${c} has live combos`);
  }
}

// --- History stats: list is newest first.
{
  const e = (grade, evLoss = 0) => ({ grade, evLoss });
  const st = summarize([e("perfect"), e("perfect"), e("mistake", 3), e("perfect"), e("perfect"), e("perfect")]);
  check(st.n === 6 && st.best === 5, "summarize counts hands and best plays");
  check(st.streak === 2, `current streak counts newest best plays (got ${st.streak})`);
  check(st.maxStreak === 3, `longest streak (got ${st.maxStreak})`);
  check(st.loss === 3, "summarize totals EV lost");
  check(summarize([]).streak === 0 && summarize([]).n === 0, "empty history summarizes to zero");
  check(handKind(play("sb-bb-river", "4h", "4d").hand) === "Set", "44 on the river is in the Set family");
  check(handKind(play("btn-bb-srp", "Qh", "Jd").hand) === "Draw", "QJ gutshot with no pair is in the Draw family");
  const ok = { t: 1, spot: "sb-bb-river", grade: "perfect", hole: ["4h", "4d"], evLoss: 0, pct: 0 };
  check(validEntry(ok), "valid stored history entry is kept");
  check(!validEntry({ ...ok, spot: "nope" }) && !validEntry({ ...ok, hole: ["Zz", "4d"] }) && !validEntry({ ...ok, grade: "x" }), "malformed stored entries are dropped");
}

// --- Grader tiers mirror rust/crates/pokerktrainer-core/src/grader.rs.
check(gradeDecision(10, 10, 0.65, 100).code === "perfect", "grader perfect");
check(gradeDecision(9.2, 10, 0.1, 100).code === "good", "grader close");
check(gradeDecision(9.2, 10, 0.1, 100).label === "Close", "grader close label");
check(!SPOTS.some((s) => typeof s.strategy === "function"), "no rank-index strategy functions remain");
check(gradeDecision(7.5, 10, 0, 100).code === "inaccuracy", "grader inaccuracy");
check(gradeDecision(4, 10, 0, 100).code === "mistake", "grader mistake");
check(gradeDecision(0, 10, 0, 100).code === "blunder", "grader blunder");

console.log(`trainer logic: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
