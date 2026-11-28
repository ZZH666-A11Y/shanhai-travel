# Sprint Essay 3 — Closing the Last Pages and Proving They Work

> **Project:** ShanHai-Travel (山海行, an online travel platform) · **Team:** GOAT_666
> **Sprint:** 8 days, 2026-11-21 → 2026-11-28 · **Essay 3 of 4** — Sprint days 5–6 (Nov 25–26)
> **Course objective covered:** CO3 — apply engineering process to a real, incrementally delivered system
> **Repository:** <https://github.com/ZZH666-A11Y/shanhai-travel>

---

## 1. Abstract

By the end of Day 4 every public page was live, but the application still had a hole in the middle: the
account centre, the publishing flow, the booking wizard, the admin console and the analytics dashboard were
still the prototype's static screens, and the only authentication residue left in the codebase lived in
`admin.html`. Block 3 closed those five pages, deleted the last demo state, and — more importantly — turned
ad-hoc clicking into an artefact: an 18-case manual acceptance sheet, a 43-assertion automated suite, a
defect log with six entries and a screenshot set that a reader can audit without running anything.
At the Day-6 checkpoint the sprint stands at **108 of 120 story points (90 %)**.

## 2. What was committed in this block

| Issue | Item | Owner | SP | State at end of Day 6 |
| --- | --- | --- | --- | --- |
| #14 | Admin CRUD (destinations, guides, posts, notices) + user role/status | 刘睿智 | 6 | done |
| #15 | Insights aggregation with zero-filled daily series (7 / 30 / 90) | 刘睿智 | 3 | done |
| #20 | Booking wizard, 3 steps, live totals, real order number, mock payment | 赵子涵 | 8 | done |
| #21 | Profile centre: overview, orders, stories, favourites, settings, password | 赵子涵 | 8 | done |
| #22 | Publish page: cover + gallery upload, draft/publish, edit | 赵子涵 | 5 | done |
| #23 | Admin console UI: five tabs, CRUD dialogs, CSV export | 赵子涵 | 3 | done |
| #24 | Insights dashboard: range switch, bars, donut, rankings, CSV | 赵子涵 | 4 | done |
| #26 | Remove every `localStorage` demo key | 赵子涵 | 3 | done |
| #28 | Manual acceptance sheet, 18 cases | 张泽新 | 4 | done |
| #30 | Robustness: long content, empty states, small viewport | 何智铧 | 3 | done |

Block 3 added **26 SP**, taking the sprint to **108/120 SP (90 %)**.

## 3. Burn-up chart

![Burn-up chart, Sprint 3 checkpoint](burnup-sprint3.png)

*Figure 1 — Sprint burn-up at the end of Day 6 (Nov 26).* 108 SP against an ideal of 90 SP: the scope is now
**18 SP ahead** and the projection closes on Day 7, leaving the whole final day for documentation and a
clean-machine acceptance run. Velocity in this block (13 SP/day) is lower than in block 2, which is expected —
the remaining items were the two largest pages (booking and profile) plus the test freeze.

## 4. Running evidence

![Booking wizard step 1](../screenshots/04-booking.jpg)

*Figure 2 — `booking.html?destinationId=1`.* Step 1 of the wizard: package, dates, guests, ticket picker,
room type and add-ons, with the price summary on the right recomputed on every change
(¥1 280 × 2 + ¥120 add-on − ¥200 early-bird = ¥2 480). Nothing on this page is stored in the browser except a
deliberate demo counter for "remaining rooms".

![Profile centre, orders tab](../screenshots/08b-profile-orders.jpg)

*Figure 3 — `profile.html`, orders tab.* Each row is an `orders` record joined with its `order_items`; the
"支付" button issues `POST /api/orders/:id/pay` and the chip flips from 待支付 to 待出行, while "申请退订" on a
paid order moves it to `refunded`. The top card ("下一段旅程") is the earliest paid order plus a day counter.

![Publish page](../screenshots/09-publish.jpg)

*Figure 4 — `publish.html`.* Cover upload, body editor with live word count and reading-time estimate, up to
nine gallery images, up to five tags, "save draft" and "publish". Saving uploads through
`POST /api/upload` and then writes the post through `POST /api/posts`, with the cover forced to
`images[0]` so that the boundary rule from block 2 holds.

![Admin console](../screenshots/11-admin.jpg)

*Figure 5 — `admin.html`.* Seven counters, revenue card (mock payments only), recent orders and recent users,
plus five management tabs. Deleting a destination that already has orders is refused by the server with 409
and the UI explains why instead of failing silently.

![Insights dashboard](../screenshots/12-insights.jpg)

*Figure 6 — `insights.html`.* Totals 1 596 visits / 7 ticket orders / ¥4 096 mock revenue / 8 users, a
30-bar trend chart, a category donut built with `conic-gradient`, a region ranking and a top-6 list, all
computed server-side from `page_views` and `orders`.

## 5. Code check-in records

Integration commit for this block: `a03bef9` — `docs(ops): add API reference, deployment guide and running
screenshots`. Link: `https://github.com/ZZH666-A11Y/shanhai-travel/commit/a03bef9`.
The five page rewrites landed inside `8fa743b`, which was amended during review so that the front-end tree is
complete at one commit; the timestamp of a squashed commit is not evidence of when a page was written, the
file diff is.

| Member | Issue | Commit | Files checked in | What the diff does |
| --- | --- | --- | --- | --- |
| 刘睿智 | #14 | `3eb4043` | `backend/src/routes/admin.js` | overview KPIs, destination CRUD with 409 guard on orders, guide/post status updates, notice CRUD, user role/status update (self-demotion blocked) |
| 刘睿智 | #15 | `3eb4043` | `backend/src/app.js` (insights router) | SQL aggregation per day / category / region, JS zero-fill so a quiet day still returns a point, `range` clamped to 7 / 30 / 90 |
| 赵子涵 | #20 | `8fa743b` | `frontend/booking.html`, `frontend/js/page-booking.js` | replaced 418 lines of local-stock demo logic with a 26 KB module: catalogue load, room-type filtering through `hotels.city`, live totals, order creation + mock pay, real `order_no` in the success modal |
| 赵子涵 | #21 | `8fa743b` | `frontend/profile.html`, `frontend/js/page-profile.js` | five tabs, lazy loading, order state actions, story list with delete, favourites with unfavourite, settings form, real password change |
| 赵子涵 | #22 | `8fa743b` | `frontend/publish.html`, `frontend/js/page-publish.js` | cover/gallery upload, draft vs publish, `?id=` edit mode, word/reading-time counters, post-publish deep link |
| 赵子涵 | #23 | `8fa743b` | `frontend/admin.html` | five tabs, create/edit dialogs, CSV export with UTF-8 BOM (7 sections, 56 rows) |
| 赵子涵 | #24 | `8fa743b` | `frontend/insights.html` | range tabs, bar chart drawn with divs, donut with `conic-gradient`, region ranking, CSV export |
| 赵子涵 | #26 | `8fa743b` | all 13 HTML files | `sh_role` / `sh_demo_role` / `用户名` references removed; `SH.session.clear()` also purges the legacy keys |
| 张泽新 | #28 | `a03bef9` | `docs/sprint/test-report.md` | 18 manual cases with expected/actual, environment sheet, defect log, reproduction commands |
| 何智铧 | #30 | `a03bef9` | `docs/screenshots/03b`, `07`, `08`, `13` | robustness captures: empty favourites, empty orders, a 6 000-character guide body, a 1 280 px-wide viewport |

## 6. Test results for this block

Full detail lives in [`test-report.md`](test-report.md); the summary:

| Suite | Cases | Pass | Fail | Blocked |
| --- | --- | --- | --- | --- |
| Automated API (`scripts/smoke-api.ps1`) | 43 | 43 | 0 | 0 |
| Manual acceptance (13 pages) | 18 | 18 | 0 | 0 |
| Regression after defect fixes | 43 + 18 | — | 0 | 0 |

Defects found in this block and closed the same day:

| ID | Symptom | Root cause | Fix |
| --- | --- | --- | --- |
| B-03 | Insights dashboard was all zeros | `page_views` empty — the logging middleware had never seen a request before seeding | `init-db.js` synthesises 30 days / 1 596 rows; the API zero-fills the series |
| B-05 | `admin.html` still authenticated through `localStorage.sh_role` | last page not migrated | `SH.site.guard('admin')` + five legacy keys deleted |
| B-06 | `PUT /api/admin/users/:id {status:'disabled'}` wrote nothing | backend enumerates `active` / `banned` only | UI offers exactly those values, backend asserts them |

Also verified as *not* defects, after investigation: the booking page intentionally keeps a client-side
counter for "rooms left" (a demo affordance, documented in `使用报告.md` §4.4); and
`/api/insights/overview` is deliberately unauthenticated because the dashboard is a public-facing
"platform activity" page.

## 7. Process data (PSP)

| Member | Phase | Task | Est. (h) | Actual (h) | % of own effort |
| --- | --- | --- | --- | --- | --- |
| 刘睿智 | Code | `admin.js` (6 endpoints + guards) | 2.5 | 2.8 | 30 % |
| 刘睿智 | Code | Insights aggregation + zero-fill | 1.5 | 1.6 | 17 % |
| 刘睿智 | Fix | B-03 page-view synthesis in `init-db.js` | 1.0 | 1.2 | 13 % |
| 刘睿智 | Fix | B-06 status enumeration + assertion | 0.5 | 0.4 | 4 % |
| 刘睿智 | Test | Admin endpoint call-through (12 cases) | 1.5 | 1.5 | 16 % |
| 刘睿智 | Review | Read every front-end diff before the integration commit | 2.0 | 1.9 | 20 % |
| **刘睿智 subtotal** | | | **9.0** | **9.4** | **100 %** |
| 赵子涵 | Code | `booking.html` + `page-booking.js` | 3.5 | 4.0 | 27 % |
| 赵子涵 | Code | `profile.html` + `page-profile.js` | 3.5 | 3.8 | 26 % |
| 赵子涵 | Code | `publish.html` + `page-publish.js` | 2.5 | 2.4 | 16 % |
| 赵子涵 | Code | `admin.html` (5 tabs + export) | 3.0 | 3.2 | 22 % |
| 赵子涵 | Code | `insights.html` charts | 1.5 | 1.3 | 9 % |
| **赵子涵 subtotal** | | | **14.0** | **14.7** | **100 %** |
| 张泽新 | Design | Acceptance sheet structure (18 cases, given/when/then) | 1.0 | 1.0 | 15 % |
| 张泽新 | Test | Execute 18 cases, log 3 defects | 3.0 | 3.4 | 51 % |
| 张泽新 | Test | Retest + full regression run | 1.5 | 1.4 | 21 % |
| 张泽新 | Write | Test report (6 sections) | 1.0 | 0.9 | 13 % |
| **张泽新 subtotal** | | | **6.5** | **6.7** | **100 %** |
| 何智铧 | Test | Long-content and empty-state probing | 1.5 | 1.7 | 35 % |
| 何智铧 | Test | Viewport matrix 1 280 / 1 024 / 768 px | 1.0 | 1.2 | 25 % |
| 何智铧 | Test | Screenshot set (18 captures, annotated) | 2.0 | 1.9 | 40 % |
| **何智铧 subtotal** | | | **4.5** | **4.8** | **100 %** |
| **Block total** | | | **34.0** | **35.6** | — |

Aggregate share: 赵子涵 41 %, 刘睿智 26 %, 张泽新 19 %, 何智铧 13 %.

## 8. Discussion: what testing actually found

**(a) The most damaging bug was an empty table, not a broken query.** The dashboard rendered a flat zero line
and the team's first instinct was a chart bug. The chart was fine; `page_views` had no rows because the
logging middleware only writes when a page is requested with `Accept: text/html`, and the database had been
created after the last browsing session. The lesson is that an aggregation endpoint is only as trustworthy as
its input volume, and `init-db.js` now owns the responsibility of producing realistic history.

**(b) Escaping is a rendering decision, not a storage decision.** `guide-detail.html` renders post bodies that
users typed. The prototype pasted `innerHTML` directly; the migrated page runs the text through `SH.esc`
first and then splits on blank lines to emit `<p>` elements. The probe `<script>alert(1)</script>` now appears
as literal text — verified as case U14. Storing raw HTML was kept deliberately (the editor is WYSIWYG), so
the boundary that matters is the one at render time.

**(c) An acceptance case that cannot fail is not a case.** The first draft of the manual sheet contained
"open the page and check it looks right" for three pages. Rewriting those into counted assertions
("`#recommendGrid` must contain 8 children, one of them with `md:col-span-2`") is what turned the sweep into a
regression tool: it found the admin residue (B-05) and the empty-state gap on `favorites.html` within one run.

**(d) Evidence discipline.** Screenshots taken from a page whose data came from `localStorage` prove nothing
about the API. Every capture in `docs/screenshots/` was taken with the server and database up, after
`init-db.js`, and is reproducible from the commands in the test report. Two captures were discarded because
they showed a stale browser session (a header displaying the admin identity while the rest of the page was
rendered for a normal user) — the fix was to set the token explicitly before each capture rather than reuse a
tab.

## 9. Plan for the next block (Nov 27–28)

1. Write the operator-facing documentation: `README.md`, `使用报告.md`, `docs/API.md`, `docs/DEPLOY.md`
   (#31, #32).
2. Add the one-click launcher `scripts/start-local.bat` and verify it on a machine where MySQL is stopped.
3. Clean-machine acceptance: clone → `init-db.js` → `start-local.bat` → walk the 13 pages (#34).
4. Retrospective, PSP consolidation and the final two essays.
5. Target for Day 8: **120 / 120 SP (100 %)**.
