#!/bin/zsh
set -eu
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
url=http://127.0.0.1:4173/
if curl --silent --fail --max-time 2 "$url" | grep -q '<title>Chizu'; then
  open "$url"
  exit 0
fi
[[ -d node_modules ]] || pnpm install --frozen-lockfile
[[ -f dist/index.html ]] || pnpm build
exec pnpm exec vite preview --host 127.0.0.1 --port 4173 --strictPort --open
