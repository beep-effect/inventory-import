---
type: Decision
title: "a skeleton beside its component is held by its name; no law reads data-slot"
date: 2026-11-30
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/componentNamesCode.ts
---

Met by the pilot (step 4 of [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md)): `ViewsSkeleton` has a slot of its
own (`data-slot="views-skeleton"`), while `PageHeaderSkeleton` is drawn from the header's parts and carries their
slots. Counted on 2026-11-30: only the pilot's 8 parts carry a `data-slot`, out of 40 exported house components.
Asked by dialog, the recommended option first. He chose the recommended option.

- Question: how does a skeleton that sits beside its component mark itself?
- Answer: "Names only; no slot rule (Recommended)": a skeleton is `<Stem>Skeleton` in its component's file, which
  the `component-names` law holds. No law reads `data-slot`, and the pilot stays as it is.
- Rationale: the name is what a reader and a law can rely on; a slot is a hook for styles and tests where one is
  wanted. Rejected: "Every house part sets data-slot" (32 components in 22 files start in a ledger);
  "A skeleton carries its component's slots" (`ViewsSkeleton` drops its own; no law holds it).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 6, `component-names`.
- Reverse: add a slot rule to the law, with today's parts as its ledger.
