---
type: Decision
title: "A rewrite that changes behaviour is a reviewed codemod, even where the rule asks for that change"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Reviewed: any change"
  - "Safe in lint:fix only"
  - "Safe when it is the rule's aim"
recommended: "Reviewed: any change"
answer: "Reviewed: any change"
---

# A rewrite that changes behaviour is reviewed

## Question

Some rewrites change behaviour only in the way the rule asks, with no choice left: `String(cause)` to
`Formatter.format(cause)` (`cause-string`), `ml-2` to `ms-2` (`direction-classes`, the same unless the page reads
right to left), severity Warn on a 409 error (`reporting`). Are they safe fixes or reviewed codemods?

## Answer

Benjamin chose "Reviewed: any change"; the agent recommended the same (dialog, 2026-12-05).

## Options

- **Reviewed: any change.** A safe fix keeps behaviour, as
  [the two tiers](2026-12-05-a-fix-is-safe-or-reviewed.md) say. These three laws are repaired by sweep pull requests
  someone reads, never unasked.
- **Safe in lint:fix only.** Applied before a commit, where the author sees the diff, never in the hook. A third
  tier.
- **Safe when it is the rule's aim.** Safe wherever the standard names the one rewrite; a wrong reading of the aim
  lands unread.

Recommended: the first.

## Reversing it

A new answered decision that supersedes this one; each law it moves is classed again.
