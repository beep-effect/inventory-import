---
type: Decision
title: "The knowledge-substrate goal is one pull request: the packet and all six waves"
date: 2026-12-09
state: superseded
chose: benjamin
asked: chat
options:
  - "One pull request for each wave"
  - "One pull request"
recommended: "One pull request for each wave"
answer: "One pull request"
decides: goals/knowledge-substrate-ports
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-14-knowledge-substrate-wave-a-checkpoint-merges-now"
---

# The knowledge-substrate goal is one pull request

## Question

The first plan had seven pull requests: the packet, then one for each of the six waves, so that partial progress
could land as the brief asked. Should the goal keep that shape, or land as a single pull request?

## Answer

"One pull request". Benjamin wrote "Do this in one PR" after the packet's pull request (#1509) opened. He chose
against the plan's seven, which the agent had recommended. The packet, the capability kind, every wave and the
closing note all land in #1509, on the branch `knowledge-substrate-ports/packet`. The waves stay as the order of
work, and each wave is one or more commits. The branch is never broken between commits, and each package passes
every law before the next one is started, as in
[the modeling port](2026-12-05-the-modeling-port-stays-one-pull-request.md).

The branch carries no port commit until the modeling-ports porting pull request has merged and `main` has been
merged into the branch, so the pull request is never stacked on an unmerged branch. Until then, it holds the packet
and the work that needs no modeling-ports code: the census and the capability kind.

- Rejected: "One pull request for each wave".
- Lands with: [goals/knowledge-substrate-ports](../../../goals/knowledge-substrate-ports/SPEC.md).
