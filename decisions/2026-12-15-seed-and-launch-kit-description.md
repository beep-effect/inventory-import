---
type: Decision
title: "Seed and launch goals/kit-description"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Seed goals/kit-description and launch now — Write SPEC.md and PLAN.md from explorations/builder-runtime/BRIEF.md and start a thread on the new ComponentDescription schema (holding edits inside @inventory/ui until doc-migration merges its @inventory/ui PR)."
  - "Seed goals/kit-description now, launch after doc-migration finishes @inventory/ui — Land the goal docs on main first and start the implementation thread once @inventory/ui is completely clear of doc-migration."
  - "Defer kit-description — Leave explorations/builder-runtime with workflow-table, app-history, and app-sandbox complete and hold kit-description for a later wave."
recommended: "Seed goals/kit-description and launch now — Write SPEC.md and PLAN.md from explorations/builder-runtime/BRIEF.md and start a thread on the new ComponentDescription schema (holding edits inside @inventory/ui until doc-migration merges its @inventory/ui PR)."
answer: "Seed goals/kit-description and launch now — Write SPEC.md and PLAN.md from explorations/builder-runtime/BRIEF.md and start a thread on the new ComponentDescription schema (holding edits inside @inventory/ui until doc-migration merges its @inventory/ui PR)."
---

# Seed and launch `goals/kit-description`

I chose; the agent recommended the same.

## Question

Both [goals/app-sandbox](../goals/app-sandbox/SPEC.md) and [goals/ui-sdk-migration](../goals/ui-sdk-migration/SPEC.md) are complete, unblocking `kit-description` (the remaining goal of [explorations/builder-runtime/BRIEF.md](../explorations/builder-runtime/BRIEF.md): one `ComponentDescription` schema drawn by React first, starting with `StatusPill`). Should we seed and start [goals/kit-description](../goals/kit-description/SPEC.md)?

## Answer

Seed goals/kit-description and launch now — Write SPEC.md and PLAN.md from explorations/builder-runtime/BRIEF.md and start a thread on the new ComponentDescription schema (holding edits inside @inventory/ui until doc-migration merges its @inventory/ui PR).

## Rationale

All prerequisites named in [the builder-runtime brief](../explorations/builder-runtime/BRIEF.md) are settled on `main`. Starting now lets the new thread author the `ComponentDescription` schema and validation suite cleanly while coordinating edits inside `@inventory/ui` behind `goals/doc-migration`'s active `@inventory/ui` pass.

- **Rejected — Seed goals/kit-description now, launch after doc-migration finishes @inventory/ui:** Delays schema design unnecessarily when Step 1 sits outside `@inventory/ui` files.
- **Rejected — Defer kit-description:** Leaves the final slice of [explorations/builder-runtime/BRIEF.md](../explorations/builder-runtime/BRIEF.md) idle despite cleared dependencies.

## How to reverse

Update [goals/kit-description/PLAN.md](../goals/kit-description/PLAN.md) or record a new decision pausing or closing [goals/kit-description](../goals/kit-description/SPEC.md).
