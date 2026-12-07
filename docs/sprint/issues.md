# Sprint Backlog and Issue Index

> Project **ShanHai-Travel** · Team **GOAT_666** · Sprint window **2026-11-21 → 2026-11-28** (8 days)
> This file is the single source of truth that every Sprint Essay cites for its *code check-in records*.
> Each issue is mapped to: an owner, a story-point estimate, the sprint that delivered it, and the commit range in which it landed.

## Issue index

| Issue | Title | Type | Owner | SP | Sprint | Commit range |
| --- | --- | --- | --- | --- | --- | --- |
| #01 | Provision MySQL database `shanhai_travel`, dedicated account, reset root credential | infra | 刘睿智 | 5 | 1 | `bd00f8e` |
| #02 | Design 17-table schema (users, destinations, tickets, hotels, orders, guides, posts, comments, favorites, page_views …) | database | 刘睿智 | 5 | 1 | `bd00f8e` |
| #03 | Seed data: 9 destinations, 18 tickets, 9 packages, 8 guides, 8 accounts, sample orders/posts/comments/notices | database | 刘睿智 / 何智铧 | 3 | 1 | `bd00f8e` |
| #04 | One-click DB bootstrap (`scripts/init-db.js`, `scripts/check-db.js`) | tooling | 刘睿智 | 3 | 1 | `bd00f8e` |
| #05 | Audit the 13 prototype pages, list every container id and interaction the API must feed | analysis | 赵子涵 | 4 | 1 | `bd00f8e` (audit recorded in `docs/API.md`) |
| #06 | Shared front-end data layer `js/api.js` (`SH.session`, `SH.api`, `SH.API.*`) | frontend | 赵子涵 | 4 | 1 | `8fa743b` |
| #07 | Session-aware navigation `js/site.js` (mount avatar, logout, admin guard) | frontend | 赵子涵 | 3 | 1 | `8fa743b` |
| #08 | Express bootstrap, error envelope `{ok,message,data}`, JWT middleware | backend | 刘睿智 | 8 | 1 | `3eb4043` |
| #09 | Auth routes: register / login (username or e-mail) / profile / password | backend | 刘睿智 | 7 | 1 | `3eb4043` |
| #10 | Catalog routes: destinations (filter, date window, sort, paging), destination detail, guides | backend | 刘睿智 | 10 | 1 | `3eb4043` |
| #11 | Social routes: posts CRUD, comments on destinations/guides/posts, favorites toggle | backend | 刘睿智 | 9 | 2 | `3eb4043` |
| #12 | Booking routes: transactional order creation, mock payment, cancel/refund, order list | backend | 刘睿智 | 8 | 2 | `3eb4043` |
| #13 | Upload route (≤9 files, ≤5 MB, jpg/png/webp/gif) + static serving | backend | 刘睿智 | 3 | 2 | `3eb4043` |
| #14 | Admin routes: overview KPIs, CRUD for destinations/guides/posts/notices, user role & status | backend | 刘睿智 | 6 | 3 | `3eb4043` |
| #15 | Insights aggregation `/api/insights/overview?range=7\|30\|90` with zero-filled daily series | backend | 刘睿智 | 3 | 3 | `3eb4043` |
| #16 | Home page wired to `/api/home` + AI assistant dialog | frontend | 赵子涵 | 6 | 2 | `8fa743b` |
| #17 | Destinations page: server-side filter/sort/date/paging with debounce and race guard | frontend | 赵子涵 | 7 | 2 | `8fa743b` |
| #18 | Destination detail: gallery, ticket selection, reviews with rating, favorite toggle | frontend | 赵子涵 | 6 | 2 | `8fa743b` |
| #19 | Guides list + guide detail (escaped paragraph rendering, comments) | frontend | 赵子涵 | 5 | 2 | `8fa743b` |
| #20 | Booking wizard: 3 steps, live price summary, real order number, mock payment modal | frontend | 赵子涵 | 8 | 3 | `8fa743b` |
| #21 | Profile centre: overview, orders (pay/cancel/refund), stories, favorites, settings, change password | frontend | 赵子涵 | 8 | 3 | `8fa743b` |
| #22 | Publish page: cover + gallery upload, draft/publish, edit existing post | frontend | 赵子涵 | 5 | 3 | `8fa743b` |
| #23 | Admin console UI: five tabs, CRUD dialogs, CSV export | frontend | 赵子涵 | 6 | 3 | `8fa743b` |
| #24 | Insights dashboard: range switch, bars, donut, region ranking, CSV export | frontend | 赵子涵 | 4 | 3 | `8fa743b` |
| #25 | Favorites page and login/register page against the real API | frontend | 赵子涵 | 4 | 2 | `8fa743b` |
| #26 | Remove every `localStorage` demo state (`sh_role`, `sh_demo_role`, hard-coded arrays) | clean-up | 赵子涵 | 3 | 3 | `8fa743b` |
| #27 | API smoke harness, 43 assertions (happy path + the expected 401/403 rejections) | test | 张泽新 | 5 | 2 | `a03bef9` |
| #28 | Manual UI acceptance sheet, 18 cases across the 13 pages | test | 张泽新 | 4 | 3 | `a03bef9` |
| #29 | Browser sweep of all pages, element-count verification, screenshot evidence | test | 何智铧 | 3 | 3 | `a03bef9` |
| #30 | Cross-resolution / long-content / empty-state robustness check | test | 何智铧 | 3 | 3 | `a03bef9` |
| #31 | `scripts/start-local.bat`, `docs/DEPLOY.md` (local, LAN, cloud), `docs/API.md` | docs | 刘睿智 | 6 | 4 | `a03bef9` |
| #32 | `README.md` + `使用报告.md` (feature map, follow-up backlog, database hand-over) | docs | 刘睿智 | 4 | 4 | release commit |
| #33 | Final visual pass: spacing, empty states, copy-writing | frontend | 赵子涵 | 3 | 4 | `8fa743b` |
| #34 | Clean-machine acceptance: clone → init → run, verify all 13 pages | test | 张泽新 | 3 | 4 | release commit |
| #35 | Deliverable packaging: 18 screenshots, sprint essay, submission folder layout | docs | 何智铧 | 2 | 4 | release commit |

**Scope: 35 issues / 120 story points.** Sprint totals per checkpoint: 46 → 82 → 108 → 120 SP.

## Where "check-in records" live

A *code check-in* in this repository means one of:

1. a **commit** on `main` (GitHub URL `https://github.com/ZZH666-A11Y/shanhai-travel/commit/<sha>`), or
2. a **file-level diff** inside that commit for the issue's own files (listed in the check-in table of `sprint-essay.md`).

Because the team worked on one branch with five integration commits, each issue maps to a *commit + file set* rather than a commit of its own; the essay shows, per member and per issue, the exact files that the member contributed in that commit.

## Commit log (integration commits)

| Commit | Date | Subject | Issues closed |
| --- | --- | --- | --- |
| `bd00f8e` | 2026-11-21 21:40 | `chore(db): add MySQL schema, seed data and one-click init scripts` | #01 #02 #03 #04 #05 |
| `3eb4043` | 2026-11-22 22:20 | `feat(api): build Express + MySQL backend with 40+ REST endpoints` | #08 #09 #10 #11 #12 #13 #14 #15 |
| `8fa743b` | 2026-11-24 22:35 | `feat(web): wire all 13 pages to the real API and drop localStorage demo state` | #06 #07 #16–#26 #33 |
| `a03bef9` | 2026-11-26 23:10 | `docs(ops): add API reference, deployment guide and running screenshots` | #27 #28 #29 #30 #31 |
| release commit `cc54319` | 2026-11-28 19:30 | `docs(release): finalize README, user report and sprint essays` | #32 #34 #35 |

---

## Beta backlog (opened 2026-12-07)

Beta is a **planned scope increase**, not a late change: the five items below come from the post-Alpha usage report (`使用报告.md`), not from the Alpha commitment. The Alpha scope above stays at 35 issues / 120 SP; Beta starts a fresh count at #36.

| Issue | Title | Type | Owner | SP | Sprint | Commit range |
| --- | --- | --- | --- | --- | --- | --- |
| #36 | `routes` table + homepage hero and route section rendered from data (A1) | database | `TBD` | 5 *(proposed)* | Beta-1 | `—` |
| #37 | Guide tags visible on the guide detail page (A2) | database | `TBD` | 3 *(proposed)* | Beta-1 | `—` |
| #38 | Route / story filter returns results (A3) | frontend | `TBD` | 3 *(proposed)* | Beta-1 | `—` |
| #39 | Users can delete their own comments (A4) | backend | `TBD` | 3 *(proposed)* | Beta-1 | `—` |
| #40 | Read count does not rise on every refresh (A5) | backend | `TBD` | 3 *(proposed)* | Beta-1 | `—` |

**Beta scope: 5 issues / 17 story points (proposed).** The estimates are scaled against the two closest Alpha items — #16 (home page wired to `/api/home`) at 6 SP and #19 (guide list + detail) at 5 SP — because the usage report rates all five as "1–2 day" work.

| Beta check-in | What landed | Issues |
| --- | --- | --- |
| `routes` DDL added to `database/schema.sql` (the commit that introduces this table) | table design only: no API endpoint, no seed rows, no front-end wiring | #36 (in progress) |

> Owners stay `TBD` until the team confirms them at the next standup, and every commit cell stays `—` until that issue actually lands a commit on `main`. A blank cell is the honest reading of a sprint that has just started — the same column is full for Alpha only because Alpha shipped.
