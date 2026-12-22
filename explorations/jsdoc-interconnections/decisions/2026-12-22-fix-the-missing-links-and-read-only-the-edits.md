---
type: Decision
title: "The link sweep fixes every missing link and reads only the blocks it changes"
date: 2026-12-22
state: answered
chose: benjamin
asked: dialog
decides: goals/doc-link-sweep
supersedes:
  - "explorations/jsdoc-interconnections/decisions/2026-12-15-review-proof#reading blocks the sweep does not change"
  - "explorations/jsdoc-interconnections/decisions/2026-12-15-scope#reviewing every export and existing block"
  - "explorations/jsdoc-interconnections/decisions/2026-12-15-required-relationships#reviewing every export for additional links"
options:
  - "Fix the gaps, read the edits"
  - "Read everything, as decided"
  - "Stop here"
recommended: "Fix the gaps, read the edits"
answer: "Fix the gaps, read the edits"
---

# The link sweep fixes every missing link and reads only the blocks it changes

## Question

The inventory at `2e69096c9d` counts 9,286 missing links between related exports, in 76 of 120 packages. The decisions of
2026-12-15 also ask two independent readers to read all 56,872 items, including those with nothing missing. At the
pilot's rate that is about 17,700 reader calls and 100 hours of reading, one after another. How much should the sweep
still read?

## Answer

I chose to fix the gaps and read the edits; the agent recommended the same.

- Every missing link is written, in every package.
- Two independent readers check each block the sweep changed. Three unresolved rounds still escalate.
- A block with no missing link is not read again.
- The check then requires zero missing links in the whole repository. Until then it refuses any new one.

The inventory's boundary stays as it was: all first-party modules, with generated and vendored files accounted for.

## Why

The check already finds a missing required link and a link that leads nowhere. Reading only the edits costs at most about
2,900 reader calls and 16 hours.

## What it gives up

A block nobody changed can keep a link that resolves but is poorly worded, or lack a useful link the check cannot
prove.

## How to reverse

Supersede this decision and run the full inventory review package by package.
