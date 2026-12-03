---
type: Decision
title: "Each of the three carried goals says `from: explorations/ideal-architecture` and gains `carriedFrom:`"
date: 2026-12-03
state: answered
reversal: "Set each `from:` to the exploration its `carriedFrom:` goal names, or drop `from:` from a carried goal."
---

Question: three goals were carried on from another goal and say so in `from:`: `ci-cache` (`goals/ci-speed`), `package-quality-loop` (`goals/quality`) and `quality-shortlist-build` (`goals/package-quality-loop`). By [`from:` is a link on goals only](2026-12-03-from-is-a-link-on-goals-only.md) each gains `carriedFrom:` for that goal. Which exploration does each one's `from:` then name? Following the chain gives `explorations/alchemy-domain` for two of them, through `goals/quality`, a packet that holds none of their decisions.

Answer: `explorations/ideal-architecture`, all three. `from:` names the packet where the goal's decisions are logged: `ci-cache` cites two of its decision files, `quality-shortlist-build` thirteen, and eleven decision files there name `package-quality-loop`. "I chose; the agent recommended the same."

Rationale: `goals/README.md` says `from:` names the exploration whose decisions the goal logs, and `bun run beep docs links explorations/ideal-architecture` then lists the three. Rejected: following the chain; a carried goal with `carriedFrom:` and no `from:`, which would appear under no packet.
