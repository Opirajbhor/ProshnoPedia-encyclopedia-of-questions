# DATA_INVENTORY.md

Live counts from the Supabase project (verified 2026-11-05, dataset `2.0.0-db`).

## Totals

| Dataset | Questions | Papers | Subjects | Years |
|---|---:|---:|---:|---|
| BCS Preliminary | **5,350** | 41 (10th–50th) | 10 | 1989–2026 |
| NTRCA | **3,000** | 30 (7th–18th) | 4 | 2011–2024 |
| **Total** | **8,350** | **71** | 11 (shared ids) | — |

Rejected on import: 0 BCS, 0 NTRCA. Figures: 808 files in `question-images`.

## Tracks

| Track | Questions | Papers |
|---|---:|---:|
| `bcs` | 5,350 | 41 |
| `ntrca-school` | 900 | 9 |
| `ntrca-school2` | 900 | 9 |
| `ntrca-college` | 1,200 | 12 |

## BCS subject coverage

| Subject | Questions | Topics (syllabus) |
|---|---:|---:|
| Bangla Language & Literature | 1,008 | 66 |
| English Language & Literature | 977 | 48 |
| Bangladesh Affairs | 831 | 51 |
| International Affairs | 747 | 29 |
| Geography, Environment & Disaster Management | 165 | 16 |
| General Science | 517 | 54 |
| Computer & Information Technology | 201 | 46 |
| Mathematical Reasoning | 564 | 27 |
| Mental Ability | 214 | 6 |
| Ethics, Values & Good Governance | 126 | 10 |
| **Total** | **5,350** | **353** |

## NTRCA subject coverage

| Subject | School | School-2 | College |
|---|---:|---:|---:|
| Bangla | 226 | 223 | 300 |
| English | 225 | 227 | 300 |
| General Mathematics | 225 | 225 | 300 |
| General Knowledge | 224 | 225 | 300 |
| **Total** | **900** | **900** | **1,200** |

## Syllabus structure (as loaded)

| Track | Chapters | Topics |
|---|---:|---:|
| BCS | 46 | 353 |
| NTRCA School & School-2 (each) | 8 | 76 |
| NTRCA College | 9 | 62 |
| **Stored rows** | **71** | **567** |

- School topics: Bangla 10, English 8, Mathematics 21 (Arithmetic 8, Algebra 7, Geometry 6),
  General Knowledge 37 (Bangladesh 18, International 12, Science 7).
- College topics: Bangla 10 (adds title selection + practical grammar), English 9, Mathematics 17
  (adds Mensuration + Trigonometry), General Knowledge 26.
- The two levels are deliberately not merged: the College list is stored separately.

## Quality flags

| Flag | Count |
|---|---:|
| `image-question` | 766 |
| `duplicate` | 340 (261 groups) |
| `answer-conflict` | 135 |
| `empty-question-text` | 37 |
| `missing-answer` | 11 |
| `missing-explanation` | 2 |

1,100 of 8,350 rows (13.2%) carry at least one flag. They are kept, labelled, and skipped by default in
practice/exams.

## Topic classification

**0 questions are classified below subject level.** Both sources classify by subject only. Topic pages therefore
show syllabus + notes + an explicit "no question tagged to this topic" state, and topic exams are disabled.

## Not imported

`RusulAzom/bcspark` (no licence), `9thgradeai` questions (only 51; used for the BCS syllabus tree instead),
`Lokkho` (demo data, proprietary), `firuz-hasan/ntrca-questions-bank` (.docx only),
`jabedomorbappi/ntrca-prep-with-ai` (AI-generated).

## Refreshing

```bash
pnpm data:import && pnpm data:validate && pnpm data:load
# syllabus-only change:
pnpm data:import && pnpm data:load --syllabus
```
