---
type: Decision
title: "The four decisions superseded by hand are marked by the command"
date: 2026-12-03
state: answered
reversal: "Take `superseded_by:` out of the four and name each `state: superseded` in the list of values written before the freeze."
---

Question: four decisions under `explorations/ideal-architecture/decisions/` said `state: superseded` by hand, with the successor named only in a sentence: `2026-11-30-plain-vite-runs-the-model-worker-beside-the-site` (the one the goal's SPEC names), and three written on 2026-12-03, `db-migrate-renames-the-local-ledgers-rows`, `db-migrate-adds-the-folder-rows-beside-the-flat-ones` and `identity-ts-is-the-generators-and-no-law-requires-it`. None had `superseded_by:`, so `rg '^superseded_by:'` did not find every superseded decision. What happens to the four?

Answer: all four are marked the way a new one is. Each successor gains `supersedes:` (adding a key to an answered decision is allowed) and `bun run beep decisions supersede` writes `superseded_by:` into the four. Each is read as superseded whole, as its `state` already says, and no body changes. The pairs:

| Superseded | By |
| --- | --- |
| `2026-11-30-plain-vite-runs-the-model-worker-beside-the-site` | `2026-11-30-bun-run-dev-starts-alchemys-stack-and-keeps-its-data` |
| `2026-12-03-db-migrate-renames-the-local-ledgers-rows` | `2026-12-03-db-migrate-adds-the-folder-rows-beside-the-flat-ones` |
| `2026-12-03-db-migrate-adds-the-folder-rows-beside-the-flat-ones` | `2026-12-03-db-migrate-adds-the-missing-twin-of-each-ledger-row` |
| `2026-12-03-identity-ts-is-the-generators-and-no-law-requires-it` | `explorations/identity/decisions/2026-12-03-every-owned-workspace-has-identity-ts` |

The only value written before the freeze that stays a named exception is the sentence under `supersedes:` in `explorations/merge-conflicts/decisions/2026-11-29-no-law-registry.md`. He was asked by dialog, with this option first. "I chose; the agent recommended the same."

Rationale: the acceptance check becomes true with no exception to remember, and the old files say what replaced them to anyone who opens them. The identity decision's sentence on what still stands is restated by its successor, so reading it as superseded whole loses nothing. Rejected: marking only the three of 2026-12-03, and keeping all four as named exceptions with the check reworded.

Lands with: [`decisions-frozen`](../../../goals/decisions-frozen/SPEC.md), step 1.
