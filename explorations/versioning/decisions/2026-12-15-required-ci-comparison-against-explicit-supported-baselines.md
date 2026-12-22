---
type: Decision
title: "Refuse breaking changes with a required CI comparison against supported baselines"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Required CI comparison against explicit supported baselines"
  - "Snapshots plus release review"
recommended: "Required CI comparison against explicit supported baselines"
answer: "Required CI comparison against explicit supported baselines"
superseded_by:
  - "explorations/check-selection/decisions/2026-12-21-caller-tests-run-on-a-pull-request-only-when-the-app-is-reached#the caller tests on a pull request that does not reach the app"
---

# Refuse breaking changes with a required CI comparison against supported baselines

## Question

[Report 01](../research/01-surface-inventory.md) proposed per-surface contract checks across CLI, MCP, wire schemas, HTTP OpenAPI, and Model RPC. What enforcement mechanism should refuse breaking changes before they ship?

## Answer

Required CI comparison against explicit supported baselines. Benjamin chose; the agent recommended the same. PR and merge-queue CI generate candidate surface inventories and compare them against every approved supported baseline (even when a PR adds a new baseline), failing closed if any baseline or generator is missing and reporting the surface, operation, direction, and failing old fixture. Shipping an intentional break requires adding an independently addressable contract or compatibility adapter proved against old callers, and retiring a baseline requires a recorded support decision.

## Rationale

Automated CI comparison against pinned baselines fails closed on real incompatibilities instead of allowing same-PR snapshot updates or reviewer discretion to slip breaking changes into `main`.

- **Rejected — Snapshots plus release review:** Lower upfront setup, but relies on manual review and does not refuse breaking changes automatically when snapshots are refreshed in the same PR.

## How to reverse

Record a new decision replacing the failing CI comparison gate with review-only snapshot diffs.
