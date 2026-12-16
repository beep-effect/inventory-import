---
type: Decision
title: "Sessions follow their pull requests with gh, not a T3 watch"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
options:
  - "Unwatch PRs, poll with gh"
  - "Guard loop on every open PR"
  - "Let it be"
recommended: "Unwatch PRs, poll with gh"
answer: "Unwatch PRs, poll with gh"
---

# Sessions follow their pull requests with gh, not a T3 watch

## Question

Something acting as `kriegcloud` turns on auto-merge for open pull requests. On 2026-12-10, #1556 got auto-merge
at 03:59:59Z, 40 s after its T3 watch began. It was added to the merge queue at 04:04:21Z and merged at 04:25:59Z, while
`bun run beep pr merge` was refusing every merge because main's nightly run was red. The same actor re-armed #1538
eight times and #1553 five times, each time within about a minute of a push. On 2026-12-04 it readied held drafts
(memory note `t3-watch-flips-drafts`). The merge queue still ran CI on the merge group, but the gate's rule that
nothing lands on a red main was skipped. What do we do?

## Answer

Unwatch PRs, poll with gh. I chose; the agent recommended the same. Every session drops its T3 pull-request watch and
follows its pull request with `gh event listen` or the gate's own `--wait`. This tests the strongest lead, the timing
after a watch begins or a push lands, and it can be undone.

## How to reverse

If auto-merge still appears on unwatched pull requests, the watch is ruled out: restore the watches and choose again,
between a guard loop on every open pull request and finding the credential's other user.
