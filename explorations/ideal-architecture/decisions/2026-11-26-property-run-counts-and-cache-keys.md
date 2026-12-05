---
type: Decision
title: "Property sample sizes participate in test cache keys"
date: 2026-11-26
state: answered
chose: benjamin
asked: dialog
options:
  - "Select the sample size with a variable included in each test task’s cache key"
  - "Keep the same sample size everywhere"
  - "Increase the nightly sample size"
recommended: "Select the sample size with a variable included in each test task’s cache key"
answer: "Select the sample size with a variable included in each test task’s cache key"
governs:
  - vitest.shared.ts#propertyRuns
---

A short property run cannot stand in for a full run. Include the setting in the task hash so cached results
retain their sample size. When a pull request can share the full-run cache, it can select the same sample as main
and reuse results for unchanged inputs.

[Original decision, item 4](../DECISIONS.md#2026-11-26--ci-speed-the-split-the-seeds-the-cache-and-the-run-counts) · [Shared-cache follow-up](../DECISIONS.md#2026-11-26--ci-speed-property-run-counts-once-the-cache-is-shared)
