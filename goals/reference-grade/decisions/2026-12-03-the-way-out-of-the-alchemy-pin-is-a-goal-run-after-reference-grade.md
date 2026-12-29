---
type: Decision
title: "the way out of the Alchemy pin is a goal of its own, opened now and run after reference-grade"
date: 2026-12-03
state: superseded
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-29-alchemy-off-the-pin-is-removed"
---

Raised by [goals/reference-grade](../SPEC.md), step 12. He was asked by dialog through the orchestrator, with the
recommended option first, and chose it; the agent recommended the same.

On 2026-12-03, `bun run beep vendor alchemy ceiling` read npm's `latest` of all seven Alchemy packages the code
imports, `2.0.0-beta.88`, published that morning, and found it holds all 182 blocks the code imports, `Decision`,
`Relation` and `Verify` among them: the blocks the pin in `vendor/alchemy` was kept for. A name held is not a behaviour
kept; only `bun run check:full -- --force` on the release says that.

- Question: when does the goal that replaces the pin with npm's releases start?
- Answer: "Open it, run after (Recommended)". The goal packet is written now, as a Markdown-only pull request
  ([goals/alchemy-off-the-pin](../../alchemy-off-the-pin/SPEC.md), from the five steps of `vendor/alchemy/README.md`,
  "The way out"), and run once reference-grade's open steps are done.
- Rationale: the pin is a standing dependency risk, since the library's registry deletes a build of `main` a week
  after `main` moves on; running the goal later keeps a `check:full -- --force` out of the CI lane while root-scripts
  and ui-grammar merge. Rejected: "open and run it now" and "wait for a release".
- Lands with: [goals/alchemy-off-the-pin](../../alchemy-off-the-pin/PLAN.md).
- Reverse: mark the goal `dropped` and keep the pin; `alchemy:repin` keeps working.
