#!/usr/bin/env bash
# #137 (copied from Math Gym #97) After a new version of a web-app deployment: wait until the web app SERVES that build, then run the Sheet update
# (?update=1) and clear the question cache (?flush=1) on it. Used by .github/workflows/deploy.yml; runnable by hand.
#   DEPLOY_ID=<deployment id> WANT=<7-char commit> [WAIT_MAX=180] [SKIP_UPDATE=1] bash tools/after_deploy.sh
# Why: right after `clasp create-deployment` the old version can still answer for a while (SML #130: ?update=1 answered from the old code; the Sheet update had to be run by hand).
set -u
BASE="${BASE_URL:-https://script.google.com/macros/s/${DEPLOY_ID:?DEPLOY_ID missing}/exec}"   # BASE_URL: tests only
RS="${RETRY_SLEEP:-20}"   # tests only
WANT="${WANT:?WANT (7-char commit) missing}"; WANT="${WANT:0:7}"
WAIT_MAX="${WAIT_MAX:-180}"
get() { curl -sSL --max-time "${2:-60}" "$BASE?$1" 2>/dev/null | head -c 400 || true; }
short() { printf '%s' "$1" | tr '\n' ' ' | cut -c1-140; }

# 1. wait for the build (back-off 5 → 10 → 20 → 30 s, at most WAIT_MAX s)
end=$((SECONDS + WAIT_MAX)); d=5; ok=""
while :; do
  R="$(get build=1 60)"
  case "$R" in "SAT Math Lib build: $WANT"*) ok=1; echo "→ $R (after $((SECONDS)) s)"; break ;; esac
  [ $SECONDS -ge $end ] && break
  echo "→ not yet: $(short "$R" | cut -c1-60) · again in ${d} s"; sleep "$d"; d=$(( d * 2 > 30 ? 30 : d * 2 ))
done
if [ -z "$ok" ]; then
  echo "::error::The web app still serves another build after ${WAIT_MAX} s (wanted $WANT, last answer: $(short "$R" | cut -c1-80)). Nothing was updated: open <web app>?build=1, then ?update=1 and ?flush=1 by hand once it says $WANT."
  exit 1
fi

# 2. Sheet update on that build. #116 (BRAIN §5, #111): an answer from an OLD build (even "FAILED") = that old version ran
#    the update → wait 20 s and call again (at most 5 more times), then fail loudly.
if [ -z "${SKIP_UPDATE:-}" ]; then
  done_ok=""; old=0
  for i in 1 2 3 4 5 6 7 8; do
    R="$(get update=1 330)"; echo "→ $(short "$R")"
    B="$(printf '%s' "$R" | sed -n 's/.*· build \([0-9a-f]\{7\}\).*/\1/p' | head -1)"
    if [ -n "$B" ] && [ "$B" != "$WANT" ]; then
      old=$((old + 1))
      if [ $old -gt 5 ]; then echo "::error::?update=1 kept answering from the old build $B (wanted $WANT) after 5 retries. Open <web app>?update=1 by hand until it says build $WANT."; exit 1; fi
      echo "  (answered by the old build $B — again in ${RS} s, retry $old of 5)"; sleep "$RS"; continue
    fi
    case "$R" in
      "SAT Math Lib update: FAILED"*) echo "::error::Sheet update failed on build $WANT: open the Apps Script editor → Executions to see which step"; exit 1 ;;
      "SAT Math Lib update: busy"*) sleep 30 ;;
      "SAT Math Lib update: "*"· build $WANT"*) done_ok=1; break ;;
      "SAT Math Lib update: "*) echo "  (no build in the answer — waiting)"; sleep 20 ;;
      *) echo "::warning::No answer from the web app. If it says authorization is required: Minh opens the Apps Script editor, runs updateAfterNewVersion once and presses Allow"; sleep 20 ;;
    esac
  done
  [ -n "$done_ok" ] || { echo "::error::?update=1 never answered from build $WANT"; exit 1; }
fi

# 3. clear the question cache on that build
for i in 1 2 3; do
  R="$(get flush=1 120)"; echo "→ $(short "$R")"
  case "$R" in *"flushed · build $WANT"*) exit 0 ;; *"wait 10 s"*|*"· build "*) sleep 12 ;; *) sleep 10 ;; esac
done
echo "::warning::?flush=1 did not answer 'flushed · build $WANT' — open <web app>?flush=1 by hand"
exit 0
