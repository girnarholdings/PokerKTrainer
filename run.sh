#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

if [[ ! -x "$ROOT/solver" ]]; then
  echo "Building C++20 solver engine..."
  make -j"$(nproc)"
fi

if [[ ! -x "$ROOT/rust/target/release/pokerktrainer" ]]; then
  echo "Building hardened Rust gateway & equity engine..."
  (cd "$ROOT/rust" && cargo build --release)
fi

exec "$ROOT/rust/target/release/pokerktrainer" --root "$ROOT" "$@"
