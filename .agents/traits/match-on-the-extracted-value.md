---
name: match-on-the-extracted-value
subject: "Ordered cases that parse or normalize an open input."
requirement: "Use Match.whenFilter when a case needs its extracted value and ordered dispatch removes repeated parsing or repeated unpacking across alternatives."
applicability: "Owned TypeScript. Keep a single clear Option branch, an owning union matcher and failures that carry diagnostics. Preserve case order and fallback."
purpose: "Give each handler the value its parser accepted and keep precedence visible."
---

A numeric date and two written date formats can each extract their capture groups once. Each handler receives the three captures for its format. A date with two valid readings keeps both.
