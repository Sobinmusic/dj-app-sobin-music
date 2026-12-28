#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RUST_DIR="$ROOT_DIR/rust-dsp"
OUT_DIR="$ROOT_DIR/web/public/wasm"

mkdir -p "$OUT_DIR"

cd "$RUST_DIR"
cargo build --target wasm32-unknown-unknown --release
wasm-bindgen --target web --out-dir "$OUT_DIR" --no-typescript \
  "$RUST_DIR/target/wasm32-unknown-unknown/release/dj_dsp.wasm"

echo "Wasm build complete -> $OUT_DIR"
