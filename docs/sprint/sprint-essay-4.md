# Sprint Essay 4 — Shipping Ver 4.0: Documentation, Reproduction, Retrospective

> **Project:** ShanHai-Travel (山海行, an online travel platform) · **Team:** GOAT_666
> **Sprint:** 8 days, 2026-11-21 → 2026-11-28 · **Essay 4 of 4** — Sprint days 7–8 (Nov 27–28)
> **Course objective covered:** CO3 — apply engineering process to a real, incrementally delivered system
> **Repository:** <https://github.com/ZZH666-A11Y/shanhai-travel>

---

## 1. Abstract

The last two days were not feature days. The system already did everything the sprint promised; what it could
not yet do was *transfer*: a teammate cloning the repository, or a stranger following the README, would have
reached a blank page and a dead database. Block 4 therefore produced the operator layer — a one-click
launcher, an API reference, a deployment guide, a user manual with a database hand-over plan — and then
proved it by wiping the machine's build artefacts and running the documented path from scratch.
The sprint closes at **120 / 120 story points (100 %)**, with 43 automated API assertions and 18 manual
acceptance cases green on the last run.

## 2. What was committed in this block

| Issue | Item | Owner | SP | State at end of Day 8 |
| --- | --- | --- | --- | --- |
| #31 | `scripts/start-local.bat`, `docs/DEPLOY.md`, `docs/API.md` | 刘睿智 | 6 | done |
| #32 | `README.md`, `使用报告.md` | 刘睿智 | 4 | done |
| #33 | Final visual pass: spacing, empty states, copy | 赵子涵 | 3 | done |
| #34 | Clean-machine acceptance (clone → init → run → walk 13 pages) | 张泽新 | 3 | done |
| #35 | Deliverable packaging: 18 screenshots, essays, folder layout | 何智铧 | 2 | done |

Block 4 added **12 SP**; total **120/120 SP (100 %)**.

## 3. Burn-up chart — the sprint completed

![Burn-up chart, Sprint 4 checkpoint](burnup-sprint4.png)

*Figure 1 — Sprint burn-up at the end of Day 8 (Nov 28).* Completed work meets the scope line exactly at
120 SP. The curve's inflection points are the story of the sprint: a steep start (storage + API), a plateau
around Day 3 (the first page migrations were slower than the estimate because every page needed its demo
script deleted first), a second steep stretch (Days 4–6, five pages in two days), and a flat finish (Days 7–8,
documentation only).

## 4. Running evidence

![Home page, final state](../screenshots/01b-home-recommend.jpg)

*Figure 2 — `home.html`, recommendation section.* Scrolled view of the same page shown in Essay 1: the
featured card spans two columns, the remaining seven cards are regular, and the horizontal rule under the
heading carries the personalisation note when the visitor has favourites. All eight cards are the first eight
rows of `GET /api/home?…`.

![AI assistant](../screenshots/13-ai-assistant.jpg)

*Figure 3 — AI assistant, live.* The prototype said "即将上线" (coming soon). It now accepts a free-text
sentence, extracts intent (island / mountain / culture / nature) and budget (≤ ¥1 500), and returns a written
plan plus destination cards drawn from the catalogue — a rule engine in `catalog.js`, not a model call, which
is honest about what it is.

![Admin overview](../screenshots/11b-admin-panels.jpg)

*Figure 4 — `admin.html`, lower panels.* Recent orders and recent users, both read from the same
`/api/admin/overview` payload as the counters above. The revenue figure is explicitly labelled 模拟支付 (mock
payment) so nobody can mistake it for a settlement report.

The reproduction path itself is evidence, and it was exercised on Day 8:

```powershell
git clone https://github.com/ZZH666-A11Y/shanhai-travel.git
cd shanhai-travel
.\scripts\start-local.bat      # starts MySQL if needed, installs deps, seeds the DB, opens the browser
```

`start-local.bat` checks four preconditions in order — service `MySQL80` running, `backend\.env` present,
`backend\node_modules` populated, `check-db.js` exit code — and only then starts the server and opens
`http://localhost:3000/`. On a machine with MySQL stopped it starts the service; on a machine with an empty
schema it runs `init-db.js`; on a machine with neither it reports the missing dependency instead of failing
half-way.

## 5. Code check-in records

Integration commits for this block: `a03bef9` (operator docs, screenshots) and the release commit on `main`
(README, user report, sprint essays). Links:
`https://github.com/ZZH666-A11Y/shanhai-travel/commit/a03bef9`,
`https://github.com/ZZH666-A11Y/shanhai-travel/commits/main` (the release commit is the head of `main`).

| Member | Issue | Commit | Files checked in | What the diff does |
| --- | --- | --- | --- | --- |
| 刘睿智 | #31 | `a03bef9` | `scripts/start-local.bat`, `docs/API.md`, `docs/DEPLOY.md`, `docs/API.md` | launcher with four preconditions; API reference (11 sections, 40+ endpoints, order state machine, error codes); deployment guide (local / LAN / Ubuntu + nginx + pm2 + certbot, `mysqldump` migration, troubleshooting table, security checklist) |
| 刘睿智 | #32 | `release` | `README.md`, `使用报告.md` | Ver 3.0 vs Ver 4.0 comparison, page capability matrix, quick start, directory tree, data model, mock-payment boundary, known limitations; user manual with feature-by-feature operation, follow-up backlog (A1–A5, B1–B6, C1–C5) and three database hand-over options |
| 赵子涵 | #33 | `8fa743b` (final pass folded into the front-end commit) | `frontend/*.html`, `frontend/js/page-*.js` | spacing rhythm, three empty states that previously showed a blank area, button label consistency (支付 / 去支付 / 确认支付), 12 copy fixes |
| 张泽新 | #34 | `release` | `docs/sprint/test-report.md` (§6) | clean-machine run: deleted `node_modules` and dropped the schema, then followed the README only; 43 + 18 cases re-executed |
| 何智铧 | #35 | `release` | `docs/screenshots/` (18 files), `docs/sprint/` | final capture set, each verified against the running system; packaging of the submission folder |

## 6. Clean-machine acceptance

Executed by 张泽新 on 2026-11-28 16:20, following only the README (no tribal knowledge):

| Step | Expected | Observed |
| --- | --- | --- |
| `git clone` | repository with `frontend/`, `backend/`, `database/`, `docs/`, `scripts/` | 145 tracked files |
| `scripts\start-local.bat` | detects MySQL, seeds DB, starts server, opens browser | MySQL was stopped deliberately → started by the script; `[check-db] database ok: 17 tables, 9 destinations.` |
| `/api/health` | `{"db":"up"}` | `{"db":"up"}` |
| 13 pages | all render, no console error | 13/13; one expected 401 in the console before login |
| login `linxiaoman / 123456` | avatar replaces the 登录 link | pass |
| place an order, pay it (mock) | modal shows a real `SH…` order number | `SH20261128162407…`, status 已支付 |
| publish a draft | appears under 我的游记 as 草稿 | pass |
| admin login → create a destination → delete one with orders | delete refused with 409 message | pass |
| `smoke-api.ps1` | `TOTAL=43 FAIL=0` | `TOTAL=43 FAIL=0` |

Two documentation defects were found by this run and fixed the same afternoon: the README's manual-start
section omitted `node ..\scripts\init-db.js` (a fresh clone would have had empty tables), and
`docs/DEPLOY.md` referenced `npm install` without mentioning that PowerShell's execution policy blocks
`npm.ps1` on a default Windows install — `npm.cmd` or `node <npm-cli.js>` is the working invocation.

## 7. Process data (PSP) — block 4 and the whole sprint

### 7.1 Block 4

| Member | Phase | Task | Est. (h) | Actual (h) | % of own effort |
| --- | --- | --- | --- | --- | --- |
| 刘睿智 | Design | Decide what a "reproducible package" must contain | 1.0 | 1.0 | 15 % |
| 刘睿智 | Code | `start-local.bat` (four preconditions + browser launch) | 1.5 | 1.8 | 28 % |
| 刘睿智 | Write | `docs/API.md` (11 sections) | 1.5 | 1.6 | 25 % |
| 刘睿智 | Write | `docs/DEPLOY.md` (local / LAN / cloud / migration) | 1.5 | 1.5 | 23 % |
| 刘睿智 | Write | `README.md` + `使用报告.md` | 1.5 | 1.6 | 9 % of a larger block |
| **刘睿智 subtotal** | | | **7.0** | **7.5** | **100 %** |
| 赵子涵 | Code | Final visual pass, empty states, copy | 2.5 | 2.7 | 60 % |
| 赵子涵 | Test | Click through the 13 pages after the pass | 1.5 | 1.5 | 33 % |
| 赵子涵 | Review | Read the two documents for factual errors about the UI | 0.3 | 0.3 | 7 % |
| **赵子涵 subtotal** | | | **4.3** | **4.5** | **100 %** |
| 张泽新 | Test | Prepare a clean environment (drop schema, delete `node_modules`) | 0.7 | 0.8 | 20 % |
| 张泽新 | Test | Follow only the README, execute 43 + 18 cases | 2.5 | 2.8 | 70 % |
| 张泽新 | Report | Document the two documentation defects | 0.5 | 0.4 | 10 % |
| **张泽新 subtotal** | | | **3.7** | **4.0** | **100 %** |
| 何智铧 | Test | Re-capture the 18 screenshots after the visual pass | 2.5 | 2.6 | 65 % |
| 何智铧 | Package | Assemble the submission folder layout | 1.0 | 1.0 | 25 % |
| 何智铧 | Review | Cross-check essay figures against the test report | 0.5 | 0.4 | 10 % |
| **何智铧 subtotal** | | | **4.0** | **4.0** | **100 %** |
| **Block total** | | | **19.0** | **20.0** | — |

### 7.2 Whole-sprint PSP (accumulated Actual hours)

| Member | Role | Block 1 | Block 2 | Block 3 | Block 4 | Total (h) | % of team effort |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 刘睿智 (832401114) | Backend / integration | 14.0 | 11.0 | 9.4 | 7.5 | **41.9** | **35.2 %** |
| 赵子涵 (832401129) | Frontend | 9.0 | 12.4 | 14.7 | 4.5 | **40.6** | **34.1 %** |
| 张泽新 (832401127) | Test / QA | 5.0 | 4.8 | 6.7 | 4.0 | **20.5** | **17.2 %** |
| 何智铧 (832401111) | Test / content / evidence | 4.0 | 4.2 | 4.8 | 4.0 | **17.0** | **14.3 %** |
| **Team total** | | **32.0** | **32.4** | **35.6** | **20.0** | **119.0 h** | **100 %** |

Estimate accuracy across the sprint: 113.3 h estimated vs 119.0 h actual — **+5.0 %**, concentrated in block 1
(the credential recovery) and block 3 (booking and profile, the two largest pages). Contribution ratio for
grading: **刘睿智 35 / 赵子涵 34 / 张泽新 17 / 何智铧 14** (sums to 100).

## 8. Retrospective

### 8.1 What worked — keep

1. **Freeze the contract before touching pages.** The page audit (#05) produced a list of container ids and a
   list of endpoints in the same document; every later page rewrite was a fill-in-the-blanks job rather than a
   design conversation. Eleven pages, four days, no rework of the API shape.
2. **One data entry point in the browser.** `SH.api()` owns token injection, 401 handling, error toasts and
   response unwrapping. When the error envelope changed shape once, it was a single-file change.
3. **Convention over configuration for the tricky bits.** "First image is the cover", "every SQL goes through
   `pool.execute`", "page scripts only talk to `SH.API`" — three one-line rules that prevented three classes
   of bug from reappearing.
4. **Evidence generated by the same commands a reviewer can run.** The test report ends with four commands;
   everything in it can be reproduced from those.

### 8.2 What hurt — change

1. **Coarse commits.** Five integration commits for 145 files made the "code check-in" story harder to tell
   than it needed to be; issue-level traceability had to be reconstructed from file sets. Next time: one commit
   per issue, branches per member, merge at each checkpoint.
2. **The blocker was environmental, not technical.** Two days of block 1 went into recovering a lost MySQL
   `root` password. Recording the *credential ownership* of every service in the README on day 1 would have
   cost five minutes.
3. **Test started one block too late.** The harness appeared in block 2; the first two defects (B-01, B-02) had
   already been found by hand. A 10-case skeleton in block 1 would have caught them on the day they were
   written.
4. **Screenshot discipline was learned the hard way.** Captures taken with a stale session, or from a page
   whose data came from `localStorage`, had to be discarded and redone. The rule now: set the token
   explicitly, verify the header identity, then capture.

### 8.3 Try next sprint

- A `make verify` style entry point that runs schema check → smoke → build → screenshot, so that "is it still
  green?" is one command rather than four.
- Seed data as fixtures the tests own, not as hand-written SQL that the tests then depend on.
- A 15-minute daily sync with a fixed three-question agenda (blocked / next / needs a decision) — the two
  longest stalls in this sprint were both waiting on an unspoken question.

## 9. Where the project goes next

The sprint delivered a deployable local system, not a finished product. The backlog that did not make it into
the 120 SP is recorded in `使用报告.md` §4 and prioritised as:

| Priority | Item | Why it matters |
| --- | --- | --- |
| A1 | Real route data for the home page hero and "routes for you" | the last visible static block on the landing page |
| A2 | `guides.tags` column so the guide tag row can render | a filter chip row is currently hidden by design |
| B1 | Replace the rule-based planner with a model-backed one | the assistant is the one feature users will judge as "AI" |
| B2 | PDF itinerary export for paid orders | the natural next step after a mock payment |
| B3 | Notification centre (order state changes, comment replies) | turns a passive order list into a product |
| C1 | Front-end build (Vite) and modularisation | 410 KB of local Tailwind runtime is fine for a prototype, not for growth |
| C2 | `jest + supertest` CI | the 43 assertions deserve to run on every push, not by hand |

Deployment beyond one laptop is documented but not executed: `docs/DEPLOY.md` contains the Ubuntu + nginx +
pm2 + certbot path, and the database migration procedure (`mysqldump` → import → point `DB_HOST`), so that the
next team can move the system to a server without re-deriving it.

## 10. Conclusion

Over eight days ShanHai-Travel moved from a 13-page prototype whose state lived in the browser to an
application whose accounts, content, favourites and orders live in MySQL and are served by a 40-endpoint API
with a mock payment boundary that never touches real money. The engineering value of the sprint is not the
feature count; it is that the system can be *transferred* — cloned, seeded, launched, tested and documented by
someone who was not in the room. That is what the last two days bought, and it is what the 120 story points
were for.
