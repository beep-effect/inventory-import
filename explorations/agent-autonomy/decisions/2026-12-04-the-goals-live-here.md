---
type: Decision
title: "The packet and its goals live in this repository, and a step that changes another repository opens a pull request there"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Here, with PRs into the others"
  - "Workstation goals in beep-effect"
  - "Workstation goals in dankstation-ops"
recommended: "Here, with PRs into the others"
answer: "Here, with PRs into the others"
---

# The packet and its goals live in this repository, and a step that changes another repository opens a pull request there

## Question

The work spans this repository, beep-effect, dankstation-ops and the home directory, and the shared "Asking
Benjamin" block and the model manifest live in beep-effect. Where do the goals live?

## Answer

Benjamin chose; the agent recommended the same. Here. A step that changes beep-effect or dankstation-ops opens a pull
request in that repository, and the plan here records it. A file in the home directory, which no repository holds,
is edited in place with a dated backup beside it.

## Rationale

One place to read where the work stands. Rejected: the doctrine goals in beep-effect beside `agent-pool-doctrine`,
and the tooling goals as dankstation-ops records.

## How to reverse

Move a goal by a decision in both repositories; its SPEC there cites this packet.
