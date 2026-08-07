#!/usr/bin/env bash
# One-command setup + simulation, meant for typing on a phone.
#
#   bash run.sh          simulate only (safe, never sends)
#   bash run.sh --send   simulate, then send if clean
#
# Prompts for the RPC URL and burner key, writes them to gitignored files,
# and never echoes the key to the screen.

set -euo pipefail
cd "$(dirname "$0")"

echo "=== Bulltoshi bag withdrawal ==="
echo

if [ ! -f .env ]; then
  read -rp "RPC URL: " rpc
  printf 'RPC_URL=%s\n' "$rpc" > .env
  echo "saved to .env (gitignored)"
else
  echo "using existing .env"
fi

if [ ! -f .burner.json ]; then
  echo
  echo "Burner secret key — JSON array or base58. Input is hidden."
  read -rsp "key: " key
  echo
  printf '%s\n' "$key" > .burner.json
  chmod 600 .burner.json
  echo "saved to .burner.json (gitignored, chmod 600)"
else
  echo "using existing .burner.json"
fi

if [ ! -d node_modules ]; then
  echo
  echo "installing deps (takes a minute)..."
  npm install --silent
fi

echo
node withdraw.mjs "$@" 2>&1 | tee sim-output.txt
echo
echo "=== saved to sim-output.txt — paste that to Claude ==="
