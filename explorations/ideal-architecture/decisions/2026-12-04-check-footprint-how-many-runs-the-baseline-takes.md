---
type: Decision
title: "The baseline takes ten runs of each check and three of each push"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Ten checks, three pushes"
  - "Ten of everything"
  - "Three of everything"
recommended: "Ten checks, three pushes"
answer: "Ten checks, three pushes"
decides: goals/check-footprint#1
---

I chose that the baseline of [check-footprint](../../../goals/check-footprint/SPEC.md) takes ten runs each of a warm
`bun run check` and a one-file `check:changed`, three each of a push of a code change and a push of a Markdown file,
one run each of four checks at once and of two pushes at once, and three each of a type check, `promises:check` and
a test run alone. The agent recommended the same.

The acceptance line said ten runs of each. A push through the hook takes 26 to 33 minutes, so ten of each kind of
push is about ten hours of hook on a machine other agents are using. The nine pushes of 2026-12-03 spread little
(1,675 to 1,968 s), so three are enough to halve against. The short runs vary more with what else the host is doing
and keep their ten.

Turned down: ten of everything (about twelve hours), and three of everything (thin for the short runs).
