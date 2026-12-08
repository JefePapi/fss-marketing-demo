# BACKLOG

## 1. Clickable "one request + rolling calendar" prototype — BUILT, waiting for tester

Opened 2026-11-17, before any code.

**Goal:** static demo proving four things: one request typed once, fan-out to per-team
lanes under one number, a rolling 12-month calendar that fills itself, and a
spreadsheet export (16 familiar headers) plus a read-only link for a Teams tab.

**Premise check:** the site folder was empty at the start; no earlier prototype to reuse.

**Decisions used (the plan's recommended options; none answered on the owner's behalf):**
- Form layout: four short steps at every width.
- Export: the 16 headers, plus STATUS, TYPE and REQUEST # at the far right.
- Lead-time note: 60 calendar days, labeled as a sample rule.

**Not done in this item (needs the owner's OK in the task text):** creating the public
repo, pushing, merging to main, switching on Pages.

**Close-out note (2026-11-17):** built in one pass. Results, skipped items and the
security checklist are in README.md ("Build record"). Not yet seen in a real browser
by the builder: no server was allowed in the build task, so the tester's by-hand
list (README) is the first real-browser check.

## 2. Liquid-glass polish and military event times — COMPLETE (browser check pending)

Opened 2026-11-17 before implementation; authorized by the owner's polish brief.
Premise: main b04e01a already has atmosphere, glass and motion controls, but reading
surfaces are 95–100% white and event times use AM/PM. Baseline: all 3 test files pass.
Local history and supplied screenshots reviewed; no configured live deployment to inspect.
Scope: CSS material pass, inline favicon, calendar/staff event time display and test docs.
No servers, commits, pushes or deployment. Branch creation blocked by read-only .git;
changes remain in the working tree on main without changing its commit.

**Close-out (2026-11-17):** implemented the authorized polish. Main b04e01a baseline:
3 test files pass / 0 fail; final: 3 pass / 0 fail, including new military-time coverage.
All 15 JS syntax checks and diff whitespace checks pass. CSP and stable hooks unchanged;
favicon SVG parses. Security checklist: 11 PASS, 0 FAIL, 0 N/A (README polish record).
No commit created; no server, push or deploy. Browser appearance/AA verification pending.
JS + CSS 124,076 bytes (+1,711 from baseline); pre-existing size overage parked below.

## 3. Parity pass — IMPLEMENTED, browser validation pending

Opened 2026-11-17 before implementation. Authorized scope: docs/PARITY.md covered and demo-stub rows, browser tests and documentation. Premise: local main 0b90329 has the base flows but lacks the listed parity gaps; supplied test tooling is already installed. Production inspection excluded by the task no-network rule. No commits, pushes or deployments. Baseline: 3 unit test files, 0 failures.

**Close-out (2026-11-17):** implemented the requested requester/staff parity features and simulated email triggers. Added exactly 78 browser row tests (156 cases at the two existing widths), an inventory-title guard, and pure report/action/model tests. Inventory rows untouched; R12 title says 13 choices while task-approved demo scope is about 8 (implemented 8). Existing 36-seed counts unchanged, with relative overdue/due-soon dates and priorities added.

Validation: baseline main 0b90329 = 3 unit test files passing / 0 failing; final = 5 passing / 0 failing, including all original files. Site JS syntax checks, test discovery and diff whitespace checks pass. Offline dependency audit: 0 reported vulnerabilities, no install or network. README security checklist: 12 PASS, 0 FAIL, 0 N/A for source/offline checks. Browser execution attempted, but the sandbox blocked the local server socket (PermissionError); UI/visual verification and independent tester verdict remain pending. JS + CSS: 155,256 bytes, below the approved 200,000-byte limit. No commit created; no push, merge or deploy. Changes remain local on main 0b90329 per the explicit no-commits task instruction.

## 4. Desktop speed fix and Sunday-first calendar — IMPLEMENTED, browser/FPS validation pending

Opened 2026-11-17 before implementation. Authorized scope: static atmosphere,
gradient glass surfaces, off-screen containment, Sunday–Saturday month cells,
regression tests and documentation. Premise: source confirms animated blurred
blobs, large backdrop blurs and Monday-first grid without trailing dates.
Local baseline: 5 unit test files pass, 0 fail. Git/history and production reads
excluded by the owner's explicit no-git/no-network instruction. No packages,
commits, merge or deployment authorized.

**Close-out (2026-11-17):** static multi-gradient atmosphere; gradient glass/tray
surfaces without backdrop blur; transform/opacity-only transitions; off-screen
content containment with print override. Complete Sunday–Saturday month grids,
pure monthCells helper, unit coverage and two new browser regression tests.
README includes hooks, native-picker limit, performance record and security checklist.
Baseline 5 unit files pass/0 fail; final 6 pass/0 fail. All 20 site JS syntax
checks pass; browser discovery 160 cases, existing parity inventory unchanged.
Both browser commands attempted: sandbox socket PermissionError prevents server
startup. Visual review, independent tester and 55+ fps idle/scroll measurements
remain pending. Offline audit: 0 reported vulnerabilities. Security: 12 PASS,
0 FAIL, 0 N/A (source/offline scope). JS + CSS 155,829 bytes, below 200,000.
No git/network use, commit, push, merge or deployment.

## 5. Activities, managers, hours and change notices — IMPLEMENTED, browser validation pending

Opened 2026-11-17 before implementation. Build PLAN-HOURS.md sections 1–13;
owner selected warn-and-send and working-tree-only edits, no branch/commit/push.
Premise: source and history at main 33c7775 confirm fixed facilities and no hours,
manager role, activity editors, notices or global mail log. Production read omitted
under the repository no-network rule. Measured baseline: 6 unit files pass, 0 fail;
recorded browser baseline: 156 parity + 4 regression cases. Preserve version 1,
CSP, export headers, parity inventory and desktop performance constraints.

**Close-out (2026-11-17):** PLAN-HOURS sections 1–9 implemented: additive version-1
activities, Sunday-first hours/closures/specials, manager roles, five editors,
marketing administration, change history, notifications and global demo email log;
request form warn-and-send, staff activity card and calendar hours. Sections 10–13:
23 unit/storage cases and 27 browser scenarios added, documentation and written
12 PASS / 0 FAIL / 0 N/A security checklist in README. No feature cuts needed.
Baseline main 33c7775: 6 unit files pass / 0 fail; final: 7 pass / 0 fail.
All 23 site JS syntax checks and source/whitespace checks pass. Discovery: 214
browser cases (original 160 + 54 new). Full browser command attempted; socket
PermissionError blocks the server, so no browser pass or independent tester
verdict is claimed. Offline render smoke passes; offline audit: 0 vulnerabilities.
Final JS+CSS: **187,540 bytes** (`wc -c js/*.js js/views/*.js css/app.css`),
below both the plan 195,000-byte hard stop and owner 200,000-byte limit. No branch, commit, push, merge or
deployment; edits remain on main 33c7775 in the working tree as requested.

## 6. Staff desktop wheel scrolling — IMPLEMENTED, browser/FPS validation pending

Premise: card and button lifts activate during wheel scrolling. No staff view
has a scroll or resize listener. Live measurements supplied by the owner.

Follow-up: preserve clicks and taps during scrolling, suppress only hover lifts,
and update the browser regression.

**Close-out:** The passive listener sets the scroll class until 150 ms after
the last scroll event. On hover-capable devices the class pauses transform-only
hover lifts and keeps buttons and cards clickable. The updated desktop regression
checks the class, pointer events, hover transforms and stable shadows. All eight
unit files and JS syntax checks pass. Playwright could not start its local server.
See README.md for the security and validation record.

## 7. Areas inside each activity — IMPLEMENTED, browser validation pending

Premise: activities have hours and edit history, but no areas or request area
selection. Reuse the version-1 store, hours editor and role checks.

**Close-out:** Added seeded version-1 areas, shared hours editing with demo
role checks and audit history, optional request selection with warn-and-send,
and area names in request details and existing export location fields.
Eight unit files pass, compared with seven before the changes, with zero
failures. All 23 site JS files pass syntax checks. Playwright discovers 224
cases, including one desktop-only test skipped by the phone project, but
server socket creation is blocked. JS + CSS is **196,467 bytes**. Security
checklist in README.md: 12 PASS, 0 FAIL, 0 N/A. Working tree only.

**Draft follow-up:** Restored route-based activity draft cleanup and included
the Areas add and edit routes. The shared editor already initializes a fresh
draft when the activity, section or area changes. That key makes a blanket
reset on path changes unnecessary for Areas. Sheets still close on path changes.

## 8. Firefox-only scroll fallback — IMPLEMENTED, Chromium and FPS validation pending

Opened 2026-11-18 before implementation. CSS still paints rounded shadows
and the clipped rear lens. The supplied Firefox measurements support removing
both. Local baseline: eight unit files pass and Playwright lists 224 cases.
Git history and live reads are outside the no-git and no-network task scope.

**Close-out:** Added the Firefox-only shadow reset, disabled the rear lens,
and preserved state markers with borders and outlines. All eight unit files
and 23 site JS syntax checks pass. Playwright lists 232 cases, including six
Firefox cases that passed with local files served through request interception.
Sandbox restrictions block the parity server and Chromium launch. Post-change
FPS remains unmeasured. JS + CSS: 197,882 bytes. Security checklist in README:
12 PASS, 0 FAIL, 0 N/A. Working tree only.

## 9. Show area hours to everyone browsing activities — IMPLEMENTED, browser validation pending

Premise: the list only counts areas for managers and detail hides hours in
collapsed panels. Local baseline: eight unit files pass. The task excludes
git history and production reads.

**Close-out:** Activity cards show area counts, today's hours and exceptions
starting within 14 days. Detail cards show the full week, exceptions within
60 days and sample contact details where available. All eight unit files pass
with zero failures, matching the local baseline. All 23 site JS files and the
updated spec pass syntax checks. An offline visitor DOM check passed.
Playwright discovers 234 tests, including both new visitor cases. The sandbox
blocks the parity server, so the browser and phone width checks are pending.
JS + CSS is **198,977 bytes**. README security checklist has 12 PASS, 0 FAIL,
0 N/A. Working tree only.

## 10. Five selectable designs — implemented locally, Chromium verification pending

Opened 2026-11-18, approved by Joseph at 13:52. The d13f453 shell loads one
stylesheet and has no design control. Port the three reference designs onto
the current routes, add the warm-paper variant and preserve #8 and #9.
The local baseline passes all eight unit files. Local branch only.

**Close-out, 18 Nov.** Home has five design previews and the sticky banner
switches designs on every route. The choice persists and can be shared before
the hash. Scoped assets retain the reference artwork, #8 Firefox treatment
and #9 public area schedules. Largest initial code payload is **218,269
bytes** against the documented **220,000-byte** budget. All 67 unit tests
passed versus 64 on d13f453. Each design passed 224 applicable Firefox
behavior cases across desktop and phone. All 25 final 1920px Firefox scroll
measurements met 55 fps. Security review was 12 PASS, 0 FAIL and 0 N/A.
Changes remain uncommitted on theme-switcher. The sandbox blocked Chromium
and local server binding. See [SWITCHER-NOTES.md](SWITCHER-NOTES.md) for
the per-route measurements, intermediate outlier and outstanding checks.

## 11. Staff Queue layout across five designs — complete locally

Opened 18 Nov at Joseph’s request. The supplied live Firefox reproduction and
the Current stylesheet on theme-switcher confirm that the toolbar, tabs and
fields lose their layout wrappers. Fix these groups and card chips, inspect
the related staff routes and verify desktop and phone layouts across designs.

**Close-out, 18 Nov.** All five designs passed the Queue layout regression at
390, 900, 1024, 1280 and 1920 px. Reviewed 20 Queue screenshots and five phone
card screenshots, plus the eight requested staff routes. The unit suite passed
67/67. Firefox passed 225 behavior cases per theme and 41 switcher and
Firefox-specific cases. Largest initial payload was 219,045 of 220,000 bytes.
Security checklist totals were 12 PASS, 0 FAIL and 0 N/A. See the
[layout notes and screenshots](SWITCHER-NOTES.md#backlog-11--staff-queue-layout).
The sandbox blocked the configured parity server and Chromium launch.
Local working tree only, based on `d13f453`, alongside uncommitted #10.

## 12. Feedback and suggestions — implemented and verified in Firefox

Opened 18 Nov at Joseph’s request. At `270879e` the shared shell has no feedback
control, store or staff inbox. Add browser-local submissions across all five
designs, with a Marketing review queue and on-demand assets. Joseph’s 16:24 update adds
a user-clicked, prefilled public GitHub issue and a disabled future relay adapter.

**Close-out, 18 Nov.** All pages offer browser-local feedback with optional
public GitHub issue drafts. Marketing can review, filter, copy, export and
manage entries from the Queue. Reset clears the inbox. The repository owner
creates the GitHub label.

All 72 unit cases passed versus 67 on the base commit. Each of the five
designs passed 242 applicable Firefox cases, plus 41 design and Firefox
checks across the suite. All 15 scroll measurements reached 59–60 FPS.
The largest initial payload is 219,491 / 220,000 bytes, with 12,411 bytes
of feedback code and CSS loaded on demand. Security checklist totals were
12 PASS, 0 FAIL and 0 N/A. Chromium remains pending because its launch and
the configured local server were blocked here. The local branch is based on
`270879e` with an uncommitted working tree and a read-only git directory.
[Measurements, tests and screenshots](docs/FEEDBACK-NOTES.md).

## 13. Send feedback to the shared relay — implemented and verified in Firefox

Opened 18 Nov. Joseph chose the Cloudflare relay at 17:54. At `56ccbaf`
(`origin/main`) the form saves locally and the relay adapter is empty.
Wire the deployed Worker to the form and Marketing inbox, keeping the local
copy first. The owner reports the Worker is awaiting secrets (503).

**Close-out, 18 Nov.** Browser-first saving, delivery status, explicit
staff retry and conditional Turnstile are implemented on `relay` at base
`56ccbaf`. The deployed Worker source matches the supplied copy. Setup
requires the public widget key and two Worker secrets.

All 74 site unit cases and 9 Worker cases passed. Firefox passed 297
browser cases per design, with zero new failures against #12. All 15
scroll cases reached 58.5–60.0 FPS. Largest initial design
219,528 / 220,000 bytes. Security checklist 12 PASS, 0 FAIL, 0 N/A
(offline audit). The sandbox blocked the stock parity server and live DNS.
The work is local and uncommitted because `.git` is read-only.
[Tests, limitations and measurements](docs/FEEDBACK-NOTES.md#13--shared-feedback-relay-18-nov).

## 14. Feedback page-capture engine — open

Item 1 in Joseph’s 23 Nov feedback capture brief. At main `205a830`,
the feedback sheet has no capture hook and the history has no capture engine.
A read-only Pages check matched the feedback module at that commit. Build
local Canvas reconstruction for public views, with masking and refusal checks. The brief leaves the
editor, relay, storage and deployment for separate work.

**Round 1 opened, 23 Nov.** The refuter and tester reports on PR #1
identify Night Wall Home refusal, overly obscured previews, unapproved
wizard paths and weak browser fidelity assertions. Recheck those cases on
the existing branch and retain the review's capture-only scope.

**Round 1 close-out.** Night Wall and Night Wall Light Home capture at
scroll zero on phone and desktop. The engine validates wizard and poster
SVGs against the theme originals, refuses obscured output and preserves
public calendar and activity context. Chromium passed all 17 reference
comparisons. The Night Wall wizard reference failed with its draw removed
and passed after restoration. Unit cases passed 74/74, relay cases passed
9/9, and full Chromium parity passed 319 tests versus 285 on main. The same
15 Firefox cases could not launch on either revision because the executable
was missing. Security checklist 16 PASS, 0 FAIL, 1 N/A. Item #14 remains open
for PR #1 review.

**Round 3 opened, 23 Nov.** The review found that the first capture refuses a
keyboard resize or backdrop scroll, and that Mission Control and Ribbon Glass
Home lack approved artwork. Fix both on PR #1. Main `205a830` predates the
engine. The earlier read-only Pages check matched main, and this session's
Pages request could not resolve the host.

**Round 3 close-out.** Capture measures the opening page, then draws on
demand after keyboard resize or backdrop scroll. Mission Control and Ribbon
Glass Home use verified theme originals. Desktop and phone tests cover both
Home references, added paths, deferred capture and tinted masks. Unit cases
passed 74/74 against main’s 73/73. Relay passed 9/9 on both. Syntax, PNG and
size checks passed. Night Wall Light measured 219,608 of 220,000 initial
bytes. Security checklist totals are 16 PASS, 0 FAIL, 1 N/A. Playwright
discovered all 303 main test names plus 48 capture cases, but the sandbox
blocked loopback before any cases ran on either revision. Item #14 remains
open for browser verification and PR #1 review.

**Round 3 browser follow-up opened, 23 Nov.** The browser run on `09add8e`
showed six failures in the two Home references and the tinted-mask case.
Finish the same round on PR #1. The live Pages feedback module returned
HTTP 200 and matched `main` byte for byte in a read-only check.

**Round 3 browser follow-up close-out.** Mission Control Home paints its
computed radial gradients and the SVG validated against its theme generator.
The Mission Control and Ribbon Glass references now hide the SVG through a
presentation attribute, and the tinted-mask fixture uses CSS properties that
take effect under the site's CSP. The first-capture-after-resize-and-scroll
test passes on desktop and phone-390. The focused run passed 46 tests with
2 expected skips. Chromium parity passed 331 tests versus 285 on `main`,
with no failing names. The shim had the same 15 missing-Firefox launch
failures on both revisions, and all 15 passed on both with the installed
Firefox. Unit and relay tests passed 74/74 and 9/9. Night Wall Light measured
219,528 of 220,000 bytes. `js/theme.js` matches `main`. Security checklist
totals remain 16 PASS, 0 FAIL, 1 N/A. Item #14 is ready for PR #1 review.

## 15. Feedback screenshot markup editor — implemented and verified

Item 2 in Joseph’s 23 Nov screenshot feedback brief. Main `d2813fb`
has a masked capture engine but no editor. A read-only Pages check matched
the feedback and capture modules to main. Add optional in-sheet markup and an
in-memory JPEG preview. Keep the text relay and its payload as they are.

**Close-out (23 Nov).** Added the two-question prompt, optional screenshot
markup with touch and keyboard controls, and a removable JPEG preview. Cancel
and Close return to the same draft. The browser regression confirmed the same
text POST bytes on this branch and main. Unit tests passed 77/77 vs 74/74.
Relay tests passed 9/9 on both revisions. Official Playwright browsers passed
364 tests vs 346 on main, with the same five skips and no failing test names.
All 40 JavaScript files passed syntax checks. Night Wall Light remains at
219,528 of 220,000 initial bytes. Security checklist totals are 17 PASS,
0 FAIL and 1 N/A. Ready for PR review.

**PR #2, fix round 1 (23 Nov).** Keep the editor off on Pages while
screenshot delivery is pending. Address the phone layout, destructive
controls and test gaps from the review on the existing branch.

**Round 1 close-out.** The editor requires a loopback address and an explicit
flag. The public form keeps the new prompt and sends the same POST bytes as
main. The phone editor uses the available width with Save and Cancel in view.
Remove asks for confirmation, and a backdrop tap or body-focused Escape keeps
the marks and draft. Unit tests passed 77/77 vs 74/74 on main. Relay passed
9/9 on both. Official browser parity passed 370 tests vs 346, with the same
five skips and no failing test names. Both storage mutations, the object URL
mutation and the double-save mutation were caught. Night Wall Light stayed
at 219,528 initial bytes. Checklist totals are 18 PASS, 0 FAIL and 1 N/A.
Round 1 is ready for review on PR #2.

## 16. Feedback screenshot caps and validation — verified on branch

Item 3 in the 23 Nov screenshot feedback brief. The branch starts at
`5211f46`, the current `origin/main`. The live Pages feedback module matches
that commit, and the relay reports version 4. The editor is loopback-only,
sends text alone, and the relay has no bounded streaming or JPEG validation.
Add the caps and text fallback. The relay still creates only the text issue.

**Close-out (24 Nov).** The relay caps the streamed body at 8,192 bytes for
text or 368,640 bytes for an image. It checks JPEG structure, rejects optional
metadata, and caps the JPEG at 262,144 bytes and 1,280 pixels on the longest
edge. It discards accepted images and reserves text capacity through a
separate image allowance. The editor stays loopback-only and preserves the
draft for **Send text only**. Public text POSTs match the captured fixture.
Unit passed 77/77 on both revisions. Relay passed 41/41 vs 9/9. Official
browser parity passed 409 vs 391 with the same five skips and no failing
names. All 40 JavaScript files passed syntax checks. Night Wall Light
measured 219,528 initial bytes on both revisions. Checklist totals are
19 PASS, 0 FAIL, 1 N/A. Ready for PR review.

**Round 1 of 3 opened (24 Nov).** The PR #3 review reproduced image attempts
spending text slots, oversized text spending a slot, and failed image sends
without a text fallback. The relay charges image attempts before Turnstile
and the suite misses a skipped image challenge. Fix these five findings on
the existing branch. The live Pages client matches main at `5211f46`, and
the live relay reports version 4.

**Round 1 close-out.** Image requests use their own buckets after Turnstile.
Oversized text returns 413 before the limiter. Any failed image send keeps the
draft and offers **Send text only**. A failed check on a valid JPEG returns
403 with zero GitHub issue calls. The supplied repro confirmed all five
sender and 30 global text slots after image traffic.
Unit passed 77/77 on both revisions. Relay passed 44/44 vs 9/9. Official
browser parity passed 421 vs 391 with the same five skips and no failing
names. All 68 JavaScript files passed syntax checks on both revisions.
Night Wall Light stayed at 219,528 initial bytes. All five mutations failed
their suites and were restored. Checklist totals are 19 PASS, 0 FAIL, 1 N/A.
Ready for Tester re-review on PR #3.

**Round 2 of 3 opened (24 Nov).** The refuter found an unready Turnstile
retry, unverified image traffic reaching siteverify without a rate limit, and
missing upstream-call assertions. Fix these on PR #3. The production Pages
modules match main at `5211f46`, and the live relay reports version 4.

**Round 2 close-out.** The text retry keeps an unspent check or waits for a
fresh one. A widget error keeps the draft in the browser. Images get four
attempts per sender per minute per isolate before siteverify. The text status
sequences match main, including five sends per sender and 30 globally.
The capacity test counts upstream calls and catches an issue POST on 429.
Unit passed 77/77 on both revisions. Relay passed 45/45 vs 9/9. Official
browser parity passed 433 vs 391 with the same five skips and no failing
names. All 68 JavaScript syntax checks passed. Night Wall Light measured
219,528 initial bytes. Checklist totals are 19 PASS, 0 FAIL, 1 N/A.
All six scratch mutations were caught and restored. PR #3 is ready for
Tester re-review.

## 17. Private relay screenshot storage — verified on branch

Item 4 in the relay storage brief. Base `948caa1` validates JPEGs, then
discards them. The production Pages feedback module matches the base and the
Worker reports version 4. Add private release-asset delivery, preserve the
text issue on partial failure, and verify retry behavior with stubbed GitHub.

**Close-out (24 Nov).** Accepted JPEGs go to the private `feedback-screenshots`
release. A full or immutable release leaves the issue text and a screenshot
failure note. The visitor gets image confirmation after the upload and issue
link succeed. Durable receipts deduplicate visitor and staff retries after
an image attempt. The editor remains loopback-only. Replacing the editor
sheet removes its Escape listener, and a stalled check saves the draft after
eight seconds.

Unit passed 77/77 on both revisions. Relay passed 67/67 vs 45/45. Browser
parity passed 445 vs 433 with the same five skips and no failing names. Syntax
checks passed on 69 source files vs 68. Night Wall Light stayed at 219,528
initial bytes. All three required relay mutants failed. The checklist records
21 PASS, 0 FAIL and 2 N/A. The Worker deployment and real private download
check remain pending approved activation.

**PR #4, round 1 of 3 opened.** At `19639a2`, a failed GitHub issue create
can leave a reservation that blocks visitor and staff retries. Recover those
submissions, give issue creation its own deadline, explain the missing release
flag fallback, and document the minimum token permissions. Pages matches the
feedback module on main `948caa1`, and the production relay reports version 4.

**Round 1 close-out.** Explicit rejections release the reservation. After an
uncertain GitHub response, a retry checks the repository's issues for the
submission ID and reuses the issue if found. Issue creation gets a separate
eight-second deadline. A missing release `immutable` flag records a fixed
warning and leaves the written feedback intact.

Unit passed 77/77 on both revisions. Relay passed 76/76 vs 45/45. Official
browser parity passed 445 vs 433 with the same five skips and no failing
names in the matched run. Syntax checks passed on 69 files vs 68. Night Wall
Light measured 219,528 of 220,000 bytes. All seven scratch mutants were
caught. The checklist records 21 PASS, 0 FAIL and 2 N/A. Ready for review
on PR #4. Live GitHub issue visibility, Cloudflare runtime behavior and
private release access remain unverified.

## 18. Public screenshot feedback — go-live prep

Item 6 in the go-live prep brief. Main and the live Pages feedback module
match `9590b32`; the live Worker reports v4. Confirm the two PR #4 fixes,
prepare the Pages flag PR and document the relay go-live steps.

**Close-out (30 Nov).** Both PR #4 regression specs passed on main across
desktop, phone and Firefox. The Pages flag enables the optional editor in
the same feedback form and has a one-line kill switch. Unit passed 77/77
and relay passed 76/76 on both revisions. Playwright passed 502 vs 445
with the same five skips and zero failures on a full rerun after four
initial desktop timeouts. All 69 JS and MJS files passed syntax checks. The largest
initial design measured 219,528 of 220,000 bytes. Checklist totals are
21 PASS, 0 FAIL and 2 N/A. Ready for Tester review. The relay runbook is
in the Marketing workspace at `briefs/golive-runbook.md`.

**PR #5, round 1 of 3 opened (30 Nov).** At `fdae7c2`, the public flag can
be turned off, but browser tests assume it is on. Production Pages still
matches main `9590b32` and the Worker reports v4. Cover both switch states,
verify that ignoring the switch fails, and correct the pre-merge runbook and
rollout documentation.

**Round 1 close-out.** The Pages text POST matches the main fixture in
both switch states. Off hides the button and requests neither markup module.
The changed spec passed 162/162 with the switch on and 162/162 with it off.
Removing the switch check failed four tests on each of the three projects.
Unit and relay passed 77 and 76 tests, matching main. Full browser parity
passed 508 vs 445 with the same five skips and no failing names. The checklist
records 21 PASS, 0 FAIL and 2 N/A. Ready for Tester re-review. The current
merge and live smoke gates are recorded in the round 2 close-out below.

**PR #5, round 2 of 3 opened (2 Dec).** Update the go-live runbook and
rollout wording for the deployed Worker v7 with the PR #6 fixes.

**Round 2 close-out (2 Dec).** The live Worker reported v7 with
`configured: true`. The runbook gates PR #5 on PR #6 being merged and the
live Worker reporting v7. It records the 2 Dec CPU measurements and requires
one private text submission and one private screenshot submission after the
approved Pages merge. A diff against `65daf76` verified Markdown-only edits.

**Part C close-out (2 Dec).** The live Pages files byte-matched main
`577e888`. The public feedback form hid the screenshot button on desktop
and phone. The relay reported v7 with `configured: true`. PR #5 was
rebased onto `577e888` with an identical `relay/` tree. Both switch
values passed 77 unit, 90 relay and 508 Playwright tests. Main passed 77,
90 and 445 respectively. All browser runs shared five skips and zero final
failing names. Syntax, size and dependency checks passed. The Part C
checklist records 21 PASS, 0 FAIL and 2 N/A. PR #5 remains open for review
and approval. See `briefs/pr5-runbook-v7-result.md` in the Marketing workspace.

## 19. Relay image submission and CPU — verified offline, live gate open

From main `9590b32`. Reproduce the failed v6 image gate offline, retain
validation and private delivery, and measure near-cap CPU. PR #5 is separate.

**Close-out:** The 255,865-byte regression reproduces main's 502 before
GitHub receives a request under the deployed compatibility rules. Manual
redirects restore the attachment path under those rules and retain exact
status checks. Both the smoke and worst-case text bodies fit GitHub limits.
Live runtime confirmation remains pending.

The 300-sample cap-size warm P99 fell from 13.29 to 7.70 ms on the
fallback and from 13.39 to 7.50 ms with native V8. The 6.21 ms target
was not consistent across runs and the cold proxy exceeded 10 ms.
JPEG and envelope caps and private delivery checks still pass.

Unit passed 77 vs 77. Relay passed 86 vs 76, with all 86 passing on both
decode paths. Playwright finished with 445 passing, including one retry,
and the same five skips as main. The final failing-name sets were empty.
Syntax and size checks passed. The security checklist records 12 PASS,
0 FAIL and 2 N/A. The largest initial design was 219,528 of 220,000
bytes. Ready for PR review. The live relay remains on the rolled-back v4.

**PR #6 fix round 1.** At `f0f3e5c`, the Tester confirmed the offline
reproduction and found gaps in JPEG marker and GitHub 307 coverage. The
live status endpoint reports v4. Cover the surviving major mutants, update
the relay and runbook to v7, and remeasure CPU on an unpadded near-cap JPEG.

**Round 1 close-out.** Both decoders reject corrupt JPEG markers and junk
inside fill. All seven DO GitHub steps reject a 307 with a success-shaped
body. All four requested mutants failed on both decoders. Relay and runbook
status now expect v7. Unit passed 77 vs 77, relay 90 vs 76 on both decoder
paths, and Playwright 445 passed with five skips and no retries, matching
main. No new failing names. Syntax, size and dependency checks passed.
Security checklist: 12 PASS, 0 FAIL, 2 N/A.

On an unpadded 261,240-byte JPEG, median warm P99 across three runs was
6.085 ms with atob and 5.67 ms with native V8. Cold first-request P99 was
22.61 and 14.26 ms, respectively. The 6.21 ms warm target varied across
runs. Free-tier CPU and private attachment delivery remain live gates.

## 20. Feedback #10 PR A — ready for review

Base `9bb4901`. Lazy staff detail, easier replies, staff navigation,
ownership and collaborators, finished and facility filters, and lead-time
clarity. Production serves the matching base app module.

**Close-out:** Step 0 (`f406d36`) freed 21,382 initial bytes per design
and passed 40 focused checks, including scroll and focus on edits. PR A
includes the requester reply and mock email, staff queue and shortcuts,
lane ownership and collaborators, facility and Done filters, and lead-time
recheck. Fresh seeds have seven finished requests across all teams.
The largest initial design is 203,259 of 220,000 bytes.

Unit 82 vs 77 on main, relay 90 vs 90, Playwright 536 vs 508 with the
same five skips, and standalone Firefox 69 vs 69. No new failing names.
Syntax, file formats, dependency audit and size passed. Security checklist
records 13 PASS, 0 FAIL and 2 N/A. Relay and Reset match the base.

**PR #7 round 1:** Cover the submitted-day recheck, Done ordering, and
finished-search links. Fix declined-request visibility, past-date Late
flags, and the reply label for closed parts. Verified all three fixes and
killed m8b, m6b and x6. Unit 82, relay 90, Playwright 550 with the same
five skips, and Firefox 69. No new failing names. Largest design 203,408
of 220,000 bytes. Security checklist 13 PASS, 0 FAIL, 2 N/A. Round 1
ready for re-review.

**PR #7 round 2 close-out:** Done and Declined keep requests with open
parts visible, including in search. The reply shows the reopen warning
while a closed part is selected and the box is ticked. All six new
Playwright checks failed at `7af60ad` and passed with the fix. Unit 82,
relay 90, Playwright 556 with five baseline skips, and standalone Firefox
69. No new failing names. Largest design 203,360 of 220,000 bytes.
Security checklist 13 PASS, 0 FAIL, 2 N/A. Ready for independent re-review.

## 21. Feedback #10 PR B — rolling calendar and outside customers

Originally based on `12a7d91`, rebased onto PR #7 at `7af60ad` for
round 1. Demo-only items 5 and 8. Production Pages serves the main app
module byte for byte. The calendar already derives its events
from requests and exports the sheet columns. This item adds a same-browser
sharing mock and outside intake through the existing forms.

**Close-out:** Open calendars refresh across tabs in the same browser.
The read-only label explains the mock. The event and non-event forms
accept outside work through the existing routes, and staff can find it
by organization, team and Done status. The sample calendar CSV, XLS
and ICS match PR A byte for byte. Round 2 peaks at 193,222 of 220,000
initial bytes.

Round 2 vs `8d07b06`: unit 92 vs 88, relay 90 vs 90, Playwright 598 vs
590 with the same five skips, and standalone Firefox 69 vs 69. No new
failing names. Syntax, formats, size and registry audit passed. Security
checklist records 13 PASS, 0 FAIL, 2 N/A. Relay is byte-identical to PR A.
Reset, storage lifetime and backups are unchanged.

In PR #8 round 1, open calendar details stay open during a valid
localStorage refresh and show a note for changes or removal. Both forms
cap organization names at 80 characters and strip control characters.
Staff can still find the organization and Outside badge after a merge.
The facility choice fits at 390 px and Ribbon Glass contrast is at least
11.26:1. Unit 88, relay 90, Playwright 584 with the same five skips, and
standalone Firefox 69. All PR #7 round-1 tests pass. The largest initial
design is 192,138 of 220,000 bytes. Security checklist 13 PASS, 0 FAIL,
2 N/A.

Round 2 adds regression tests for the outside print Facility cell, read-only
storage refresh, navigation sync and the non-event organization cap. Both
forms strip format and line/paragraph separator characters. Calendar sync
keeps the last good state when a snapshot is malformed. The calendar and
event detail keep their status regions mounted through refreshes, and the
Outside detail pill is covered. Ready for independent re-review.

Real shared calendar access and repeating events are Phase 2 questions.
Shared storage with backup and restore comes first in that phase. Calendar
CSV/XLS/ICS organization and Outside labeling, and stale-tab overwrites,
are also Phase 2 items.

## 22. MSB-13 PR C — end-to-end demo trial

- Base `ada60006bb67c874e5e10249e637e789be6e3765` contains the #7 and #8 squash merges. The public Pages store module matched this base byte for byte.
- Build in order: cross-window updates, role strip, demo mailbox, outside organization in calendar exports, staff request for a caller, print layout. Cover n4, n5, n7, n9 and n10.
- Merged-main baseline: 92 unit, 90 relay, 598 parity with 5 skips, 69 standalone Firefox. All 43 JavaScript files passed syntax checks. Initial bytes by design: Night Wall 191,434, Night Wall Light 193,222, Mission Control 191,599, Ribbon Glass 191,190, Current 191,505.

- Round 1 at `d137bf3`: add regressions for the surviving mutants and address the scoped tester minors. Pages still serves the static queue import from the merged base, and the tester reproduced the remaining issues on PR C.

**Builder close-out, 4 Dec 2026.** PR C items 1, 2, 3, 6, 7 and 8 are ready for independent review. The verified implementation is `9527e66`. Unit 96 vs 92, relay 90 vs 90, parity 628 vs 598 with the same five skips, and standalone Firefox 69 vs 69. All tracked JavaScript passed syntax checks. The five mutation tests failed with their changes and passed after reversion. After lazy-loading the staff queue at `d137bf3`, the largest initial design is 196,000 bytes, below the 205,000-byte handoff cap. The three 36-sample calendar exports and the relay match main byte for byte. The README security checklist has 13 PASS, 0 FAIL and 2 N/A. No deployment or merge.

**Round 1 close-out, 4 Dec 2026.** The seven M1–M6 mutants and the five existing hard mutants each fail their named regression and pass after restoration. Stale-save notices, first-render fallback, caller draft reload, queue loading, print assertions and feedback test teardown are verified. Unit 97 vs 96, relay 90 vs 90, Playwright 646 vs 628 with the same five skips, and standalone Firefox 69 vs 69. No baseline test names were lost. Night Wall Light is the largest design at 197,509 bytes, under both the 205,000 and 220,000 caps. The relay is byte-identical to main and the README security checklist records 13 PASS, 0 FAIL and 2 N/A. Ready for independent re-review.

## Parking lot
- Pointer-following light on glass cards (cut per the plan's cut order).
- Real shared storage so every visitor sees the same calendar (needs a hosting answer).
- Previous 100 KB budget concern resolved by owner-approved 200 KB budget for #3; keep future changes lean.

- Hours #5: overnight hours, repeating closures, per-person read state, manager
  accounts, requester status-page hours, prefilled activity-request link remain out
  of scope. Owner may revise S56 to reflect partial activity administration; parity
  inventory rows were deliberately unchanged.

## 23. MSB-13 PR D — trial guide, saved work and practice requests

Opened 2026-12-04 under the MSB-13 PR D brief for items 4, 5 and 9.
PR C at `0d4c6a8` provides the role strip, mailbox and shared printing.
Its recorded baseline is 97 unit, 90 relay, 646 Playwright including 69
Firefox, and 5 skips. The PR #9 squash on main has the same tree as C.

**PR #10 fix round 1 opened (2026-12-04).** Tester failed and the refuter
confirmed that the demo refuses its own copies after area edits. PR D starts
at `689dfe7` on PR C `0d4c6a8`.

**Round 1 close-out (2026-12-04).** Saved-work files now round-trip after area
edits and with fractional quantities. Save validates its own output. Load
keeps matching local files and reports missing ones. The validation guards,
Reset warning, storage failure message, phone strip and Guide print view
have regression coverage. Ready for independent re-review.

The round 1 run recorded 100 unit, 90 relay, 682 Playwright passes with 5 skips, and 69 Firefox passes. No failures or new skipped names.
The round 1 peak was 201,236 bytes in Night Wall Light, 3,764 below 205,000 and 18,764 below 220,000. The five design totals are Night Wall 199,448, Night Wall Light 201,236, Mission Control 199,613, Ribbon Glass 199,204, Current 199,519 bytes.
Syntax and file-format checks pass. The README checklist records 13 PASS,
0 FAIL and 2 N/A. The relay tree matches the starting D head, PR C and main.

**Quantity form follow-up opened (2026-12-04).** PR #10 starts at `d4d1387`.
The shared print fields on D and production main omit a number step, so
the browser flags 2.5 even though the form sends it. Keep decimal quantities
valid, show invalid quantities inline, and add the two Tester save files
as load regressions.

**Quantity form implementation close-out (2026-12-04).** The shared print
fields accept decimal quantities and show a plain-language error for invalid
entries before continuing or sending. Both original Tester files load after
Reset. Chromium desktop and phone passed the four focused cases. Removing
the decimal step failed the named 2.5 round-trip test on both. The post-push
suite, size and security evidence is in the PR D round 1 result file.

**PR #10 fix round 2 opened (2026-12-04).** The Tester failed and the
refuter found open majors at `65d447f` on main `fbfdfd0`. Round 2
covers the Manager's seven required fixes and four minor findings.

**Round 2 close-out (2026-12-04).** Print quantities use the typed decimal
separator and pass the same range checks on Send and Load. Load refuses lost
facility references and keeps correctly scoped local attachments through
merges and older copies. Reset and Practice report failed writes. Fresh
Home fits the guide link in two lines at 390 px. Local changes are ready for
independent re-review.

The final run recorded 100 unit, 90 relay, 736 Playwright passes with 5 skips, and 75 Firefox passes.
Peak initial size is 204,107 bytes in Night Wall Light.

| Design | Initial bytes |
|---|---:|
| Night Wall | 202,319 |
| Night Wall Light | 204,107 |
| Mission Control | 202,484 |
| Ribbon Glass | 202,075 |
| Current | 202,390 |

The 1,874 shared-byte increase projects the E-tip Night Wall Light peak to
204,257 bytes, 743 below the 205,000 cap. Relay matches main byte for byte.
The README security checklist records 13 PASS, 0 FAIL and 2 N/A.

**Round 2 refuter follow-up opened (2026-12-04).** Fable 5.2 refuted
`726b8b5` with three majors. Cover grouped print quantities, Reset and
Practice in memory-only sessions, and Save for older print quantities.

**Round 2 refuter follow-up close-out (2026-12-04).** Grouped print
quantities round-trip for event, caller and outside requests. Reset and
Practice work in memory and still report failed writes over saved data.
Save omits legacy zeros and offers a copy with blanks for invalid
quantities after confirmation. The strict Load range stays in force.

The final run recorded 100 unit, 90 relay, 760 Playwright passes with 5 skips, and 81 Firefox passes.
Peak initial size is 204,506 bytes in Night Wall Light.

| Design | Initial bytes |
|---|---:|
| Night Wall | 202,718 |
| Night Wall Light | 204,506 |
| Mission Control | 202,883 |
| Ribbon Glass | 202,474 |
| Current | 202,789 |

The 399-byte increase from `726b8b5` puts the projected E peak at
204,656 bytes, with 344 bytes under the cap. No new failing test names.
The README checklist records 13 PASS, 0 FAIL and 2 N/A.

## 24. MSB-13 PR E — Original Site design

Add Original Site as the sixth design over PR D, with the existing request and trial flows. Keep Night Wall as the default. Verify both pickers, the two share aliases, masked captures, and the 205,000-byte limit. Stack the review on PR #10.

**PR #11 fix round 1 opened (2026-12-04).** Original Site starts at `10aeb74` after rebasing onto PR D's decimal-quantity follow-up. Address the Tester and refuter findings and refresh the evidence at the final tip.

**Round 1 close-out (2026-12-04).** Original Site pins the demo banner, keeps
the desktop Feedback dock over the banner and fits 44 px phone targets.
Browser tests cover print labels, requester wording, keyboard focus, private
capture, design switching, mid-width picker layout and an Original Site
Firefox request. Ready for independent re-review.

101 unit tests, 90 relay tests and 719 Playwright tests passed, including
70 Firefox passes. No failures. The same five phone tests are skipped.
Initial bytes are Night Wall 200,595, Night Wall Light 202,383, Mission Control
200,760, Ribbon Glass 200,351, Current 200,666 and Original Site 183,326.
All six fit the 205,000 cap. README records 13 PASS, 0 FAIL and 2 N/A.
The relay matches PR D and main.

**PR #11 fix round 2 opened (2026-12-04).** Follow up on the Tester FAIL and
refuter REFUTED at `40a8b5c`, starting from E `39e780a` over D `7e15e7c`.
Cover staff jumps, real Feedback placement, Firefox placeholders, wider
targets, narrow calendar links, the read-only footer and opened mail wording.
Check the recorded suite counts and sizes at the E tip.

**PR #11 fix round 2 close-out (2026-12-04).** Staff jumps clear the sticky
banner. The live Feedback dock is covered after scrolling to the middle of
the sample queue. Original Site meets 4.5:1 for Firefox placeholders and
extends the 44 px target minimum to tablet and desktop. At 320 and 360 px,
calendar links fit their cells. Tests cover requester wording while a receipt
is open and the hidden About link on the read-only calendar.

The measurements below include the calendar refuter follow-up.

The final run recorded 101 unit, 90 relay, 806 Playwright passes with 5 skips, and 83 Firefox passes.
Peak initial size is 204,656 bytes in Night Wall Light.

| Design | Initial bytes |
|---|---:|
| Night Wall | 202,868 |
| Night Wall Light | 204,656 |
| Mission Control | 203,033 |
| Ribbon Glass | 202,624 |
| Current | 202,939 |
| Original Site | 185,761 |

Refreshed the two desktop Night Wall Home references for Guide wording and
the Original Site picker thumbnail after the D rebase. Capture checks use
the existing masks and thresholds. README records 13 PASS, 0 FAIL and
2 N/A. Ready for independent re-review.

**Round 2 refuter follow-up opened (2026-12-04).** Fable 5.2 refuted
`79cdc5f` with one major. Original Site's staff-only scroll offset misses
calendar list month headings. Cover the May jump at 390 and 1280 px.

**Round 2 refuter follow-up close-out (2026-12-04).** Original Site uses
50 px of root scroll padding. The May heading and the staff jump targets
clear the sticky banner at 390 and 1280 px. Removing root scroll padding
fails both calendar regressions. All suites passed with the same five phone
skips and zero new failing names. The security checklist records 13 PASS,
0 FAIL and 2 N/A. Ready for independent re-review.

## 25. 2026-12-04 (outside-printing quantity clarity)

Opened 2026-12-08 under the MSB-14 brief. This is the BACKLOG entry dated
2026-12-04 (outside-printing quantity clarity), from the parked line in
`/workspace/org/marketing/BACKLOG.md` under the 2026-12-04 phase 2 candidates.

Premise check at `8556536`: the deployed parser already reads grouped
quantities as whole numbers, but the outside form and confirmation never show
the interpreted amount. The live parser, outside form and receipt modules
match the base commit byte for byte.

**Local build close-out (2026-12-08).** Outside printing shows the
interpreted quantity above Send. Review, print confirmations, status and
staff details share the same copy count display. Grouped inputs display
as plain digits and half quantities retain the explanation. All eight
mutations failed their named tests and passed on restoration. The security checklist records 10 PASS, 0 FAIL and 2 N/A.

The final run recorded 133 unit, 90 relay, 812 Playwright passes with 5 skips, and 85 Firefox passes.
The measured main baseline was 101 unit, 90 relay, 806 Playwright passes
with the same five phone skips and 83 Firefox passes. All 47 JavaScript
files passed syntax checks. No baseline test names were lost and no new
names failed.

Peak initial size is 204,999 bytes in Night Wall Light.

| Design | Initial bytes |
|---|---:|
| Night Wall | 203,211 |
| Night Wall Light | 204,999 |
| Mission Control | 203,376 |
| Ribbon Glass | 202,967 |
| Current | 203,282 |
| Original Site | 186,104 |

The exact mutation commands and comparison are in
`/workspace/org/marketing/briefs/qty-fix-result.md`. Ready for independent review.
