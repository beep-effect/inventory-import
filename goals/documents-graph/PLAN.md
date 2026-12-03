---
type: Plan
title: "documents-graph, plan"
description: The eight steps of the documents-graph goal, a pull request each, and their status.
from: explorations/knowledge-format
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance; the
[brief](../../explorations/knowledge-format/BRIEF.md) holds the sketch. Status is `todo`, `doing`, `done` or
`dropped`, and nothing else is written in that cell but a link: a lane's notes go in `history/<date>-<lane>.md`.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | The corpus reader: the four folders read once, frontmatter parsed as YAML, body links taken outside code and resolved, a plain TypeScript graph; `bun run beep docs graph` prints the counts and the two lists of findings; nothing fails | nothing | done [history](history/2026-12-03-step-1-corpus-reader.md) |
| 2 | Frontmatter that is not a YAML mapping and a body link with no target fail `docs check`; the frozen log that does not parse is settled by Benjamin's word | 1 | done [history](history/2026-12-03-step-2-refusals.md) |
| 3 | OKF 0.3 held by our own TypeScript, the root `decisions/` included; the vendored Bash validator no longer run | 2 | done [history](history/2026-12-03-step-3-okf-0-3.md) |
| 4 | A schema for every document type; the closed list of types by Benjamin's word; an undeclared type or key a finding, then refused | 3 | done [history](history/2026-12-03-step-4-type-schemas.md) |
| 5 | Link fields with their kind, the types they take, their inverse's name and published property; identifiers resolved; a missing or wrong-kind target a finding, then refused | 4 | done [history](history/2026-12-03-step-5-link-fields.md) |
| 6 | `from:` on goals only: dropped from plans, histories, research reports and captures and renamed `about:` on references and notes by one command; `carriedFrom:` on the three carried goals; the two READMEs changed | 5 | doing [command](history/2026-12-03-step-6-origin-command.md) |
| 7 | `bun run beep docs links <packet>`; each "Opened from" fact moved onto its SPEC by a command; `goals:` and the Goals tables removed, a hand-written one refused; "goals without a brief" amended in the READMEs | 6 | doing [command](history/2026-12-03-step-7-packet-command.md) |
| 8 | Questions with must-fail fixtures; `decides` on a decision that reaches outside its folder; `bun run beep docs packet <goal>` | 5 | done [history](history/2026-12-03-step-8-questions.md) |

Steps 6 and 7 are sweeps. Step 8 does not wait on them.
