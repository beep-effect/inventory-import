---
type: Exploration
title: Versioning
description: Versioning of the CLIs, MCP servers, schemas, and APIs - what a version is, what a breaking change is, and the check that refuses one.
status: active
stage: shape
next: Verify live protocol/route baselines for Inventory v1 items read and list_items MCP read, then draft BRIEF.md for Benjamin's confirmation.
---

# Versioning

What a version is across this repository's CLIs, MCP servers, schemas, and APIs, what counts as a breaking change on each surface, and what check refuses an unversioned or breaking change before it ships.

Opened under [the third packet decision](../ideal-architecture/decisions/2026-12-08-the-third-packet-is-versioning.md) once [the active exploration cap update](../ideal-architecture/decisions/2026-12-14-held-brief-complete-explorations-exempt-from-cap-open-versioning.md) exempted brief-complete held packets from blocking new exploration slots.

The [surface inventory](research/01-surface-inventory.md) maps the active CLIs, MCP servers, wire contracts and HTTP and Model APIs. Its [decision questions](research/01-surface-inventory.md#decisions-for-benjamin) propose compatibility identities, breaking-change rules, a CI gate and a first consumer baseline.

## Decisions

Settled via dialog on 2026-12-15:

- [Versions use release identity plus per-surface compatibility identities](decisions/2026-12-15-release-identity-plus-per-surface-compatibility-identities.md).
- [Judge breaking changes by caller direction and deployment skew](decisions/2026-12-15-breaking-changes-judged-by-caller-direction-and-deployment-skew.md).
- [Refuse breaking changes with a required CI comparison against supported baselines](decisions/2026-12-15-required-ci-comparison-against-explicit-supported-baselines.md).
- [First baseline protects Inventory v1 items read and list_items MCP read](decisions/2026-12-15-first-baseline-protects-inventory-v1-and-list-items-mcp.md).

## Trail

- 2026-12-14 — Opened the packet in `capture` stage under [the active exploration cap update](../ideal-architecture/decisions/2026-12-14-held-brief-complete-explorations-exempt-from-cap-open-versioning.md).
- 2026-12-14 — Inventoried the repository surfaces and derived the first compatibility questions from their current consumers.
- 2026-12-15 — Settled all four compatibility and baseline decisions via dialog and advanced to `shape`.
