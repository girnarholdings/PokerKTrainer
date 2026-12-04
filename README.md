# PokerKTrainer

**Practice Texas Hold'em poker hands with instant coaching.**

PokerKTrainer deals you real poker situations — flop bets, big pots, and tough river decisions — lets you pick **Check, Bet, Call, or Fold**, and immediately tells you whether your play was right and **why**.

👉 **[Practice in Your Browser Now ↗](https://girnarholdings.github.io/PokerKTrainer/)** (free, no install, no account)

---

## What You Can Do

1. **Practice Poker Hands** — Get dealt two hole cards on a real community board. See what hand you made (Top Pair, Flush Draw, Overpair, etc.), pick an action, and get a plain-English explanation plus optimal play frequencies.
2. **Starting Hand Chart (13×13)** — Click any starting hand (from `AA` to `72o`) to see how it should play in each scenario.
3. **Win Odds Calculator** — Enter any two hands (like `AsKs` vs `QhQd`) and an optional board to see each player's percentage chance to win the pot.
4. **Full Desktop Solver (Optional)** — Run PokerKTrainer locally to solve your own custom boards, stack sizes, and bet trees offline.

---

## Run Locally (Full Custom Solver)

If you want to study custom boards and ranges on your own computer:

**Prerequisites:** `g++` (C++20), `zlib` (`zlib1g-dev` on Debian/Ubuntu), Rust (`cargo`), and Python 3.10+.

```bash
git clone https://github.com/girnarholdings/PokerKTrainer.git
cd PokerKTrainer
./run.sh
```

This compiles the C++20 solver and Rust server, then opens the trainer at **`http://127.0.0.1:8765`**. Pass `--port 9000` (or `--help`) to customize the port or save directory.

---

## Keyboard Shortcuts

| Key | Action |
| :--- | :--- |
| `1` / `2` / `3` | Pick an action while practicing (or switch Strategy / Range / EV in the local solver) |
| `Space` / `Enter` | Deal the next hand |
| `⌘K` / `Ctrl+K` | Open Quick Jump palette |
| `⌘E` / `Ctrl+E` | Open Win Odds Calculator |
| `Esc` | Close active modal or sheet |

---

## Under the Hood (For Pros & Developers)

PokerKTrainer pairs a clean, zero-bundler web interface with a native solver stack:

- **Web Trainer (`site/`):** Pure HTML5, OKLCH CSS tokens, and vanilla ES modules — instant first paint, client-side 7-card evaluator, and Monte Carlo win-odds simulator.
- **Hardened Rust Gateway & Math Core (`rust/`):** Compiled with `#![forbid(unsafe_code)]` and zero external crate dependencies.
  - `pokerktrainer-server`: Binds strictly to `127.0.0.1`, supervises the solver backend, blocks path traversal, caps request bodies at 16 MiB, and injects security headers.
  - `pokerktrainer-core`: Bitmask 5/6/7-card hand evaluator, Pio range parser (`JJ+`, `ATs+`, `76s-54s:0.5`), multi-threaded exact/Monte Carlo equity engine, and EV-loss decision grader.
- **C++20 Discounted CFR Solver (`src/`):** Exact heads-up NLHE postflop and preflop solver (all 1,326 combos, suit isomorphism, regret pruning, node locking, aggregate reports, Metal/CUDA/OpenCL backends, and PioSOLVER UPI compatibility).

### Local Tests

```bash
# Rust tests (evaluator, range parser, equity, grader, security)
cd rust && cargo test

# C++20 solver & UPI integration tests
make test
```

### Benchmarks

Measured on a 32-core x86_64 Linux workstation (`cargo build --release`, `#![forbid(unsafe_code)]`):

| Workload | Mode | Evaluations | Wall Time |
| :--- | :--- | ---: | ---: |
| `AsKs` vs `QhQd` on `Qs 7s 2d` | Exact Flop Enumeration | 990 runouts | **0.46 ms** |
| `JJ+,ATs+,KQs` vs `22+,A2s+,KTs+,QTs+,JTs` on `Ks 9d 4c` | 32-Thread Monte Carlo | 120,000 evals | **1.87 ms** |

### Local Rust API Endpoints

| Endpoint | Method | Purpose |
| :--- | :--- | :--- |
| `/api/rust/health` | `GET` | Gateway status, CPU cores, uptime, and worker health |
| `/api/rust/equity` | `POST` | Parallel exact / Monte Carlo equity for `{ "hero", "villain", "board", "samples" }` |
| `/api/rust/validate-range` | `POST` | Validates Pio range syntax and returns combo counts |
| `/api/rust/grade` | `POST` | Grades a decision by EV loss relative to pot and frequency |

---

## Repository Layout

```text
PokerKTrainer/
├── site/             # Standalone browser trainer, hand chart & win-odds calculator (GitHub Pages)
├── viewer/           # Local web UI + Python UPI multiplexer & drill manager
├── rust/             # Zero-unsafe Rust HTTP gateway & parallel poker math library
├── src/              # C++20 Discounted CFR solver engine
├── flops/            # Canonical flop subsets (10 / 25 / 50 / 100 / 200 flops)
├── tests/            # Solver, UPI, range, evaluator, and packaging tests
└── run.sh            # One-command local build & launch script
```

## Attribution

The core C++20 solver engine, UPI protocol implementation, and flop subsets are derived from [`weston/OpenSolver`](https://github.com/weston/OpenSolver). The Rust gateway, parallel math core, plain-English poker trainer UX, and standalone browser app are original to **PokerKTrainer**.
