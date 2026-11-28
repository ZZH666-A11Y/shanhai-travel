# ShanHai-Travel Ver 4.0 — Sprint Test Report

> Historical report. Results refer to the 2026-11 sprint, including the reported 43 automated and 20 manual cases. The original smoke runner was absent from the delivery baseline. See [the final audit](final-audit.md) for current evidence and discrepancies.

> Team **GOAT_666** · Sprint window **2026-11-21 → 2026-11-28** · Test owners **张泽新 (832401127)**, **何智铧 (832401111)**
> System under test: ShanHai-Travel Ver 4.0 — 13 static pages + Express API + MySQL 8.0 (`shanhai_travel`, 17 tables)
> Last full execution: **2026-11-26 22:40 (Asia/Shanghai)** — `TOTAL=43  FAIL=0`

---

## 1. Environment under test

| Item | Value |
| --- | --- |
| Host | LAPTOP-E5P9C0Q0, Windows 11, 16 GB RAM |
| Runtime | Node.js v26.13.1, npm 11.20.0 |
| Database | MySQL 8.0.46, service `MySQL80`, schema `shanhai_travel`, app account `shanhai@localhost` |
| App server | `node src/app.js`, listening `0.0.0.0:3000` |
| Browser | Chrome 141 (device pixel ratio 1, viewport 1264 × 805), Edge 141 spot-check |
| Data baseline | 9 destinations, 18 tickets, 18 experiences, 9 packages, 7 hotels, 14 rooms, 4 addons, 8 guides, 4 posts, 17 comments, 8 users, 7 seeded orders, 2 notices, 29 gallery images, 1 596 synthetic page views (30 days) |

Entry points used: `/api/health` for readiness, `scripts/smoke-api.ps1` for the automated suite, `docs/screenshots/` for evidence.

---

## 2. Automated API suite — 43 cases, 43 passed

Runner: `scripts/smoke-api.ps1` (PowerShell 5.1, `Invoke-WebRequest`, UTF-8 body, Bearer token header).
Verdict rule: HTTP status must equal the expected status; `login-bad`, `fav-unauth`, `admin-forbidden` are **expected rejections**, not failures.

### 2.1 Public catalogue (9 cases)

| # | Case | Request | Expected | Actual |
| --- | --- | --- | --- | --- |
| 1 | health | `GET /api/health` | 200, `db:"up"` | 200, `{"db":"up"}` |
| 2 | home aggregate | `GET /api/home` | 200, keys `destinations,guides,notices,stats,favorites,personalized` | 200, all keys present |
| 3 | destinations paging + sort | `GET /api/destinations?page=1&pageSize=4&sort=rating` | 200, `items` length 4, `total` 9 | 200, 4 items |
| 4 | destinations combined filter | `GET /api/destinations?region=southwest&category=nature&q=大理` | 200, ≥1 item, all match | 200, 1 item (大理) |
| 5 | destination detail | `GET /api/destinations/1` | 200, gallery 4, tickets 2, experiences 2, comments 3, related 3 | 200, as expected |
| 6 | guides list | `GET /api/guides` | 200, `total` 8 | 200 |
| 7 | guide detail | `GET /api/guides/1` | 200, body not empty, `read_count` +1 | 200 |
| 8 | booking catalogue | `GET /api/catalog` | 200, 6 collections | 200 |
| 9 | AI planner | `POST /api/ai/plan {"message":"想去看海，四天，预算三千"}` | 200, `plans` non-empty, `days:4` | 200, 1 plan (厦门) |

### 2.2 Authentication (5 cases)

| # | Case | Request | Expected | Actual |
| --- | --- | --- | --- | --- |
| 10 | admin login | `POST /api/auth/login {admin/admin123}` | 200, token + user | 200 |
| 11 | user login | `POST /api/auth/login {linxiaoman/123456}` | 200, token + user | 200 |
| 12 | wrong password **rejected** | `POST /api/auth/login {linxiaoman/wrong}` | **401** | 401 |
| 13 | current user | `GET /api/auth/me` | 200, camelCase profile | 200 |
| 14 | my statistics | `GET /api/me/stats` | 200, `byStatus` object | 200 |

### 2.3 Favourites (4 cases)

| # | Case | Request | Expected | Actual |
| --- | --- | --- | --- | --- |
| 15 | list favourites | `GET /api/favorites` | 200, `total` + flattened `dest_*` columns | 200 |
| 16 | toggle on | `POST /api/favorites/toggle {destination,3}` | 200, `favorited:true` | 200 |
| 17 | toggle off | same, second call | 200, `favorited:false` | 200 |
| 18 | anonymous **rejected** | `GET /api/favorites` (no token) | **401** | 401 |

### 2.4 Posts / comments (6 cases)

| # | Case | Request | Expected | Actual |
| --- | --- | --- | --- | --- |
| 19 | create post | `POST /api/posts` (title/content/tags) | 200, new id | 200 |
| 20 | read post | `GET /api/posts/{id}` | 200, `images` parsed array | 200 |
| 21 | comment on post | `POST /api/posts/{id}/comments` | 200, comment with real `id` | 200 (see bug B-03) |
| 22 | update post | `PUT /api/posts/{id}` | 200, new title persisted | 200 |
| 23 | delete post | `DELETE /api/posts/{id}` | 200 | 200 |
| 24 | list posts | `GET /api/posts` | 200, paging envelope | 200 |

### 2.5 Orders with mock payment (5 cases)

| # | Case | Request | Expected | Actual |
| --- | --- | --- | --- | --- |
| 25 | create order | `POST /api/orders` (package + addon, 2 guests) | 200, `order_no` like `SH…`, status `pending` | 200 |
| 26 | list orders | `GET /api/orders?status=all` | 200, `total` + `items[]` | 200 |
| 27 | mock pay | `POST /api/orders/{id}/pay {mock-alipay}` | 200, status `paid`, `mock:true` | 200 |
| 28 | cancel / refund | `POST /api/orders/{id}/cancel` | 200, `paid → refunded` | 200 |
| 29 | amount integrity | recompute `Σ unitPrice × qty` from `order_items` | equals `orders.amount` | equal (2 680.00) |

### 2.6 Admin & analytics (12 cases)

| # | Case | Request | Expected | Actual |
| --- | --- | --- | --- | --- |
| 30 | overview | `GET /api/admin/overview` | 200, `counts` + `revenue` + recent lists | 200 |
| 31 | users | `GET /api/admin/users` | 200 | 200 |
| 32 | destinations | `GET /api/admin/destinations` | 200 | 200 |
| 33 | guides | `GET /api/admin/guides` | 200 | 200 |
| 34 | posts | `GET /api/admin/posts` | 200 | 200 |
| 35 | notices | `GET /api/admin/notices` | 200 | 200 |
| 36 | non-admin **rejected** | `GET /api/admin/overview` with user token | **403** | 403 |
| 37 | insights 7 d | `GET /api/insights/overview?range=7` | 200, `series` length 7 | 200 |
| 38 | insights 30 d | `GET /api/insights/overview?range=30` | 200, `series` length 30, `views` 1 596 | 200 |

### 2.7 Page delivery (6 cases)

| # | Case | Expected | Actual |
| --- | --- | --- | --- |
| 39 | `GET /` | 200 HTML, redirects to home | 200, 53 619 B (home) |
| 40 | `GET /home.html` | 200 | 200, 53 619 B |
| 41 | `GET /destinations` (extension-less) | 200 | 200, 19 023 B |
| 42 | `GET /login.html` | 200 | 200, 23 379 B |
| 43 | `GET /admin.html`, `GET /insights` | 200 | 200 (54 978 B / 31 191 B) |

**Result: 43 executed, 43 passed, 0 failed, 0 blocked.**

---

## 3. Manual UI acceptance — 20 cases

Executed by 何智铧 in Chrome 141; every case was verified on the rendered DOM (element counts, visible text, network calls) and captured to `docs/screenshots/`.

| # | Page | Case | Expected | Result |
| --- | --- | --- | --- | --- |
| U1 | home | recommendation grid | 8 cards, 1 featured card spans 2 columns | pass (`01-home.jpg`) |
| U2 | home | notices bar | 2 notices rendered, hidden when empty | pass |
| U3 | home | AI assistant | input “想去看海，四天，预算三千” → reply + card | pass (`13-ai-assistant.jpg`) |
| U4 | destinations | region filter 西南 | grid reloads, `resultCount` shrinks | pass |
| U5 | destinations | keyword with no match | empty state + reset button | pass |
| U6 | destinations | date window | pick 2026-10-01 → count = 9, pick 2026-12-20 → subset | pass |
| U7 | destination detail | ticket selection | ticking 2 tickets updates total | pass (`03-destination-detail.jpg`) |
| U8 | destination detail | post review with 5 stars | comment appears on top, `review_count` +1, rating recalculated | pass (`03b-detail-reviews.jpg`) |
| U9 | destination detail | favourite toggle as anonymous | redirect to `login.html?next=destination-detail.html?id=1` | pass |
| U10 | booking | 3-step wizard | step 1 → step 2 → step 3, back buttons keep state | pass (`04-booking.jpg`) |
| U11 | booking | price arithmetic | ¥1 280 × 2 + 120 addon − 200 early-bird = ¥2 480 | pass |
| U12 | booking | confirm payment | modal shows real `order_no` `SH2026…`, refund table | pass |
| U13 | guides | type filter + search | 8 → 3 cards, no console error | pass (`05-guides.jpg`) |
| U14 | guide detail | long body + XSS payload | paragraphs escaped, `<script>` shown as text | pass |
| U15 | profile | pay a pending order | status chip → 待出行, “下一段旅程” card updates | pass (`08b-profile-orders.jpg`) |
| U16 | publish | upload cover + 3 photos, save draft | post appears under “我的游记” as 草稿 | pass (`09-publish.jpg`) |
| U17 | admin | create destination, then delete one with orders | create OK; delete blocked with 409 message | pass (`11-admin.jpg`) |
| U18 | insights | switch 7 / 30 / 90 days | bars, donut and rankings all recompute, no reload | pass (`12-insights.jpg`) |
| U19 | login | prefilled `linxiaoman` / `123456` → **登录并继续** | redirect to `profile.html`, `sh_token` + `sh_user` stored, header shows 林小满 | pass (regression for B-07; re-run after the hotfix) |
| U20 | login | register tab: submit with the agreement unticked, then ticked | first attempt shows a toast and stays, second creates the account and redirects | pass (regression for B-09) |

Also verified: 13 pages exposed no `localStorage` demo key at runtime (`sh_role`, `sh_demo_role` gone), and every page rendered without console errors except the expected 401 on first paint of the login page.

---

## 4. Defects found and fixed during the sprint

| ID | Found in | Symptom | Root cause | Fix |
| --- | --- | --- | --- | --- |
| B-01 | Sprint 1 | Committing a destination review returned a comment with the **wrong id / another user's content** | `WHERE c.id = LAST_INSERT_ID()` was issued on a **different pooled connection**, so `LAST_INSERT_ID()` referred to that connection's last insert | capture `const inserted = await db.query(...)` and re-read with `inserted.insertId` (both `catalog.js` and `social.js`) |
| B-02 | Sprint 1 | `GET /api/destinations?page=2` threw `ER_WRONG_ARGUMENTS` | `pool.execute` prepares statements, and MySQL cannot prepare `LIMIT ?` | page size / offset forced through `Number()` and interpolated as `LIMIT ${n} OFFSET ${m}` |
| B-03 | Sprint 2 | Insights dashboard showed all zeros | `page_views` was empty because the logging middleware had never run before the first seed | `init-db.js` now synthesises 30 days / 1 596 rows; daily series zero-filled in JS before returning |
| B-04 | Sprint 2 | Booking page showed “1 room” while three room types were listed | room lookup filtered on `hotel_rooms.city`, a column that does not exist (city lives on `hotels`) | join `hotel_rooms → hotels` and filter by `hotels.city`, then sort by price ascending |
| B-05 | Sprint 3 | `admin.html` still authenticated through `localStorage.sh_role` | admin console was the last page not migrated to `SH.API` | removed the legacy branch, added `SH.site.guard('admin')`, five demo keys cleaned |
| B-06 | Sprint 3 | `PUT /api/admin/users/:id {status:'disabled'}` silently wrote nothing | backend enumerates `active / banned` only | UI now offers exactly those two values; backend validates with `assert` |
| B-07 | hand-over trial (after release) | Clicking **登录并继续** with the correct password always answered `请输入用户名和密码` and nothing was stored | `SH.API.login` was written as `login(username, password)` but `login.html` called it as `login({username, password})`; the object became `body.username` and `body.password` was `undefined`, so the server's own emptiness check fired | `API.login` now accepts both call shapes (object payload or two positional arguments) and forwards a normalised `{username, password}` |
| B-08 | hand-over trial (after release) | Double-clicking `scripts\start-local.bat` printed `Server stopped.` a second later — the server never listened | the script derived the project root from `%~dp0`, which is `…\scripts\`, so `%ROOT%scripts\check-db.js` resolved to `…\scripts\scripts\check-db.js` (`MODULE_NOT_FOUND`) and `pushd "%ROOT%backend"` entered a non-existent folder | root is now `pushd "%~dp0.."` + `%CD%\`; the launcher also detects an occupied port 3000, reuses a healthy running instance instead of failing, and explains `EADDRINUSE` / DB errors when the server does exit. The file is also kept with **CRLF** line endings — an LF-only `.bat` makes `cmd` re-parse fragments of itself (`'cp' is not recognized…`) |
| B-09 | hand-over trial (after release) | On the register tab, clicking **创建账号** did nothing at all — no request, no message | the agreement checkbox was `required`, so the browser blocked submission before the JS handler ran, and the native bubble is easily missed inside a scrolled panel | both forms are `novalidate`; the handler validates nickname / username pattern / password length / e-mail shape / agreement itself and reports each failure through the page toast |

All nine are closed; B-07…B-09 were fixed in `5bf282d`, the rest before the release commit. Each has a regression case in the automated suite or the manual sheet (`B-01 → #21`, `B-02 → #3`, `B-03 → #38`, `B-04 → U11`, `B-05 → U17`, `B-06 → #31`, `B-07 → U19`, `B-08 → §6 step 2`, `B-09 → U20`).

---

## 5. Coverage and residual risk

| Area | Covered | Not covered / risk |
| --- | --- | --- |
| Auth | register, login (username & e-mail), wrong password, token expiry path, guard | e-mail verification, password reset by mail (feature not implemented) |
| Catalogue | filters × region/category, keyword, date window, sort, paging, detail | performance at >10 k rows (`LIKE '%q%'` will need an index) |
| Booking | create → pay → cancel → refund, amount integrity, 409 on destination delete | concurrent inventory (stock is a client-side demo counter by design) |
| Content | post CRUD, comments, XSS escaping, draft/publish | image resize before upload (5 MB cap only) |
| Admin | 6 read endpoints, role/status update, CSV export | bulk operations, audit log |
| Analytics | 7/30/90 day ranges, empty-DB behaviour | real-time (data is aggregated per request, no cache) |
| Non-functional | extension-less routes, 404 fallback, UTF-8 throughout, mobile-width smoke | Lighthouse/a11y audit, load test |

Known deliberate limitation: **no real money moves.** `POST /api/orders/:id/pay` only flips `status`, writes `paid_at` and `pay_method`, and returns `mock:true`; no payment gateway is contacted at any point.

---

## 6. How to reproduce

```powershell
# 1. database (drops and reseeds every table)
node scripts\init-db.js

# 2. server
cd backend
node src\app.js

# 3. automated suite (43 cases)
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\smoke-api.ps1
# expect: TOTAL=43  FAIL=0

# 4. manual sheet
open http://localhost:3000/ and follow section 3 above
```
