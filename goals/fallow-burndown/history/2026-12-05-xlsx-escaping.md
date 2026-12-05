---
type: History
title: Writing XLSX cell text and XML references
description: The XLSX writer's encoding rules, round-trip examples and the two revisions measured for complexity and coverage.
---

# Writing XLSX cell text and XML references

At the [opening revision](2026-12-04-baseline.md), the XLSX writer's `escaped` function measured 27 cyclomatic
and 27 cognitive. Fallow estimated its CRAP at 184.5. The writer served two different needs. Cell text can
contain a lone surrogate, a control character or a literal Excel escape. Formulas, sheet names and number format
codes use XML character references to preserve whitespace.

The change gives each representation its own function. The cell writer iterates Unicode code points and keeps
a UTF-16 offset for recognizing literal Excel escapes in the input. The format registry still assigns style
numbers in first-use order. The round-trip tests cover text, formulas, formats and sheet names. Added examples
put a literal escape after an emoji and exercise adjacent, overlapping and incomplete escape spellings.

The [paired coverage run](https://github.com/beep-effect/inventory-import/actions/runs/47503431693) checks out
`4a96c84a8` and `8206a66ab`. Each job requests the full XLSX package suite under Vitest 5.1.2 with its matching V8
provider, an Istanbul map for the writer, and a Fallow health report on that revision.
