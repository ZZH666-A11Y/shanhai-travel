# ShanHai Travel · Ver 5.1

> A full-stack travel platform where the front end, the API and a real MySQL database are actually wired together: destination browsing, travel guides, favorites, a three-step booking flow with **fully simulated payment**, a personal center, user-generated posts, an admin console and an analytics dashboard.

<p>
<img alt="Node" src="https://img.shields.io/badge/Node.js-18%2B-3c873a?style=flat-square">
<img alt="MySQL" src="https://img.shields.io/badge/MySQL-5.7%2B-00758f?style=flat-square">
<img alt="Express" src="https://img.shields.io/badge/Express-4.19-000?style=flat-square">
<img alt="Frontend" src="https://img.shields.io/badge/Frontend-Vanilla%20JS-f7df1e?style=flat-square">
<img alt="Version" src="https://img.shields.io/badge/version-5.1-cb6a4a?style=flat-square">
</p>

![Home](docs/screenshots/01-home.jpg)

*中文版说明见 [`README.zh-CN.md`](README.zh-CN.md)。*

---

## Table of contents

- [1. What this release does](#1-what-this-release-does)
- [2. Feature map](#2-feature-map)
- [3. Quick start](#3-quick-start)
- [4. Project structure](#4-project-structure)
- [5. Technology choices](#5-technology-choices)
- [6. Data model](#6-data-model)
- [7. The boundaries of simulated payment](#7-the-boundaries-of-simulated-payment)
- [8. API and testing](#8-api-and-testing)
- [9. Deployment](#9-deployment)
- [10. Documentation](#10-documentation)
- [11. Known limitations](#11-known-limitations)
- [12. Team](#12-team)

---

## 1. What this release does

### 1.1 Ver 5.0 → Ver 5.1 (this release)

Ver 5.1 is **Ver 5.0 plus the hardening that only existed on the production server**, plus a database that repairs itself:

- **Security & integrity ported back from the live deployment**: server-side re-pricing of every order, idempotent/concurrent-safe payment, upload magic-byte sniffing and rate limiting, `credentialVersion`-based token invalidation, an administrator cannot change another administrator's credentials, reference checks before deleting a destination, visibility checks on polymorphic targets, static-directory traversal protection, de-duplicated page-view logging, and production error responses that never leak stack traces.
- **Self-reconciling schema**: `scripts/migrate-db.js` idempotently adds the columns older databases are missing (`guides.featured`, `order_items.item_id`, `users.settings`, `posts.visibility`, `posts.comments_enabled`, `posts.likes`, `orders.destination_id`, …), which is what used to raise `ER_BAD_FIELD_ERROR: Unknown column ...` and return HTTP 500.
- **One-click launcher rewritten** (`scripts/start-local.bat`): environment self-check → database bootstrap → schema reconciliation → dependency install only when needed → port check → start.
- **Defect work from Ver 5.0 is preserved**: all 62 user-facing and API defects (U01–U62, X1–X5) from the *ShanHai Travel Unified Defect List* stay fixed; every item has a status and evidence in [`docs/DEFECT_MATRIX.md`](docs/DEFECT_MATRIX.md).
- Version strings, page copy and docs are aligned on **5.1**.

Full diff: [`docs/CHANGELOG-5.1.md`](docs/CHANGELOG-5.1.md).

### 1.2 Ver 3.0 → Ver 4.0 / 5.0

Ver 3.0 was a pure static prototype: 13 HTML pages, data hard-coded inside the markup, "login" was a single `sh_role` string in `localStorage`, and favorites and orders vanished on refresh.

Ver 4.0 **kept the entire page structure and visual system** (Tailwind + iconify, the same sand/cream/ink/pine palette, the same grid and spacing) and made the product *actually work*. Ver 5.0 then fixed the 62 items of the unified defect list.

| Dimension | Ver 3.0 | Ver 4.0 / 5.1 |
| --- | --- | --- |
| Data source | Hard-coded arrays in each page | Node + MySQL, 15 business tables (17 physical) |
| Login | Set `localStorage.sh_role = 'user'` | bcrypt verification + JWT (7 days), automatic logout on 401 |
| Destination list | 9 static cards | Server-side filtering (region / category / keyword / dates / sort) + pagination |
| Booking | Front-end computed a "success" alert | Transactional write to `orders + order_items`, real order number, then simulated payment |
| Favorites / posts / comments | Lost on refresh | Persisted, visible across devices |
| Admin | A row of demo buttons | Five real CRUD tabs + CSV export |
| Analytics | Hard-coded bar chart | Aggregated from real data via `/api/insights/overview` |
| AI assistant | "Coming soon" | Local keyword rule engine returning clickable itinerary suggestions |

---

## 2. Feature map

| Page | Path | Capabilities |
| --- | --- | --- |
| Home | `frontend/home.html` | Announcements, personalized recommendations (re-ranked by favorites), weekly picks, guides, platform stats, AI travel assistant |
| Destinations | `frontend/destinations.html` | Six category filters + keyword + travel dates + three sort modes + pagination, with empty states |
| Destination detail | `frontend/destination-detail.html` | Gallery, overview, ticket multi-select with live total, featured experiences, reviews and star rating, related recommendations, favorites |
| Booking | `frontend/booking.html` | Three steps: package / room / tickets / add-ons → traveler details → simulated payment, live pricing and early-bird discount |
| Guides & posts | `frontend/guides.html`, `guide-detail.html`, `post-detail.html` | Category filters, search, sectioned article rendering, comments, likes, favorites |
| My trips | `frontend/profile.html` | Overview, orders (pay / cancel / refund), my posts, my favorites, profile and password change |
| Favorites | `frontend/favorites.html` | Filter by type, sort, remove |
| Publish a post | `frontend/publish.html` | Cover and multi-image upload, tags, draft or publish, word count and reading time |
| Login & sign-up | `frontend/login.html` | Real authentication, registration, one-click demo-account fill |
| Admin console | `frontend/admin.html` | Overview, CRUD for destinations / guides / posts / users / notices, CSV export |
| Analytics | `frontend/insights.html` | 7/30/90-day trends, category doughnut, regional ranking, top-6 lists, CSV export |

More screenshots: [`docs/screenshots/`](docs/screenshots/).

---

## 3. Quick start

**Requirements:** Node.js 18+ and a running MySQL 5.7/8.x server.

### Windows

Double-click **`启动山海行-Windows.bat`** in the project root (it delegates to `scripts\start-local.bat`):

```bat
scripts\start-local.bat
```

The launcher checks Node and MySQL, creates `backend\.env` if it is missing, installs dependencies only when needed, **runs the schema reconciliation (`migrate-db.js`)**, seeds the database only when it is empty, then starts the server and opens <http://localhost:3000/>. If port 3000 is already serving this project it reuses it instead of failing; if another program holds the port it tells you to run `netstat -ano | findstr :3000`, or to change `PORT` in `backend\.env`.

### macOS

```bash
chmod +x 启动山海行-macOS.command
./启动山海行-macOS.command
```

### Manual

```bash
cd backend
npm install
cp .env.example .env            # set your MySQL credentials
node ../scripts/migrate-db.js   # idempotent; adds missing columns to an old database
node ../scripts/init-db.js      # only on an empty database: tables + seed data + 30 days of page views
node src/app.js                 # http://localhost:3000/
```

The Express server serves both the API (`/api/*`) and the static front end, so a single process is all you need.

### Demo accounts

| Account | Password | Role |
| --- | --- | --- |
| `linxiaoman` | `123456` | Regular user (has orders, favorites, posts) |
| `admin` | `admin123` | Administrator |
| `liuruizhi` / `zhangzexin` / `zhaozihan` / `hezhihua` / `alan` / `yezi` | `123456` | Regular users |

> These accounts come from the seed data; change the passwords if you expose an instance publicly.

---

## 4. Project structure

```
ShanHai-Travel-Ver5.1/
├─ frontend/                  # 13 pages (Ver 3.0 layout and Tailwind class system preserved)
│  ├─ *.html                  # home / destinations / detail / booking / guides /
│  │                          # post detail / favorites / profile / publish /
│  │                          # login / admin / insights / index redirect
│  ├─ js/
│  │  ├─ api.js               # window.SH: session, request wrapper, SH.API.*, toast, formatting
│  │  ├─ site.js              # navbar session mount, logout, page guards
│  │  ├─ page-*.js            # scripts for booking / destination list / profile / publish
│  │  ├─ tailwindcss.js       # local Tailwind runtime (do not delete, styles break without it)
│  │  ├─ iconify-icon.min.js  # icon runtime
│  │  └─ mdi-icons.js         # icon whitelist
│  ├─ assets/img/             # 75 images
│  └─ uploads/                # runtime user uploads (gitignored except .gitkeep)
├─ backend/
│  ├─ src/
│  │  ├─ app.js               # express wiring, static files, CSP, request de-duplication, error handling
│  │  ├─ config.js            # .env loading + JWT_SECRET strength validation
│  │  ├─ db.js                # mysql2 pool + transaction helpers
│  │  ├─ middleware/auth.js   # JWT issue + optional / require / requireAdmin (bound to password digest)
│  │  ├─ utils/http.js        # unified response envelope and ApiError
│  │  ├─ utils/viewCache.js   # short-lived analytics cache
│  │  └─ routes/              # auth / catalog / social / booking / user / upload / admin
│  ├─ .env.example
│  └─ package.json
├─ database/
│  ├─ schema.sql              # 17 tables (utf8mb4, foreign keys and indexes)
│  ├─ seed.sql                # 9 destinations, 8 accounts, orders / posts / comments
│  └─ migrations/            # incremental column migrations
├─ scripts/
│  ├─ start-local.bat         # one-click: env check → bootstrap → reconcile → npm install → start
│  ├─ bootstrap-db.js         # create database and application account as root (first install)
│  ├─ ensure-env.js           # generate backend/.env with a random JWT_SECRET
│  ├─ check-db.js             # database self-check
│  ├─ migrate-db.js           # idempotent schema reconciliation (adds columns, never drops data)
│  ├─ init-db.js              # on an empty database: tables + seed + page-view history
│  └─ smoke-api.ps1           # API smoke tests
└─ docs/
   ├─ CHANGELOG-5.1.md        # what changed from 5.0 to 5.1
   ├─ DEFECT_MATRIX.md        # status and evidence for all 62 defects
   ├─ API.md                  # API reference
   ├─ DEPLOY.md               # local / LAN / cloud deployment and data migration
   ├─ screenshots/            # runtime screenshots
   └─ sprint/                 # sprint essay (English), burn-up chart, test and audit reports
```

---

## 5. Technology choices

| Layer | Choice | Why |
| --- | --- | --- |
| Front end | Vanilla JS on the existing Tailwind system | The requirement was "do not change the overall framework"; adopting a framework would have meant rewriting 13 pages, far more risk than benefit |
| Back end | Node.js 18 + Express 4 | Same language as the front end, so teammates need no second runtime; the workload is I/O-bound with no heavy computation, so Express is enough |
| Database | MySQL 8 + `mysql2/promise` | Required by the course and already installed; pooling plus transactions make order writes atomic |
| Auth | JWT (stateless) + bcryptjs | No session store, so multiple cloud instances need no shared state; bcrypt cost 10 is milliseconds locally |
| Payment | **Pure state machine simulation** | "Must not produce real transactions", so the code only writes `pending / paid / cancelled / refunded` and pulls in no payment SDK |
| Images | Local `multer` disk storage | Grading is single-machine; moving to object storage later touches only `upload.js` |

The back end has eight dependencies: `express`, `mysql2`, `bcryptjs`, `jsonwebtoken`, `cors`, `dotenv`, `multer` (2.x with magic-byte validation) and `sanitize-html`. No ORM, no bundler — `npm install` then `node src/app.js`.

---

## 6. Data model

17 tables, core relationships:

```
users ─┬─< orders ─< order_items
       ├─< posts ─< comments
       ├─< favorites >─ destinations / guides / posts
       └─< page_views

destinations ─┬─< destination_images
              ├─< tickets
              ├─< experiences
              ├─< packages
              └─< guides / posts / comments / orders

hotels ─< hotel_rooms        addons        notices
```

Design decisions:

- Money is always `DECIMAL(10,2)`, never `FLOAT`, to avoid 0.1 + 0.2 style drift.
- `favorites` uses a unique index on `(user_id, target_type, target_id)` for "one per person"; removing a favorite is a `DELETE`.
- `order_items` is its own table rather than JSON inside the order: order detail, revenue and category breakdowns all aggregate from it.
- `page_views` stores only `path / user_id / created_at`; a failed analytics write never breaks the main request (silent `try/catch`).

---

## 7. The boundaries of simulated payment

- **Create order**: `POST /api/orders` → status `pending`, returns a real order number.
- **Pay**: `POST /api/orders/:id/pay` → status becomes `paid` and `paid_at` / `pay_method` are written (`mock-alipay` / `mock-wechat` / `mock-card` / `mock-balance`); the response always carries `mock: true`.
- **Cancel / refund**: `pending → cancelled`, `paid → refunded`.
- Every amount, revenue figure and dashboard metric comes from these simulated orders, and **the UI states "simulated payment / no real money involved" in many places**.
- There is no payment SDK in the repository and no call to any `https://` payment gateway.

---

## 8. API and testing

- Conventions: unified envelope `{ ok, data }` / `{ ok: false, error: { code, message } }`, JWT in `Authorization: Bearer <token>`, polymorphic visibility checks for comments and favorites.
- Full reference: [`docs/API.md`](docs/API.md) (auth, catalog, social, booking, user, upload, admin, insights).
- Smoke tests: `scripts/smoke-api.ps1` (or `pwsh scripts/smoke-api.ps1 -BaseUrl http://127.0.0.1:3000`) covers registration, login, favorites, posts, comments, orders, admin and insights.
- Schema self-check: `node scripts/check-db.js` lists missing tables or columns; `node scripts/migrate-db.js` fixes them.
- Verification reports from the final sprint live in [`docs/sprint/`](docs/sprint/): API verification, UI verification, launcher verification and the final audit.

---

## 9. Deployment

- **Local**: `http://localhost:3000/` (see [Quick start](#3-quick-start)).
- **Public demo**: `https://118.31.246.176:8003/` — a self-signed certificate is used, so the browser asks for confirmation. The site is served by a single Node process on the same host as MySQL; a TLS terminator (`server.cjs`) fronts the Express app, and databases are backed up on a daily schedule.
- **Migrating an old database**: the server-side database predates Ver 5.0 and lacks several columns. `scripts/migrate-db.js` reconciles it idempotently; `scripts/init-db.js` is only for empty databases.
- Step-by-step instructions for local, LAN and cloud deployments (including an SSH-based release procedure with a `current` symlink) are in [`docs/DEPLOY.md`](docs/DEPLOY.md).

---

## 10. Documentation

| Document | Contents |
| --- | --- |
| [`docs/CHANGELOG-5.1.md`](docs/CHANGELOG-5.1.md) | Ver 5.0 → 5.1 porting log: hardening checklist, schema reconciliation, deployment steps |
| [`docs/DEFECT_MATRIX.md`](docs/DEFECT_MATRIX.md) | All 62 defects with status and evidence |
| [`docs/API.md`](docs/API.md) | API reference |
| [`docs/DEPLOY.md`](docs/DEPLOY.md) | Local / LAN / cloud deployment and data migration |
| [`本地运行说明.txt`](本地运行说明.txt) | Plain-text local run notes (Chinese) |
| [`使用报告.md`](使用报告.md) | Usage report: where each feature lives, follow-up work, database handover (Chinese) |
| [`docs/sprint/sprint-essay.md`](docs/sprint/sprint-essay.md) | English sprint essay covering the full eight-day sprint |

---

## 11. Known limitations

1. Uploaded images are stored on local disk; a multi-instance deployment needs object storage.
2. No email or SMS provider — registration sends no verification code and forgotten passwords must be reset by an administrator.
3. The AI assistant is a local keyword matcher, not a large language model; it only does intent detection and destination suggestions.
4. Comments have no moderation queue, only administrator deletion.
5. There is no build step, so nothing is tree-shaken; `tailwindcss.js` ships the full runtime (about 410 KB).
6. Production runs a single host behind a self-signed certificate (`https://118.31.246.176:8003/`) while local runs `http://localhost:3000/`; do not mix the two entry points.
7. `comments` and `favorites` use polymorphic `target_type + target_id`, so no single-column foreign key is possible (defect X5); visibility is enforced in the API layer instead.

---

## 12. Team

| Member | GitHub | Responsibilities |
| --- | --- | --- |
| Liu Ruizhi | [@Llzy-666](https://github.com/Llzy-666) | Back end: API, auth, order transactions, deployment scripts |
| Zhang Zexin | [@zzx66689](https://github.com/zzx66689) | Testing: test cases, API smoke tests, page regression |
| Zhao Zihan | [@ZZH66-A11Y](https://github.com/ZZH66-A11Y) | Front end: page structure and visuals, interaction wiring |
| He Zhihua | [@LegendofLitang](https://github.com/LegendofLitang) | Testing: data validation, dashboard verification, documentation |

Course project for *Software Engineering* (FZU–MU), team **GOAT_666**. Built for educational use; not intended for production or commercial operation.
