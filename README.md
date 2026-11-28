<div align="center">
  <img src="site/icon-512.png" alt="PokerKTrainer emblem" width="96" height="96">
  <h1>PokerKTrainer</h1>
  <p><strong>GTO Poker Solver, Strategy Explorer &amp; Interactive Trainer</strong><br>
  Zero-<code>unsafe</code> Rust hardened gateway · Multi-threaded Rust equity core · C++20 Discounted CFR engine · Apple-crafted UI</p>

  <p>
    <a href="https://girnarholdings.github.io/PokerKTrainer/"><strong>Launch Live Web Trainer ↗</strong></a>
    &nbsp;·&nbsp;
    <a href="#how-it-works">How It Works</a>
    &nbsp;·&nbsp;
    <a href="#quick-start">Quick Start</a>
    &nbsp;·&nbsp;
    <a href="#benchmarks">Benchmarks</a>
    &nbsp;·&nbsp;
    <a href="#keyboard-shortcuts">Shortcuts</a>
  </p>

  <p>
    <img src="https://img.shields.io/badge/Rust-forbid(unsafe__code)-30c48d?style=flat-square&logo=rust&logoColor=white" alt="Rust forbid unsafe_code">
    <img src="https://img.shields.io/badge/Solver-C%2B%2B20%20DCFR-5e72ff?style=flat-square&logo=cplusplus&logoColor=white" alt="C++20 DCFR">
    <img src="https://img.shields.io/badge/Protocol-PioSOLVER%20UPI-f5a524?style=flat-square" alt="PioSOLVER UPI">
    <img src="https://img.shields.io/badge/Web%20Trainer-GitHub%20Pages-0a0b0e?style=flat-square&logo=github" alt="GitHub Pages">
  </p>
</div>

---

## Overview

**PokerKTrainer** is a heads-up No-Limit Texas Hold'em GTO solver and training suite built on top of [`weston/OpenSolver`](https://github.com/weston/OpenSolver)'s C++20 Discounted CFR engine, hardened with a memory-safe Rust gateway and parallel equity engine, and redesigned with fluid Apple-inspired craft.

- **Try it immediately in the browser:** [girnarholdings.github.io/PokerKTrainer](https://girnarholdings.github.io/PokerKTrainer/) — interactive GTO spot drills, 13×13 strategy matrix explorer, and client-side equity lab with zero installation.
- **Run the full local solver:** `./run.sh` builds and launches the hardened Rust gateway (`http://127.0.0.1:8765`) supervising the native C++20 postflop/preflop solver for custom ranges, bet trees, node locks, subgame re-solving, and aggregate flop reports.

---

## How It Works

PokerKTrainer is organized into three tightly integrated layers:

```mermaid
flowchart LR
    UI["Apple-Crafted Web UI\n(Obsidian Studio / Studio Paper)\n⌘K Palette · ⌘E Equity Lab · 13×13 Matrix"]
    RUST["Hardened Rust Gateway\n#![forbid(unsafe_code)]\n127.0.0.1 · Security Headers · Supervisor"]
    CORE["Rust Parallel Core\n32-Thread 7-Card Eval\nExact & MC Equity · Grader"]
    WORKER["Viewer Backend\nUPI Multiplexer · Drills\nLibrary · Job Queue"]
    CPP["C++20 DCFR Solver\nExact 1,326 Combos · Isomorphism\nRegret Pruning · GPU Backends"]

    UI <-->|"HTTP / SSE"| RUST
    RUST -->|"Native /api/rust/*"| CORE
    RUST <-->|"Loopback Proxy"| WORKER
    WORKER <-->|"UPI stdin/stdout"| CPP
```

### 1. C++20 Discounted CFR Solver Engine (`src/`)
- **Vector-form Discounted CFR (DCFR):** Solves exact heads-up NLHE postflop and preflop trees with zero card abstraction (all 1,326 hole-card combos and exact card removal).
- **Suit Isomorphism & Regret Pruning:** Collapses strategically equivalent turn/river suits on flop trees and skips zero-strategy subtrees between periodic revisits (~13% faster on deep trees).
- **Memory & Hardware Efficiency:** Optional 16-bit compressed strategy storage with stochastic rounding, nested work-stealing thread pool across runout cards, plus Metal / CUDA / OpenCL GPU backends.
- **PioSOLVER UPI Compatible:** Speaks the Universal Poker Interface (`show_node`, `calc_ev`, `lock_node`, `dump_tree`, etc.).

### 2. Zero-`unsafe` Rust Hardening & Parallel Math (`rust/`)
Compiled with `#![forbid(unsafe_code)]` and **zero external crate dependencies** for fast, auditable builds:
- **`pokerktrainer-server` (Gateway & Process Supervisor):**
  - Strictly binds to `127.0.0.1` by default and isolates runtime state to `.pokerktrainer/`.
  - Spawns, health-checks, auto-recovers, and cleanly tears down the internal viewer and solver worker processes (`--exit-with-parent`).
  - Rejects path-traversal attacks (`..`, `%2e%2e`, NUL bytes, control chars), enforces a 16 MiB request body cap, and injects hardened security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cross-Origin-Opener-Policy: same-origin`) on every static and proxied response.
- **`pokerktrainer-core` (Parallel Poker Math Library):**
  - **Bitmask 5/6/7-Card Evaluator (`eval.rs`):** Bit-packed comparable hand ranker covering Royal Flush through High Card.
  - **Range Parser (`range.rs`):** Parses standard Pio range syntax (`AA`, `JJ+`, `ATs+`, `76s-54s:0.5`, `AsKh`) with dead-card removal.
  - **Multi-Threaded Equity Engine (`equity.rs`):** Automatically uses exact parallel enumeration when remaining runouts are small, and parallel weighted Monte Carlo via `std::thread::scope` across all CPU cores otherwise.
  - **GTO Decision Grader (`grader.rs`):** Grades training decisions into `Best Move`, `Acceptable`, `Inaccuracy`, `Mistake`, and `Blunder` tiers by EV loss relative to pot and solver frequency.

### 3. Impeccable + Apple Design Frontend (`viewer/static/` & `site/`)
- **Obsidian Studio (Dark) & Studio Paper (Light):** High-contrast surfaces, translucent floating chrome (`backdrop-filter: blur(24px) saturate(180%)`), four-color precision deck, optical heading tracking, and tabular numerals (`tabular-nums`) across all EV, frequency, and equity readouts.
- **Fluid Navigation & Direct Manipulation:** Spring-animated sliding segmented navigation pill, instant pointer-down tactile feedback (`scale(0.97)`), non-blocking slide-over **Rust Equity Lab (`⌘E`)**, Spotlight-style **Command Palette (`⌘K`)**, and 1-click classic NLHE quick-start presets.
- **Accessible by Default:** Respects `prefers-reduced-motion`, `prefers-reduced-transparency`, and `prefers-contrast`.

---

## Quick Start

### Prerequisites
- `g++` (C++20) and `zlib` (`zlib1g-dev` on Ubuntu/Debian)
- Rust toolchain (`rustc` & `cargo`)
- Python 3.10+ (standard library only)

### Build & Run Locally

```bash
git clone https://github.com/girnarholdings/PokerKTrainer.git
cd PokerKTrainer
./run.sh
```

`./run.sh` automatically compiles the C++20 solver (`make`) and the hardened Rust gateway (`cargo build --release`), then starts PokerKTrainer on:

```text
http://127.0.0.1:8765
```

Pass `--port 9000` (or any flag supported by `pokerktrainer --help`) to customize the bind port or library directory.

### Run Tests

```bash
# Rust unit tests (cards, 7-card eval, ranges, exact & MC equity, grader, security)
cd rust && cargo test

# C++20 solver tests & UPI integration suite
make test
```

---

## Benchmarks

Measured on a 32-core x86_64 Linux workstation (`cargo build --release`, `#![forbid(unsafe_code)]`):

| Workload | Mode | Evaluations | Wall Time |
| --- | --- | ---: | ---: |
| `AsKs` vs `QhQd` on `Qs 7s 2d` | Exact Flop Enumeration | 990 runouts | **0.46 ms** |
| `JJ+,ATs+,KQs` vs `22+,A2s+,KTs+,QTs+,JTs` on `Ks 9d 4c` | 32-Thread Monte Carlo | 120,000 evals | **1.87 ms** |

---

## Native Rust API Endpoints

When running locally via `./run.sh`, the Rust gateway serves these endpoints directly with sub-millisecond overhead:

| Endpoint | Method | Description |
| --- | --- | --- |
| `/api/rust/health` | `GET` | Live Rust gateway telemetry (memory safety status, CPU cores, uptime, worker health) |
| `/api/rust/equity` | `POST` | Parallel exact / Monte Carlo equity for `{ "hero", "villain", "board", "samples" }` |
| `/api/rust/validate-range` | `POST` | Validates Pio range syntax and returns raw & weighted combo counts |
| `/api/rust/grade` | `POST` | Grades a training action by EV loss relative to pot and frequency |

All solver routes (`/api/status`, `/api/solve`, `/api/node`, `/api/drill/*`, `/api/jobs/*`, etc.) are transparently proxied to the supervised backend with security headers injected.

---

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `⌘K` / `Ctrl+K` | Open Command Palette (jump to views, load quick-start spots, toggle theme) |
| `⌘E` / `Ctrl+E` | Toggle Rust Equity Lab slide-over sheet |
| `1` / `2` / `3` | Switch Strategy / Range / EV mode (or pick actions in Web Trainer) |
| `O` / `I` | Toggle OOP / IP player view |
| `Esc` | Close active palette, sheet, or popover |

---

## Repository Layout

```text
PokerKTrainer/
├── rust/
│   └── crates/
│       ├── pokerktrainer-core/     # Zero-unsafe evaluator, range parser, parallel equity, grader, security
│       └── pokerktrainer-server/   # Hardened HTTP/1.1 gateway, static server & worker supervisor
├── src/                            # C++20 Discounted CFR solver engine + Metal/CUDA/OpenCL backends
├── viewer/                         # Supervised viewer backend + Apple/Impeccable local UI
├── site/                           # Standalone GitHub Pages GTO Web Trainer & Equity Lab (with SEO/favicons)
├── flops/                          # Canonical flop subsets (10 / 25 / 50 / 100 / 200 flops)
├── tests/                          # Solver, UPI, range, evaluator, and packaging test suites
└── run.sh                          # One-command build & launch script
```

---

## Attribution

Core C++20 solver engine, UPI protocol implementation, and flop subsets are derived from [`weston/OpenSolver`](https://github.com/weston/OpenSolver). Rust hardening, parallel equity core, Apple/Impeccable UI redesign, and the standalone GitHub Pages trainer are original to **PokerKTrainer**.
