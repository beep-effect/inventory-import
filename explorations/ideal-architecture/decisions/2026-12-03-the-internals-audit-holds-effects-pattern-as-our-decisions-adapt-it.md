---
type: Decision
title: "the internals audit holds Effect's pattern as our decisions adapt it"
date: 2026-12-03
state: answered
---

Raised by [goals/public-surface](../../../goals/public-surface/SPEC.md), which Benjamin asked for on 2026-12-03. The
scout behind it found four places where our answered decisions depart from Effect's `internal/` pattern on purpose:
one pattern key per kind (module-taxonomy decision 25b), where Effect writes `"./*"` and `null` entries; kind endings
outside `internal/` ("file naming", 2026-11-18), where Effect names a file for its module; no barrels (module-taxonomy
decision 33), where Effect generates them; and UI packages with no `internal/`
([internal/ is no exemption in a UI package](2026-11-29-internal-is-no-exemption-in-a-ui-package.md)). He was asked by
dialog, with the recommended option first, and chose it.

- Question: what yardstick does the audit hold the 35 workspaces to?
- Answer: "Effect, as we adapt it (Recommended)". The four departures stand. The audit lists each with its decision.
  Everything else is held to Effect: `internal/` is never exported, nothing public re-exports from `internal/`, no
  internal type appears in a public signature, every package has closed `exports`, and names inside `internal/`
  follow a rule.
- Rationale: each departure was answered with its reasons less than a week ago. Reopening them would mean rewriting
  several hundred imports for no gain the person sees. Rejected: "Effect exactly, reopen all four" (the census asks
  about each departure again) and "Reopen only the UI rule" (changes ui-grammar's steps 11 to 13).
- Lands with: [goals/public-surface](../../../goals/public-surface/SPEC.md), its non-goal "Reopening an answered
  decision on our own account".
- Reverse: a new decision that reopens one departure, with the census's count of what it would move.
