#!/bin/sh
set -eu
cd "$(dirname "$0")"

# Avoid embedding a developer's absolute Cargo cache path in panic locations.
cache=$(cd "${CARGO_HOME:-$HOME/.cargo}" && pwd -P)
export CARGO_ENCODED_RUSTFLAGS="--remap-path-prefix=$cache=cargo"
cargo build --locked --release --target-dir target --target wasm32-unknown-unknown
wasm-bindgen --target web --omit-default-module-path --remove-name-section \
  --remove-producers-section --out-dir pkg target/wasm32-unknown-unknown/release/chizu_spatial.wasm
