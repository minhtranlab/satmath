#!/usr/bin/env bash
# Every suite that runs on made-up fixtures (= what the GitHub Action runs before deploying). Stops at the first failure.
set -euo pipefail
cd "$(dirname "$0")"
bash setup.sh
run() { echo "::group::$*"; env "$@"; echo "::endgroup::"; }
run node no_leak_test.js      # repo holds no question data / keys / secrets
run node spr_test.js          # grid-in grading rules
run node set_test.js          # Sheet update, library loader, login, home, set, whitelist, figures, submit, result, review, teacher
run node practice_test.js     # adaptive selection + Levels, fix tries, Review, Ask teacher, short codes
run node teacher_test.js      # teacher page: students + codes, classes, assignments, What to go over order, tags → Review, asks, profile
run node mixed_test.js        # Mixed Practice, new students start Easy, codes teacher-only
run node placement_test.js    # placement: routing = routing.py (718 paths), schedule sim (8–24), Settings, server flow, retake B
run node profile_test.js      # Skill_Profile: no-Easy / no-Hard skills, rare skills (5 only), Mixed weights over 1,000 items, builder notes
run node sync_test.js         # a rebuilt batch reaches the Sheet (fixed key, version B, dropped item); Minh's own edits stay
run node e2e_test.js          # browser: sign in → home → start 5 → answer → submit → result → review; wrong code; no key in payloads
run node e2e_teacher_test.js  # browser: teacher page from sign-in to profile
run node e2e_placement_test.js # browser: assign placement → one question at a time → result → teacher report
run node site_test.js         # GitHub Pages wrapper: only the app link, noindex; laptop + phone student and teacher sign-in
run node calc_test.js         # browser: calculator panel on laptop + phone (drag, resize, expand, close, window resize)
run node speed_test.js        # speed: tab snapshots (write / hand edit / race), write queue (order, retry, rollback, no loss), < 0.3 s clicks, archive
run node nav_test.js          # Back / Backspace / Exit, home order, placement one key at a time + instant next, Fix instant, result 2×2, assign from profile
run node fix47_test.js        # Reference sheet in every set kind + viewer; default 5; unfinished set → Continue / "Start a new set instead" (abandoned)
run node pace48_test.js       # time to the final answer (revisit / change / blank), pace + placement bands from it; leave-window log (practice silent, placement note, ⚠)
run node goover50_test.js    # #50 go over on the test screen (key only on Show answer), level boxes → Item_Overrides read everywhere, Undo, iPad
run node goover62_test.js    # #62 teacher tools: Notes pad (MathQuill, copy rich + plain), pen on the question (4 colours, gone on the next question), instant Show answer
run node goover66_test.js    # #66 the time next to every R / S badge (Result, Sets, What to go over, Grid, Details), go-over data in memory
run node goover68_test.js    # #68 mistake type in the go-over top bar (one student / class popover, keys 1–7), a tag resolves the Ask, Notes open in math
run node myskills70_test.js  # My skills v3 (#68 D, #69, #70): position + Placement baseline, gains, focus, lists, Practice, top bar, History, teacher view, masked codes
run node clean70_test.js     # #70 no narrator text, light only, set time = Σ (time − away) with a 20-min cap
run node minor71_test.js     # #71 sign-in, equal map blocks, Recommended = Focus, Assignment tab (edit / cancel / delete), Ask backfill
run node logo73_test.js      # #73 the new logo: site favicons, web app favicon, header marks, sign-in mark
run node qk74_test.js        # #74 QK re-rating → Item_Overrides on a copy: teacher rows kept, Placement skipped, picker/builder read it, idempotent
run node qk98_test.js        # #98 several level files in one update step (QK98 → QK93h), each once, later file wins, one row per qid
run node refresh97_test.js    # #97 teacher Refresh (student + class view, fresh read, tab/scroll kept) + logo = home, no "Classes" link
run node module101_test.js   # #101 real-test module: builder = #102 blueprint (levels, grid-ins, domains, caps, forms), unseen + no CB practice-test item, substitutions logged, score + routes, full test flow, teacher views, Levels
run node module104_test.js   # #104 a module = the same report as any assignment (+ score on top): blocks, slow / rush per cell, teacher times, Fix / Ask / go-over / tags across both modules, My mistakes
run node e2e_module_test.js  # #101 browser: assign Full → Module 1 timed → Module 2 starts by itself (harder) → range + domains + Go over → teacher; phone: time runs out → submitted
run node ipad107_test.js     # #107 iPad: Apple Pencil draws at once (no selection / toolbar), a finger scrolls; "✋ Finger draws" switch (kept per device); divider: 32 px finger target, 25–75 %
run node pen108_test.js      # #108 pen over both panes (stroke = its pane, scrolls with it, stays on divider drag, eraser / Undo) + Select: loop, drag inside the pane, Delete, Undo (mouse, Pencil, finger with the switch)
run node spr108_test.js      # #108 grid-in by the official SAT entry rules (TZ spr52 cases), Show answer = typeable forms, browser = server grader, box + directions, Gridin_Keys + Gridin_Regrade (dry run / apply)
run node pen109_test.js      # #109 pen bar: 4 pens + 3 highlighters at the right end, tools left, ≥ 32 px, highlighters see-through + under the ink, default Blue
run node asks109_test.js     # #109 Asked: filter by class / student (client side), top bar keeps the total, Resolve / Go over, kept for the session
run node site109_test.js     # #109 Pages wrapper: manifest (standalone, white, icons), Apple tags, safe areas
run node go111_test.js       # #111 empty level boxes, Finger draws off by default, blank paper in Go over, Resolve in the go-over bar + Undo, Asked row stays + Undo, Gone over group (+ back up, 30 days)
run node pwt110_test.js      # #110 Practice with teacher: start / end, scope + level, Practice rule, Assign next, Live on Refresh (cache), keys, e2e teacher + student
run node pwt112_test.js      # #112 right before Next, no MCQ lock, first-try-only credit, Up next edit / Swap
run node pwt114_test.js      # #114 (+#115 Skipped line, no Fix in the summary) folds (remembered), no student polling (0 calls idle), Show answer teacher-only, Skip key problem (Asked, no credit), encoded key back (instant Check), End → summary at the next action
run node pwt117_test.js      # #117 Live race fix: Refresh never writes (the #116 race), cell-level writes, flush before every lock release, stale Check/Next told + current question, Details never covers the strip, "Q<n> · updated" + red error line, e2e 8 questions with Refresh after every step
run node pwt118_test.js      # #118 Present (shared screen: no key before Show answer, the student's view, ink kept on a same-question Refresh) + Control (phone: status, key, Up next, level boxes, Skip, End, Open Present after sign-in), each Refresh on its own and read-only; LOW teacher writes under the lock
run node progress120_test.js  # #120 My progress: one thin line per level across an empty week, big dots with a white ring (side by side when equal), grid / labels / tooltips kept, same chart on the teacher's student page
run node myskills121_test.js  # #121 home Focus now (+ Practice 5); My skills order progress → gains → why → mistakes pie (panel, See these questions) → map; teacher page progress + pie side by side, no Focus now, sets last; phone no sideways scroll
run node pwt125_test.js      # #125 Practice with teacher: the student's ABC cross-out on every try (own cross-outs kept, tried marked), Present shows them without ABC; normal Fix unchanged (fix47)
run node pwt123_test.js      # #123 Practice with teacher: seamless Next — prefetch the next question's content (no key, read-only, once per question, images preloaded), Next shows it at once, Check waits ("Check …") for the encoded key; teacher change → swap (+ note), End / Skip / stale: the server wins; no polling
run node pen124_test.js      # #124 pen bar = icons (set A): one Pen button on ⇄ off (bar stays open), a colour / width / Eraser / Select turns the pen on, Redo (per question, cleared by a new stroke), order + aria-labels, active state; same bar in Go over, Present, student session
run node pwt126_test.js      # #126 Present / Control faster + roomier: key preloaded hidden (Show answer at once), teacher prefetch of the next question + slim Refresh (server wins), Present zoom A−/A+ with the ink kept in place, grid-in directions fold left, Present one bar less
run node cache127_test.js    # #127 save speed (from Math Gym #77): fixed snapshot keys (no pile-up), one putAll of tokens + one of snapshots at the lock release, written tab read from the Sheet, writer's fresh copy = next snapshot, transient retry
run node snap127_test.js     # #127 Snapshot PNG (go-over, Present, student session; no key unless shown; ink in) + tap-to-zoom figures (icon above the pen layer)
run node save128_test.js     # #128 safe save on slow networks (Math Gym #77 + v0.18): numbered tries ("dup" writes nothing; pwtCheck + checkTry), quiet retries 1.5/4/8/15/30 s with "Saving… (slow connection)", saves chained, the teacher's view of the pick survives a cache wipe (script properties)
run node ui128_test.js       # #128 highlighter one even stroke (off-screen, one blend per stroke), Control two columns ≥ 900 px (phone one column), Snapshot on Practice + Fix (not Placement / timed modules)
run node fix129_test.js      # #129 zoom pen offset (split panes inside the CSS zoom: stroke under the pointer 80–200 %, scrolled pane), time = on screen − away (only inside visits), every open Ask in What to go over, "A" badge, ONE Checked ✓ per question per student (Ask auto-resolved, Undo), dates + newest first, "Practice" spelling
run node pwt130_test.js      # #130 Present auto-refresh (Manual/1/3/5 min, current question + visible tab only), Back / Forward / Current (earlier questions as answered, ink per question), slow-right (> 2 × norm) counts nothing + "Right (slow — not counted)"
run node pen132_test.js      # #132 iPad pen lag: ≤ 1 repaint per frame (only the live stroke's area), base layer not redrawn while drawing (pen added, highlighter rebuilds once), even highlighter, undo / redo / eraser / lasso, canvas cap ≤ 16 M px
run node pool135_test.js       # #135 ?pool=1: served-pool counts only (hold, overrides, batch live), no qid / key
run node goal136_test.js       # #136 Daily goal (server): Asia/Saigon periods, owed + 3× cap, half-done set closes, size fixed, Pause / Edit / Stop next period, picker (Recommended / Choose, ramp, Skill_Profile), no key
run node goal136_e2e_test.js   # #136 Daily goal (browser): phone card 5 → 7 owed → 15 cap → Done ✓, teacher builder, Assignment row, line + strip → Result
run node build137_test.js      # #137 (MSB #97) ?build=1, ?update=1 / ?flush=1 name the build; tools/after_deploy.sh waits for its own build
run node cards137_test.js      # #137 teacher-home cards, hidden test students in every list, Rushed rule on read, whole-answer cache
run node cards137_e2e_test.js  # #137 browser: cards laptop + iPad, Show test students (home + Assign), student ↻ Home / My skills
run node pwt138_test.js        # #138 Practice with teacher (Math Gym): session length k / N, End = finish the open question, shown peek held + plan stamp, Perf_Log, Present ⇄ Control, board + ⚑ Mark
run node t139_family_test.js   # #139 no two of one family (twin_group + A/B) in 1 000+ simulated sets of every picker; subskill2 counts in that pool once
run node t139_e2e_test.js      # #139 helper tools (note once, counts, ⚠ teacher only), one place at a time (Use here), maths keypad on touch only
run node book106_test.js     # #106 book chapter homework: lists → Book_Chapters / Book_Homework, Basic / Advanced / Full (same for all, book order, capped) or By level (per student, unseen, own level + stretch), whole class, result, Book chapters view
echo "ALL SUITES PASSED"
