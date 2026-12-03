---
type: Decision
title: "drizzle-orm and drizzle-kit are pinned exactly at 1.0.0-rc.6"
date: 2026-12-03
state: answered
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md). `@alchemy.run/better-auth` declares an optional peer on exactly rc.5, and beep-effect is on rc.5. He was asked by dialog, with the recommended option
first, and chose it.

- Question: how are the two packages pinned?
- Answer: "Exact 1.0.0-rc.6 (Recommended)". Both exact in the root catalog, moved by hand as one group, as better-auth is. The optional-peer mismatch with `@alchemy.run/better-auth` (exactly rc.5) is accepted and recorded.
- Rationale: it is the version he named, and the two packages must move together. Rejected: "exact rc.5" and "latest rc at build time".
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md).
- Reverse: move both in one commit, after re-reading what changed.
