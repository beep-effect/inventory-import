---
type: Decision
title: "Delete pull request head branches after merge"
date: 2026-11-26
state: answered
chose: benjamin
asked: dialog
options:
  - "Enable auto-merge and automatic head branch deletion"
  - "Enable auto-merge alone"
  - "Keep both settings off"
recommended: "Enable auto-merge and automatic head branch deletion"
answer: "Enable auto-merge and automatic head branch deletion"
governs:
  - packages/infra/src/GitHub.stack.ts#github
---

The original choice paired branch cleanup with the merge mechanism in use at the time. This stack setting governs branch cleanup only. A protected release branch retains its deletion protection.

[Original answers](../DECISIONS.md)
