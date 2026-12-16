---
type: Decision
title: "Four edit hooks fold into one command that parses once, fixes, formats and reports"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Fold four hooks into one"
  - "Add fixes to format-hook only"
recommended: "Fold four hooks into one"
answer: "Fold four hooks into one"
---

# One edit hook parses once

## Question

One agent edit starts five hook processes (`laws format-hook`, `hook defaults`, `hook shapes`, `hook idioms`,
`hook schema-idiom`), which parse the edited file at least twice
([research 02](../research/02-engines-and-costs.md#4-the-edit-hook)). How does the edit hook carry the safe fixes?

## Answer

Benjamin chose "Fold four hooks into one"; the agent recommended the same (dialog, 2026-12-05).

## Options

- **Fold four hooks into one.** `format-hook`, `hook defaults`, `hook shapes` and `hook idioms` become one command
  that parses the file once, applies the safe fixes, formats and reports. One CLI start in place of four: about 1 s
  of CPU less an edit, an estimate from the audit's figure for one start, never measured. The hook still never
  refuses and never fails.
- **Add fixes to format-hook only.** The smallest change; the other hooks parse the file again and every edit still
  pays five starts.

Recommended: the first. The fixes need one parse of the file in any case, and the other three hooks can read the
same tree.

## Reversing it

A new answered decision that supersedes this one; the four hook entries return to the harness settings.
