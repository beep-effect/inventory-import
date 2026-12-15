---
type: Exploration
title: Versioning
description: Versioning of the CLIs, MCP servers, schemas, and APIs - what a version is, what a breaking change is, and the check that refuses one.
status: active
stage: research
next: Review the compatibility scope, support windows and first baseline with Benjamin.
---

# Versioning

What a version is across this repository's CLIs, MCP servers, schemas, and APIs, what counts as a breaking change on each surface, and what check refuses an unversioned or breaking change before it ships.

Opened under [the third packet decision](../ideal-architecture/decisions/2026-12-08-the-third-packet-is-versioning.md) once [the active exploration cap update](../ideal-architecture/decisions/2026-12-14-held-brief-complete-explorations-exempt-from-cap-open-versioning.md) exempted brief-complete held packets from blocking new exploration slots.

The [surface inventory](research/01-surface-inventory.md) maps the active CLIs, MCP servers, wire contracts and HTTP and Model APIs. Its [decision questions](research/01-surface-inventory.md#decisions-for-benjamin) propose compatibility identities, breaking-change rules, a CI gate and a first consumer baseline.

## Trail

- 2026-12-14 — Opened the packet in `capture` stage under [the active exploration cap update](../ideal-architecture/decisions/2026-12-14-held-brief-complete-explorations-exempt-from-cap-open-versioning.md).
- 2026-12-14 — Inventoried the repository surfaces and derived the first compatibility questions from their current consumers.
