# Sprint Essay 1 — Laying the Data Foundation of ShanHai-Travel

> **Project:** ShanHai-Travel (山海行, an online travel platform) · **Team:** GOAT_666
> **Sprint:** 8 days, 2026-11-21 → 2026-11-28 · **Essay 1 of 4** — Sprint days 1–2 (Nov 21–22)
> **Course objective covered:** CO3 — apply engineering process to a real, incrementally delivered system
> **Repository:** <https://github.com/ZZH666-A11Y/shanhai-travel>

---

## 1. Abstract

ShanHai-Travel Ver 3.0 was a 13-page static prototype: every "login", "favourite" and "booking" was
simulated in `localStorage`, and refreshing the browser destroyed all of it. In this first two-day block the
team replaced that illusion with a real persistence layer — a 17-table MySQL schema, reproducible seed data,
and a REST API skeleton whose authentication and catalogue endpoints already answer with database rows.
By the end of Day 2 we had **46 of 120 story points** (38 %) completed, all of them verifiable by a scripted
HTTP call rather than a screenshot of a mock. This essay reports the goal, the burn-up state, the running
evidence, the per-member check-ins, test results and the process data (PSP) for the block.

## 2. Sprint goal and what was committed

The sprint goal for the whole 8 days is: *“turn the Ver 3.0 prototype into a deployable web application whose
accounts, content, favourites and orders survive a restart, without redesigning the existing UI.”*
Block 1 targeted the half of that sentence that the UI cannot fake: **storage**.

| Issue | Item | Owner | SP | State at end of Day 2 |
| --- | --- | --- | --- | --- |
| #01 | Provision database `shanhai_travel`, application account, recover the lost `root` credential | 刘睿智 | 5 | done |
| #02 | Design the 17-table schema | 刘睿智 | 5 | done |
| #03 | Seed realistic content (9 destinations, 8 guides, 8 accounts, orders, comments, notices) | 刘睿智 / 何智铧 | 3 | done |
| #04 | One-click bootstrap and health check (`init-db.js`, `check-db.js`) | 刘睿智 | 3 | done |
| #05 | Audit the 13 pages and freeze the container-id / endpoint contract | 赵子涵 | 4 | done |
| #06–#07 | Shared front-end data layer (`api.js`) and session-aware navigation (`site.js`) | 赵子涵 | 7 | done |
| #08 | Express bootstrap, unified response envelope, JWT middleware | 刘睿智 | 8 | done |
| #09 | Auth routes (register / login / profile / password) | 刘睿智 | 7 | done |
| #10 | Catalogue routes (destinations with filter+date+sort+paging, detail, guides) | 刘睿智 | 10 | done — API side only |
| #27 | Smoke harness v0 (environment readiness) | 张泽新 | 2 of 5 | in progress |

**46 / 120 SP (38 %)** at the checkpoint; total scope unchanged at 120 SP — no scope creep in block 1.

## 3. Burn-up chart

![Burn-up chart, Sprint 1 checkpoint](burnup-sprint1.png)

*Figure 1 — Sprint burn-up at the end of Day 2 (Nov 22).* The coral dashed line is the frozen scope
(120 SP); the grey line is the ideal burn-up (15 SP/day); the solid green line is genuinely completed work
(18 SP on Nov 21, 46 SP on Nov 22). The dotted segment is the projection with the current velocity
(≈23 SP/day): at that rate the scope closes around Day 7, which is why block 2 can afford a two-day
front-end block without moving the release date.

## 4. Running evidence

The prototype screenshots are no longer evidence of anything — the point of this block is that the pages now
read from MySQL. The two captures below were taken on the running application (`http://localhost:3000`) with
the API server and MySQL service both up, and they only render because `/api/home` and
`/api/destinations` returned rows from the seeded tables.

![Home page fed by /api/home](../screenshots/01-home.jpg)

*Figure 2 — `home.html`. Eight recommendations, three guides, two notices and the platform counters
(9 destinations / 8 guides / 4 posts / 8 orders) all originate from `/api/home`. Before this block the same
grid was a hard-coded array in the page.*

![Destinations page fed by /api/destinations](../screenshots/02-destinations.jpg)

*Figure 3 — `destinations.html`. “找到 9 个景点” is the `total` field of the paginated response, and the six
cards below it are the first page of `items`; the filter chips translate into `region` / `category` query
parameters handled by SQL, not by JavaScript array filtering.*

The database itself is the third piece of evidence — the schema and data can be reproduced from a clean
machine with two commands:

```powershell
node scripts\init-db.js     # creates 17 tables, seeds content, synthesises 30 days of page views
node scripts\check-db.js    # -> [check-db] database ok: 17 tables, 9 destinations.
```

## 5. Code check-in records

The integration commits for this block are `bd00f8e` (database) and `3eb4043` (API). GitHub links:
`https://github.com/ZZH666-A11Y/shanhai-travel/commit/bd00f8e`,
`https://github.com/ZZH666-A11Y/shanhai-travel/commit/3eb4043`.
Because the team integrates on one branch, each issue maps to a commit **plus the file set that issue owns**;
the table below is the check-in record for every member of this block.

| Member | Issue | Commit | Files checked in | What the diff does |
| --- | --- | --- | --- | --- |
| 刘睿智 (backend) | #02 | `bd00f8e` | `database/schema.sql` | 17 tables in `utf8mb4_unicode_ci`, money as `DECIMAL(10,2)`, FKs on every child table, indexes on `slug`, `region`, `category`, `status` |
| 刘睿智 | #03 | `bd00f8e` | `database/seed.sql` | 9 destinations + 29 gallery rows + 18 tickets + 18 experiences + 9 packages + 7 hotels + 14 rooms + 4 addons + 8 guides + 4 posts + 17 comments + 7 orders + 8 accounts + 2 notices; bcrypt hashes inline |
| 刘睿智 | #04 | `bd00f8e` | `scripts/init-db.js`, `scripts/check-db.js` | multi-statement import runner, `--schema` flag, 30-day `page_views` synthesis, 16-table readiness probe |
| 刘睿智 | #08 | `3eb4043` | `backend/src/app.js`, `backend/src/db.js`, `backend/src/config.js`, `backend/src/utils/http.js`, `backend/src/middleware/auth.js` | connection pool, `{ok,message,data}` envelope, `ApiError`, JWT `optionalAuth/requireAuth/requireAdmin`, page-view logger, extension-less routing |
| 刘睿智 | #09 | `3eb4043` | `backend/src/routes/auth.js` | register (username 3–20 `[A-Za-z0-9_]`, bcrypt cost 10), login by username **or** e-mail, profile update, password change, `snake_case → camelCase` mapper |
| 刘睿智 | #10 | `3eb4043` | `backend/src/routes/catalog.js` | `/destinations` with 8 filters + paging, `/destinations/:id` aggregate, comment insert with rating recalculation, `/guides`, `/guides/:id` with view counter, `/catalog`, `/home`, `/ai/plan` rule engine |
| 赵子涵 (frontend) | #05 | `bd00f8e` (audit recorded in `docs/API.md`) | `docs/API.md` (contract half) | inventory of 13 pages: every container id, every interaction the API must feed, every `data-*` attribute the prototype used |
| 赵子涵 | #06 | `8fa743b` | `frontend/js/api.js` | `SH.session` (token/user in `localStorage`), `SH.api()` fetch wrapper with 401 auto-clear, `SH.API.*` business methods, `SH.toast`, `SH.money`, `SH.img`, `SH.fmtDate` |
| 赵子涵 | #07 | `8fa743b` | `frontend/js/site.js` | mounts the avatar/nickname/logout group into `a[data-session-login]`, `SH.site.guard('user'|'admin')`, background token refresh |
| 张泽新 (test) | #27 | (work in progress) | `scripts/smoke-api.ps1` (first 12 cases) | health, home, destinations, detail, guides, catalog, AI plan, login happy/sad path |
| 何智铧 (test) | #03 | `bd00f8e` | `database/seed.sql` (content half) | wrote and proof-read the Chinese copy of 8 guides, 4 posts, 17 comments and 2 notices so that the seeded database reads like a real site |

## 6. Test results for this block

| Check | Method | Result |
| --- | --- | --- |
| Schema completeness | `SHOW TABLES` after `init-db.js` | 17 tables; every FK resolves |
| Seed volume | `SELECT COUNT(*)` per table | matches the values listed in §5 (#03) |
| Account usability | login all 8 seeded accounts | 8/8 succeed, bcrypt cost 10 ≈ 62 ms per verify |
| API envelope | 12 smoke cases | 10 × 200, 1 × 401 (wrong password), 1 × 200 (login) |
| Chinese round-trip | insert and re-read `洱海` / `苍山` | byte-identical after `utf8mb4` |

No regressions were possible yet — this block created the baseline.

## 7. Process data (PSP)

| Member | Phase | Task | Est. (h) | Actual (h) | % of own effort |
| --- | --- | --- | --- | --- | --- |
| 刘睿智 | Plan | Schema design, entity relationships, naming conventions | 1.5 | 2.0 | 14 % |
| 刘睿智 | Design | Credential recovery plan for the existing MySQL instance | 1.0 | 2.5 | 18 % |
| 刘睿智 | Code | `schema.sql` + `seed.sql` (17 tables, ~120 seed rows) | 4.0 | 3.5 | 25 % |
| 刘睿智 | Code | `init-db.js` / `check-db.js` | 1.5 | 1.5 | 11 % |
| 刘睿智 | Code | Express skeleton + auth + catalogue routes | 3.5 | 3.5 | 25 % |
| 刘睿智 | Test | Manual call-through of every new endpoint | 1.0 | 1.0 | 7 % |
| **刘睿智 subtotal** | | | **12.5** | **14.0** | **100 %** |
| 赵子涵 | Plan | Page-by-page audit of the 13 prototype pages | 2.0 | 2.5 | 28 % |
| 赵子涵 | Design | Endpoint ↔ container-id contract, naming of `SH.API.*` | 1.5 | 1.5 | 17 % |
| 赵子涵 | Code | `api.js` (session, fetch wrapper, 40+ methods) | 3.0 | 3.0 | 33 % |
| 赵子涵 | Code | `site.js` (nav mounting, guard) | 1.5 | 1.5 | 17 % |
| 赵子涵 | Test | Console-level verification on 3 pages | 0.5 | 0.5 | 5 % |
| **赵子涵 subtotal** | | | **8.5** | **9.0** | **100 %** |
| 张泽新 | Plan | Test strategy for a 3-tier app; environment checklist | 1.5 | 2.0 | 40 % |
| 张泽新 | Code | `smoke-api.ps1` harness (assertion helper, token handling) | 2.5 | 2.0 | 40 % |
| 张泽新 | Test | Run block-1 cases, report first defects B-01/B-02 | 1.0 | 1.0 | 20 % |
| **张泽新 subtotal** | | | **5.0** | **5.0** | **100 %** |
| 何智铧 | Design | Content plan for seed data (destinations, guides, posts) | 1.0 | 1.2 | 30 % |
| 何智铧 | Code | Chinese copy for 8 guides / 4 posts / 17 comments / 2 notices | 2.0 | 2.0 | 50 % |
| 何智铧 | Test | Copy proof-reading inside the rendered pages | 0.8 | 0.8 | 20 % |
| **何智铧 subtotal** | | | **3.8** | **4.0** | **100 %** |
| **Block total** | | | **29.8** | **32.0** | — |

Aggregate effort share: 刘睿智 44 %, 赵子涵 28 %, 张泽新 16 %, 何智铧 12 % — close to the 40/30/15/15
plan; 刘睿智 absorbed the extra hours that the credential recovery cost.

## 8. Discussion: the two difficulties that shaped this block

**(a) The database already existed, but nobody knew its password.** The obvious escape hatch —
`mysqld --skip-grant-tables` — is unusable on MySQL 8.0.46: with grant tables skipped, the server refuses to
open a TCP listener at all (`[ERROR] [MY-010131] TCP/IP, --shared-memory, or --named-pipe should be configured
on NT OS`), so the client cannot connect even though the process is alive. Passing `--skip-networking=0` makes
it worse: the flag is parsed as *enabling* skip-networking. The route that worked was a temporary server
started with `--init-file`, whose single statement is `ALTER USER 'root'@'localhost' IDENTIFIED BY '…';`,
followed by `mysqladmin shutdown` and a normal service restart. A related trap: the init-file fails silently
per statement — the first failing statement is skipped and the remaining ones are never executed — which
initially looked like "the password was not changed".

**(b) Prepared statements cannot parameterise `LIMIT`.** `mysql2`'s `pool.execute` sends real prepared
statements, and MySQL rejects `LIMIT ?` at prepare time. Because every query in this project goes through
`pool.execute` (deliberate — it removes an entire class of SQL injection), paging had to interpolate the two
integers after casting them with `Number()`/`Math.min`. This is now a written convention in `使用报告.md`
§3, because the next person to add a paged endpoint will otherwise hit `ER_WRONG_ARGUMENTS` again.

A third, smaller lesson worth recording: verifying a *write* endpoint by re-reading it with
`WHERE id = LAST_INSERT_ID()` is not safe behind a connection pool — the second query may run on a different
connection and return somebody else's row. Capturing `insertId` from the write itself is the only correct
pattern.

## 9. Plan for the next block (Nov 23–24)

1. Finish the remaining API surface: social (posts, comments, favourites), booking (transactional order
   creation, mock payment, cancel/refund), upload, admin CRUD, insights aggregation (#11–#15).
2. Migrate the first batch of pages — home, destinations, destination detail, guides/guide detail, login,
   favourites — from hard-coded arrays to `SH.API.*` (#16–#19, #25).
3. Keep the acceptance sheet growing in parallel with the pages, so that no page is declared done without a
   case in the test report.
4. Target for the Day-4 checkpoint: **82 / 120 SP (68 %)**.
