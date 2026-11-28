# Sprint Essay — publishing guide (CSDN)

The sprint essay lives in this folder as a single Markdown file, [`sprint-essay.md`](sprint-essay.md). It covers
the whole eight-day sprint (2026-11-21 → 2026-11-28) with the four two-day checkpoints inside one document and
one burn-up chart, so it can be posted as one article without splitting the story across four posts.

| File | What it is |
| --- | --- |
| `sprint-essay.md` | The essay: abstract → sprint design → burn-up → what was built → code check-ins → test results → PSP → difficulties → retrospective → future work → conclusion → references |
| `burnup.png` | Figure 1, the burn-up chart with all four checkpoints marked (46 / 82 / 108 / 120 SP) |
| `issues.md` | Issue index (35 issues, 120 SP, owners, the commit that closes each one) — the source every check-in table cites |
| `test-report.md` | Historical test sheet: 43 numbered automated cases, 20 manual cases and defect log |
| `final-audit.md` | Current source traceability and reconciliation with historical results |

Screenshots referenced by the essay are in [`../screenshots/`](../screenshots/) (18 captures, all taken on the
running system with MySQL and the Node server up).

## 1. Publish it on CSDN

1. Open CSDN → 写文章 and switch the editor to **Markdown** (toolbar toggle on the right). Do not use the
   rich-text editor: it flattens the tables this essay depends on.
2. Paste the whole file. Put the H1 title in the CSDN title box and remove the H1 line from the body if CSDN
   shows the heading twice.
3. Upload the ten images (CSDN replaces each upload with its own `https://img-blog.csdnimg.cn/...` URL):
   `burnup.png`, then `01-home.jpg`, `02-destinations.jpg`, `03-destination-detail.jpg`, `04-booking.jpg`,
   `08b-profile-orders.jpg`, `09-publish.jpg`, `11-admin.jpg`, `12-insights.jpg` from `../screenshots/`.
4. Set 分类专栏 to `软件工程` (or your course column) and add tags `软件工程`, `Sprint`, `Node.js`, `MySQL`.
5. Publish. The essay reports the whole sprint, so the publication date should be 2026-11-28 (or later); the
   other three essays of the assignment are written by the other team members from the same `issues.md` and
   `test-report.md`.

Markdown survives CSDN as-is: tables, block quotes, fenced code and reference-style links all render.

## 2. Rubric checklist (what the essay must contain)

The assignment sheet asks for sprint essays published every two days across an eight-day sprint (30 % of the
grade, Course Objective 3). This essay carries every required element in one document:

- [x] the **project burn-up chart** — Figure 1, 120 SP scope, ideal line, actual completed line and the four
      checkpoints annotated; the eight daily values (0 / 18 / 46 / 63 / 82 / 95 / 108 / 115 / 120 SP) are stated
      in §3 so the chart can be re-derived.
- [x] the latest **running images / gif / video** of the module — Figures 2–9 are captures of
      `http://localhost:3000` with the Node server and MySQL both up, so each one is only possible because the
      API answered. No mock-ups, no prototype screenshots.
- [x] **code check-ins** for members whose work is development, with the content and the link of the record that
      corresponds to the issue — §5 has the five integration commits with GitHub links and a per-member table of
      `issue | commit | files | what the diff does`; the issue-to-commit index is `issues.md`.
- [x] **concrete results** for members whose work is testing — §6 lists the 43 automated assertions, the 20
      manual cases, the nine defects with root cause and fix, and the clean-machine acceptance run;
      `test-report.md` holds the full sheet.

## 3. Where the numbers come from

| Evidence | Source of truth |
| --- | --- |
| Story points, owners, states | `issues.md` (35 issues, 120 SP) |
| Burn-up data points | 0 / 18 / 46 / 63 / 82 / 95 / 108 / 115 / 120 SP over the eight days; ideal line 15 SP/day |
| Commit SHAs and messages | `git log` of this repository, five integration commits |
| Automated test results | `scripts/smoke-api.ps1` → 43 assertions, `TOTAL=43 FAIL=0` |
| Manual test results | `test-report.md`, 20 UI cases |
| PSP hours | §7 tables; the four blocks add up to 120.0 h actual against 113.8 h estimated (+5.4 %) |

## 4. Regenerating the burn-up chart

`_scripts/make_burnup_single.py` (kept in the workspace, outside this repository) holds the eight data points and
the palette (sand `#F6F2E9`, pine `#0E5A52`, coral `#E9663F`, sun `#F0C264`). If the numbers change, edit the
point list there, re-run it with the project's Python environment (`matplotlib`), and replace `burnup.png`.

## 5. Language and tone

The essay is in English, matching the previous course blog: short declarative sentences, numbers before
adjectives, no marketing vocabulary, and every claim traceable to a figure number, a file path or a commit.
Chinese appears only in member names and in seeded content titles.
