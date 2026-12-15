---
type: Decision
title: "Start app-sandbox and erp-ontology Slice 2 (catalog-and-shacl), holding kit-description for next wave"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Start app-sandbox and erp-ontology Slice 2 — Seed and launch app-sandbox (next in builder-runtime's signed order after app-history) plus catalog-and-shacl from Report 19 (starting with record/boundary spec and Slice 2 open choices); save kit-description for the next wave."
  - "Start app-sandbox and kit-description — Finish both remaining builder-runtime goals in parallel (disjoint code: Dynamic Worker loader vs @inventory/ui component descriptions) and hold erp-ontology Slice 2."
  - "Start all three (app-sandbox, kit-description, erp-ontology Slice 2) — Seed and launch all three independent lanes now across available Codex/Claude/Gemini headroom."
  - "Seed specs only, hold launches — Wait to launch new feature lanes until #1787 (Wave B) and #1805 (Move 4) finish."
recommended: "Start app-sandbox and erp-ontology Slice 2 — Seed and launch app-sandbox (next in builder-runtime's signed order after app-history) plus catalog-and-shacl from Report 19 (starting with record/boundary spec and Slice 2 open choices); save kit-description for the next wave."
answer: "Start app-sandbox and erp-ontology Slice 2 — Seed and launch app-sandbox (next in builder-runtime's signed order after app-history) plus catalog-and-shacl from Report 19 (starting with record/boundary spec and Slice 2 open choices); save kit-description for the next wave."
---

# Start app-sandbox and erp-ontology Slice 2 (catalog-and-shacl), holding kit-description for next wave

## Question

With `goals/app-history` (#1795) and `goals/ui-sdk-migration` (#1783) closed, `app-sandbox` and `kit-description` under [the builder-runtime exploration](../explorations/builder-runtime/README.md) are unblocked, and [report 19](../explorations/erp-ontology/research/19-catalog-and-shacl.md) prepared Slice 2 of [the erp-ontology exploration](../explorations/erp-ontology/README.md). Which of these should be seeded and started now?

## Answer

Start app-sandbox and erp-ontology Slice 2 — Seed and launch app-sandbox (next in builder-runtime's signed order after app-history) plus catalog-and-shacl from Report 19 (starting with record/boundary spec and Slice 2 open choices); save kit-description for the next wave. Benjamin chose; the agent recommended the same. This seeds [app-sandbox](../goals/app-sandbox/SPEC.md) and [catalog-and-shacl](../goals/catalog-and-shacl/SPEC.md) to launch after the seed lands on `main`, while holding `kit-description` for the following wave.

## Rationale

`app-sandbox` follows directly after `app-history` in the signed [builder-runtime brief](../explorations/builder-runtime/BRIEF.md#map), using the already-confirmed `workers_paid` test account subscription, while `catalog-and-shacl` advances the December 14 Slice 2 ontology decision starting with its boundary analysis and concrete-record questions. Holding `kit-description` keeps local compute and concurrent goal count balanced on DankStation.

- **Rejected — Start app-sandbox and kit-description:** Leaves [report 19](../explorations/erp-ontology/research/19-catalog-and-shacl.md) idle after yesterday's explicit Slice 2 selection.
- **Rejected — Start all three (app-sandbox, kit-description, erp-ontology Slice 2):** Adds extra parallel heavy build/CI demand before existing open PRs clear.
- **Rejected — Seed specs only, hold launches:** Leaves unblocked runtime and ontology design work idle unnecessarily.

## How to reverse

Record a new decision seeding or starting `kit-description` sooner or pausing either [app-sandbox](../goals/app-sandbox/SPEC.md) or [catalog-and-shacl](../goals/catalog-and-shacl/SPEC.md).
