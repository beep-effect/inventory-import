---
type: Decision
title: "Finish the UTF-8 goal through the merge gate"
date: 2026-12-15
state: answered
decides: goals/utf8-byte-size
chose: benjamin
asked: dialog
options:
  - "Merge through the gate once green and verify goal completion"
  - "Leave the PR open and mergeable with the packet ready, deferring formal completion"
recommended: "Merge through the gate once green and verify goal completion"
answer: "Merge through the gate once green and verify goal completion"
---

# Finish the UTF-8 goal through the merge gate

## Question

Where should the single pull request stop?

## Answer

Merge through the gate once green and verify goal completion.

## Reason

The goal command reads main and requires all pull requests to have merged. Leaving this one open would defer completion.

## Reversal

Record a superseding decision and update the goal and its checks together.
