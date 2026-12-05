---
type: Decision
title: "The check-selection brief matches"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "It matches; graduate it"
  - "It matches; hold the graduation"
  - "Changes first"
recommended: "It matches; graduate it"
answer: "It matches; graduate it"
---

# The check-selection brief matches

## Question

Does the [brief](../BRIEF.md) match what Benjamin wants built? He read a summary of its sketch, map and no-gos shown
beside the question; the pull request that adds this packet is where he reads its full wording.

## Answer

Benjamin chose "It matches; graduate it"; the agent recommended the same (dialog, 2026-12-05). The packet graduates
into the goal [check-selection](../../../goals/check-selection/SPEC.md). The goal is written and not started:
nothing is built until check-footprint's open pull requests on `ci.yml` have merged
([decision](2026-12-05-graduate-now-and-build-after-check-footprints-pull-requests.md)).

## Reversing it

A new answered decision that supersedes this one; a goal step already merged stays.
