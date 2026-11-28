# Sprint Essay 2 — From Static Prototype to a Live Application

> **Project:** ShanHai-Travel (山海行, an online travel platform) · **Team:** GOAT_666
> **Sprint:** 8 days, 2026-11-21 → 2026-11-28 · **Essay 2 of 4** — Sprint days 3–4 (Nov 23–24)
> **Course objective covered:** CO3 — apply engineering process to a real, incrementally delivered system
> **Repository:** <https://github.com/ZZH666-A11Y/shanhai-travel>

---

## 1. Abstract

Block 1 gave the system a database and an API; block 2 made the browser use them. Over two days the team
finished the transactional half of the backend (orders, mock payment, uploads, admin CRUD, analytics
aggregation) and rewired the six most-visited pages — home, destinations, destination detail, guides,
guide detail, login and favourites — so that every number and every card on screen comes from an HTTP
response. The visible result is unspectacular by design: the pages look the same as the prototype. The
invisible result is that a page refresh no longer erases the user's session, favourites or orders.
At the Day-4 checkpoint the sprint stands at **82 of 120 story points (68 %)**, ahead of the ideal line.

## 2. What was committed in this block

| Issue | Item | Owner | SP | State at end of Day 4 |
| --- | --- | --- | --- | --- |
| #11 | Posts CRUD, comments (destination / guide / post), favourite toggle | 刘睿智 | 9 | done |
| #12 | Transactional order creation, mock payment, cancel/refund, order list | 刘睿智 | 8 | done |
| #13 | Upload route (≤9 files, ≤5 MB, 4 MIME types) + static serving | 刘睿智 | 3 | done |
| #16 | Home page on `/api/home` + AI assistant dialog | 赵子涵 | 6 | done |
| #17 | Destinations page: server-side filter / date window / sort / paging | 赵子涵 | 7 | done |
| #18 | Destination detail: gallery, ticket picker, reviews, favourite | 赵子涵 | 6 | done |
| #19 | Guides list + detail (escaped rendering, comments) | 赵子涵 | 5 | done |
| #25 | Favourites page + real login / register page | 赵子涵 | 4 | done |
| #27 | Automated smoke suite, 43 assertions | 张泽新 | 3 of 5 | done (expanded from 12) |
| #29 | First browser sweep and screenshot evidence | 何智铧 | 1.5 of 3 | started |

Block 2 added **36 SP**, taking the sprint to **82/120 SP (68 %)**.

## 3. Burn-up chart

![Burn-up chart, Sprint 2 checkpoint](burnup-sprint2.png)

*Figure 1 — Sprint burn-up at the end of Day 4 (Nov 24).* Completed work (solid green) reached 82 SP against
an ideal of 60 SP, so the project is **22 SP ahead** of plan; the projection (dotted) now finishes the scope
on Day 7 and leaves Day 8 entirely for release work. Scope is still 120 SP, unchanged since Day 1.

## 4. Running evidence

![Destination detail page rendering database rows](../screenshots/03-destination-detail.jpg)

*Figure 2 — `destination-detail.html?id=1`.* The gallery (4 images), ticket list (2 types with prices),
experience list (2), review list (3) and the ¥1 280 price tag all come from one aggregate response
(`GET /api/destinations/1`); the favourite heart above the title issues
`POST /api/favorites/toggle {targetType:'destination', targetId:1}` and the button label flips without a
page reload.

![Guides list](../screenshots/05-guides.jpg)

*Figure 3 — `guides.html`.* Eight cards, each with author, destination and reading time, produced by a join
between `guides`, `users` and `destinations` on the server. The prototype had these eight cards hard-coded but
had no detail page that could open them; the id passed in the URL is now a real primary key.

![Login page](../screenshots/10-login.jpg)

*Figure 4 — `login.html` after the rewrite.* The fake "SMS code" countdown is gone; what remains is a real
credential form posting to `/api/auth/login`, which returns a JWT stored in `localStorage` and used by every
subsequent request. The two demo buttons only fill the fields — they do not authenticate anything by
themselves, which is the difference between a demo affordance and a demo *implementation*.

## 5. Code check-in records

Integration commits for this block: `3eb4043` (API completion) and `8fa743b` (front-end integration).
Links: `https://github.com/ZZH666-A11Y/shanhai-travel/commit/3eb4043`,
`https://github.com/ZZH666-A11Y/shanhai-travel/commit/8fa743b`.

| Member | Issue | Commit | Files checked in | What the diff does |
| --- | --- | --- | --- | --- |
| 刘睿智 | #11 | `3eb4043` | `backend/src/routes/social.js` | `/posts` list (mine / status / destination / keyword / paging), detail with view counter, create/update/delete, comment insert on three target types, `/favorites` list with flattened `dest_*` / `guide_*` / `post_*` columns, `/favorites/toggle` |
| 刘睿智 | #12 | `3eb4043` | `backend/src/routes/booking.js` | `POST /orders` inside `withTransaction` (orders + order_items), `order_no` = `SH` + timestamp + counter, `POST /orders/:id/pay` (status → `paid`, writes `pay_method` / `paid_at`, returns `mock:true`), `POST /orders/:id/cancel` (`pending → cancelled`, `paid → refunded`), `GET /orders` with nested items |
| 刘睿智 | #13 | `3eb4043` | `backend/src/routes/upload.js` | multer disk storage under `frontend/uploads`, 9-file limit, 5 MB limit, jpg/png/webp/gif allow-list, `{urls, files}` response |
| 赵子涵 | #16 | `8fa743b` | `frontend/home.html` | `#recommendGrid` (8 cards, featured card spans 2 columns), `#guideGrid` (3), `#noticeBar`, four counter elements, `#aiSection` calling `SH.API.aiPlan` |
| 赵子涵 | #17 | `8fa743b` | `frontend/destinations.html`, `frontend/js/page-destinations.js` | 384-line ES5 module: `pageSize=6`, 300 ms debounce, `seq` race guard, date window, three sort modes, card template reusing the prototype's Tailwind classes |
| 赵子涵 | #18 | `8fa743b` | `frontend/destination-detail.html` | removed 21 KB of demo script and the dead controls it animated (fake ticket stock, gallery filter chips), kept gallery/tickets/experiences/reviews and bound them to the aggregate response |
| 赵子涵 | #19 | `8fa743b` | `frontend/guides.html`, `frontend/guide-detail.html` | type filter (guide / story), keyword search, detail rendering with `SH.esc` + paragraph split on blank lines, comment form |
| 赵子涵 | #25 | `8fa743b` | `frontend/favorites.html`, `frontend/login.html` | favourites grid with type filter and unfavourite; login page with real credential flow, `?next=` whitelist redirect, register tab (username + display name + e-mail) |
| 张泽新 | #27 | `a03bef9` | `scripts/smoke-api.ps1` | expanded from 12 to 37 API assertions + 6 page assertions; assertion helper writes a `Name/Status/Msg/Data` table and a `TOTAL/FAIL` summary line |
| 何智铧 | #29 | `a03bef9` | `docs/screenshots/01-home.jpg`, `02-destinations.jpg`, `03-destination-detail.jpg` | annotated captures used in this essay; each one records the state of a *running* system, not a mock-up |

## 6. Test results for this block

| Suite | Cases | Pass | Fail | Notes |
| --- | --- | --- | --- | --- |
| Automated API (`smoke-api.ps1`) | 43 | 43 | 0 | three cases are expected rejections: wrong password → 401, anonymous favourites → 401, non-admin overview → 403 |
| Manual UI, batch 1 | 11 | 10 | 1 | U6 (date window) first failed — see B-04 below |
| Regression after fixes | 43 + 11 | — | 0 | re-run on Nov 24 22:50 |

Two defects were found and closed inside this block:

* **B-04 — booking page listed three room types but priced "1 room".** The room query filtered on
  `hotel_rooms.city`, a column that does not exist; city lives on `hotels`. Fixed by joining
  `hotel_rooms → hotels` and ordering by price, so the base room is the cheapest and the "upgrade" delta is
  never negative.
* **B-05 (found early, closed in block 3) — `admin.html` was still authenticating through
  `localStorage.sh_role`.** It was the last page with a demo identity; the finding is recorded here because
  the sweep that produced it belongs to this block.

## 7. Process data (PSP)

| Member | Phase | Task | Est. (h) | Actual (h) | % of own effort |
| --- | --- | --- | --- | --- | --- |
| 刘睿智 | Design | Order state machine and the shape of the order payload | 1.0 | 1.0 | 9 % |
| 刘睿智 | Code | `social.js` (posts / comments / favourites) | 3.0 | 3.5 | 32 % |
| 刘睿智 | Code | `booking.js` (transaction, mock pay, refund) | 3.0 | 3.0 | 27 % |
| 刘睿智 | Code | `upload.js` + static mounting | 1.0 | 0.8 | 7 % |
| 刘睿智 | Test | Call-through of the 20 new endpoints, transaction rollback test | 1.5 | 1.7 | 15 % |
| 刘睿智 | Fix | B-02 paging regression, `insertId` pattern applied to three call sites | 1.0 | 1.0 | 9 % |
| **刘睿智 subtotal** | | | **10.5** | **11.0** | **100 %** |
| 赵子涵 | Plan | Which pages to migrate first (traffic × risk) | 0.5 | 0.5 | 4 % |
| 赵子涵 | Code | `home.html` + AI dialog | 2.5 | 3.0 | 24 % |
| 赵子涵 | Code | `destinations.html` + `page-destinations.js` | 3.0 | 3.2 | 26 % |
| 赵子涵 | Code | `destination-detail.html` (85 KB → 64 KB) | 2.5 | 2.6 | 21 % |
| 赵子涵 | Code | `guides.html` + `guide-detail.html` | 1.5 | 1.5 | 12 % |
| 赵子涵 | Code | `favorites.html` + `login.html` | 2.0 | 1.6 | 13 % |
| **赵子涵 subtotal** | | | **12.0** | **12.4** | **100 %** |
| 张泽新 | Code | Extending the harness to 43 assertions | 2.0 | 2.2 | 44 % |
| 张泽新 | Test | Full run + triage of 2 defects | 1.5 | 1.5 | 30 % |
| 张泽新 | Test | Retest after fixes | 1.0 | 1.1 | 22 % |
| **张泽新 subtotal** | | | **4.5** | **4.8** | **100 %** |
| 何智铧 | Test | Browser sweep of 7 migrated pages, element counting | 2.0 | 2.3 | 55 % |
| 何智铧 | Test | Capture and annotate running screenshots | 1.5 | 1.5 | 36 % |
| 何智铧 | Test | Empty-state probing (no favourites, no orders) | 0.5 | 0.4 | 10 % |
| **何智铧 subtotal** | | | **4.0** | **4.2** | **100 %** |
| **Block total** | | | **31.0** | **32.4** | — |

Aggregate share: 赵子涵 38 %, 刘睿智 34 %, 张泽新 15 %, 何智铧 13 %. Front-end work overtook backend work
for the first time, which is what the burn-up shape predicted.

## 8. Discussion: three integration lessons

**(a) A demo is a contract you have to break explicitly.** Each prototype page ended with a block of script
that read `localStorage.sh_role`, decided whether the user was "logged in", and painted accordingly. The
temptation is to leave it and layer the API on top; the result is a page that is authenticated in two
incompatible ways and behaves differently after a refresh. The rule we settled on — *delete the demo block,
do not negotiate with it* — turned out to be cheaper than any compat shim, and it is the reason the sweep at
the end of the block found exactly one page with residue instead of thirteen.

**(b) The payload shape had to be decided once, at the boundary.** The booking page needs "cover image" and
"gallery"; the database has `images JSON` on `posts` but a separate `destination_images` table. Rather than
special-casing, we fixed a boundary rule: **the first element of `images[]` is the cover**, the API enforces
it (`cover_image = images[0]`), and the publish page therefore always puts the uploaded cover at index 0. One
line of convention removed three possible divergences between pages.

**(c) Money has to be an integer of cents somewhere, or it drifts.** The total is computed three times: in the
browser for display, on the server when the order is inserted, and by the test suite when it verifies the
order. The first version of the browser calculation rounded each line before summing, so a ¥1 280 × 2 order
with a ¥120 addon displayed ¥2 680 while the server wrote 2 680.05 in one edge case (a 0.33 addon price).
Fixed by keeping `DECIMAL(10,2)` in the database, summing unrounded numbers in the browser, and rounding only
at the last step (`Math.round(x * 100) / 100`). The test that pins it is assertion #29 in the smoke suite.

## 9. Plan for the next block (Nov 25–26)

1. Migrate the remaining pages: booking wizard, profile centre, publish page, admin console, insights
   dashboard (#20–#24), and remove the last `localStorage` residue (#26).
2. Close B-05 and B-06, then run the full 18-case manual sheet and freeze the test report.
3. Produce the screenshot evidence set that the release documentation needs (18 captures).
4. Target for the Day-6 checkpoint: **108 / 120 SP (90 %)**.
