#!/usr/bin/env bash
set -euo pipefail

old="${OLD_URL:-http://localhost:3001}"
new="${NEW_URL:-http://localhost:3000}"
runs="${RUNS:-5}"
seconds="${SECONDS_PER_RUN:-6}"
path="/api/dashboard"

etag_of() {
  curl -s -D - -o /dev/null -H 'Accept-Encoding: identity' "$1$path" | tr -d '\r' | awk -F': ' 'tolower($1)=="etag"{print $2}'
}

load() {
  local side="$1" url="$2" scenario="$3" run="$4"
  shift 4
  pnpm dlx autocannon@8 -c 50 -d "$seconds" -j "$@" "$url$path" 2>/dev/null |
    node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const r=JSON.parse(s);console.log(JSON.stringify({scenario:'$scenario',side:'$side',run:$run,rps:Math.round(r.requests.average),p50:r.latency.p50,p99:r.latency.p99,non2xx:r.non2xx,errors:r.errors,timeouts:r.timeouts,status:r.statusCodeStats,bytesPerReq:Math.round(r.throughput.total/Math.max(r.requests.total,1))}))})"
}

old_etag="$(etag_of "$old")"
new_etag="$(etag_of "$new")"

for url in "$old" "$new"; do
  pnpm dlx autocannon@8 -c 50 -d 2 "$url$path" >/dev/null 2>&1
done

for run in $(seq 1 "$runs"); do
  load old "$old" identity "$run"
  load new "$new" identity "$run"
  load old "$old" brotli "$run" -H 'Accept-Encoding=br'
  load new "$new" brotli "$run" -H 'Accept-Encoding=br'
  load old "$old" revalidate "$run" -H "If-None-Match=$old_etag"
  load new "$new" revalidate "$run" -H "If-None-Match=$new_etag" -H 'Accept-Encoding=identity'
done
