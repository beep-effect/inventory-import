---
type: Exploration
title: Verifying the UI with ui-sdk
description: Which ui-sdk checks could expose failures in the kit and the inventory app, and where browser and human review still matter.
status: active
stage: shape
next: "Review the draft brief with Benjamin before seeding the goal."
---

# Verifying the UI with ui-sdk

The [request](CAPTURE.md) follows the [migration](../ui-sdk-migration/README.md).
The [first report](research/01-coverage.md) compares the installed SDK with checks we can find in the repository.

Benjamin chose [verification across the kit and app](decisions/2026-12-15-verification-scope.md).
For each candidate, identify the regression an agent can catch and what still needs a browser or visual review.

## Next question

Does the [draft brief](BRIEF.md) capture the [suite](decisions/2026-12-15-repeatable-suite.md) and [merge policy](decisions/2026-12-15-merge-policy.md) Benjamin wants?

## Trail

- 2026-12-15 — Opened the packet and traced the migration's agent test and the SDK's testing exports.
- 2026-12-15 — Benjamin chose to cover both kit behavior and application outcomes.
- 2026-12-15 — Benjamin required paired trials in the kit and app, including a visual defect.
- 2026-12-15 — Three Chromium runs distinguished missing names, skipped focus, clipping and a missing confirmation marker.
- 2026-12-15 — Benjamin chose a repeatable suite with three required checks and advisory geometry.
- 2026-12-15 — Reran all five cases successfully after integrating main at `8354b66fa4`, then drafted the brief.
