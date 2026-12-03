---
type: Decision
title: "the Drizzle skill comes back, without its MCP"
date: 2026-12-03
state: answered
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md). The skill was removed on 2026-11-18 with Drizzle itself ("Drizzle skill" in the frozen [DECISIONS.md](../DECISIONS.md), which this supersedes); its reverse was to re-add it from its source with the skills tool. He was asked by dialog, with the recommended option
first, and chose it.

- Question: does the Drizzle agent skill come back?
- Answer: "Re-add the skill, no MCP (Recommended)". The skill returns from its source. Our own rules (the table kind, checks, the batch bridge, the rebuild law) go in a new `docs/standards/tables.md` that it points to. The Drizzle MCP stays out.
- Rationale: every lane writes Drizzle as the release candidate has it; an MCP would give agents a route to databases. Rejected: "standards doc only".
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md).
- Reverse: remove the skill again.
