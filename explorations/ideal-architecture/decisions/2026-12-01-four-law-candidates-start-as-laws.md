---
type: Decision
title: "Four of the loop's law candidates start as laws, each with a ledger at today's count"
date: 2026-12-01
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/loopLawsCode.ts
---

**Decision:** 8 law candidates: patterns the loop saw in three packages or more that bun run check could refuse, each starting a ledger at today's count (goals/package-quality-loop/PLAN.md, 'Law candidates'). (1+2) Tests that narrow a Result, Exit or Option by hand, or with expect(...).toBe(true): 381 and 314 lines, one rule. (3) O.match with onSome identity instead of O.getOrElse: 343 lines. (4) Spreading an S.Class or S.Opaque value instead of X.make: needs a typed lint. (5) Union-of-string-literal type aliases instead of LiteralKit: 226 lines. (6) disableChecks: true in .make with no comment: 504 lines. (7) Arrow test bodies returning Effect.gen: 66. (8) A discarded O.map or O.flatMap statement: needs a syntax scan. Which do you start? Held by the package quality loop; shortlist round 7 ([shortlist](../../../goals/package-quality-loop/shortlist.md), "Laws").

**Answer:** Start the 4 grep laws. Start 1+2 as one law, plus 3, 5 and 7. Each is mechanical, counted by git grep, and prints the fix. 4, 6 and 8 wait: they need a typed or syntax scan, or a comment convention settled first. I chose; the agent recommended the same.

**Why:** Each of the four is mechanical, counted by git grep and prints the fix: hand-narrowed test results (one law for both spellings), O.match with an identity onSome, string-literal union type aliases, and arrow test bodies returning Effect.gen. The Opaque spread, disableChecks without a comment and the discarded O.map wait for a typed or syntax scan, or a comment convention. Rejected: Start all eight (Every candidate becomes a law with a ledger now, including the typed and syntax scans); Start none now (The candidates stay listed in PLAN.md).

**Where:** the candidates in `goals/package-quality-loop/PLAN.md`, "Law candidates". Not started yet.
