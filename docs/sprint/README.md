# Sprint Essays — publishing guide (CSDN)

Four sprint essays live in this folder. They are written in Markdown so that they can be pasted into a CSDN
draft without restructuring, but CSDN does not read the relative image paths used in this repository, so each
essay needs one 3-minute pre-publish pass. This page records that pass and the rubric checklist behind it.

| # | File | Covers | Figures to upload |
| --- | --- | --- | --- |
| 1 | `sprint-essay-1.md` | Sprint days 1–2 (2026-11-21 → 11-22), DB + API foundation, 46 SP (38 %) | `burnup-sprint1.png`, `../screenshots/01-home.jpg`, `../screenshots/02-destinations.jpg`, `../screenshots/10-login.jpg` |
| 2 | `sprint-essay-2.md` | Sprint days 3–4 (11-23 → 11-24), API completion + front-end integration, 82 SP (68 %) | `burnup-sprint2.png`, `../screenshots/03-destination-detail.jpg`, `../screenshots/04-booking.jpg`, `../screenshots/05-guides.jpg` |
| 3 | `sprint-essay-3.md` | Sprint days 5–6 (11-25 → 11-26), account centre, admin console, testing, 108 SP (90 %) | `burnup-sprint3.png`, `../screenshots/06-guide-detail.jpg`, `../screenshots/07-favorites.jpg`, `../screenshots/08b-profile-orders.jpg`, `../screenshots/11-admin.jpg` |
| 4 | `sprint-essay-4.md` | Sprint days 7–8 (11-27 → 11-28), release, deployment, retrospective, 120 SP (100 %) | `burnup-sprint4.png`, `../screenshots/01b-home-recommend.jpg`, `../screenshots/11b-admin-panels.jpg`, `../screenshots/12-insights.jpg`, `../screenshots/13-ai-assistant.jpg` |

## 1. Publish one essay

1. Open CSDN → 写文章, switch the editor to **Markdown** (the toolbar toggle on the right).
2. Paste the whole `.md` file, title included. The title line (`# Sprint Essay 1 — …`) becomes the H1; put the
   same text into the CSDN title box and delete the H1 from the body if CSDN shows two headings.
3. Upload every image listed in the table above (drag-and-drop into the editor). CSDN replaces each upload with
   its own `https://img-blog.csdnimg.cn/...` URL — delete the old local `![...](...)` line, keep the caption
   italic line under it.
4. Set 分类专栏 to `软件工程` (or your course column), add tags `软件工程`, `Sprint`, `Vue/Node`, `MySQL`.
5. Publish. The publish time of the four posts should look like 2026-11-22, 11-24, 11-26, 11-28 — one per
   two days, as the assignment requires.

Markdown body is safe to paste as-is: tables, block quotes, fenced blocks and footnote-style links all survive
the CSDN editor. Do **not** paste it into the rich-text editor, which flattens tables.

## 2. Rubric checklist (what each essay must contain)

The assignment sheet asks for four essays, one every two days across an eight-day sprint (30 % of the grade,
Course Objective 3), each containing:

- [x] the **project burn-up chart** — one PNG per essay, generated from the same 120-SP dataset, with the
      checkpoint for that block highlighted (`burnup-sprint1..4.png`).
- [x] the latest **running images / gif / video** of the module — every figure in section 4 is a capture of
      `http://localhost:3000` with the Node server and MySQL both up, so each one is only possible because the
      API answered. No mock-ups.
- [x] **code check-ins** for members whose work is development, with the content and link of the record that
      corresponds to the issue — section 5 of every essay is a table of `member | issue | commit | files |
      what changed`, and the commit links point at
      `https://github.com/ZZH666-A11Y/shanhai-travel/commit/<sha>`. The issue index with story points and
      commit mapping is `issues.md`.
- [x] **concrete results** for members whose work is testing — section 6 gives the executed assertions
      (43 automated + 18 manual), the failure list, and points at `test-report.md` for the full sheet.

## 3. Where the numbers come from

| Evidence | Source of truth |
| --- | --- |
| Story points, owners, states | `issues.md` (35 issues, 120 SP) |
| Burn-up data points | 18 / 46 / 63 / 82 / 95 / 108 / 115 / 120 SP over the 8 days, ideal line 15 SP/day |
| Commit SHAs and messages | `git log` of this repository, five integration commits |
| Automated test results | `scripts/smoke-api.ps1` → 43 assertions, `TOTAL=43 FAIL=0` |
| Manual test results | `test-report.md`, 18 UI cases |
| PSP hours | the PSP table at the end of each essay; the four blocks add up to 119.0 h for the team |

## 4. Regenerating the burn-up charts

`_scripts/make_burnup.py` (kept in the workspace, not in this repository) reads the same eight data points and
writes all four PNGs. If the numbers change, edit the point list there and re-run it with the project's Python
environment (`matplotlib` + `Pillow`), then replace the four PNGs in this folder and re-upload them to CSDN.

## 5. Language and tone

The essays are in English, matching the previous course blog. Keep the style when editing: short declarative
sentences, numbers before adjectives, no marketing vocabulary, and every claim traceable to a figure number, a
file path or a commit. Chinese is used only for member names and seeded content titles.
