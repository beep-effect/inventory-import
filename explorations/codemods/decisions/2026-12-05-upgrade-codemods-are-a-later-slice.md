---
type: Decision
title: "Codemods for dependency upgrades are in scope, as a later slice"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "In scope, a later slice"
  - "In scope, first slice"
  - "Out of scope"
recommended: "In scope, a later slice"
answer: "In scope, a later slice"
---

# Upgrade codemods are a later slice

## Question

A re-pin of Effect or Alchemy can move an API, and the `deprecated-apis` law refuses each use with no repair. Are
codemods for dependency upgrades part of this packet?

## Answer

Benjamin chose "In scope, a later slice"; the agent recommended the same (dialog, 2026-12-05).

## Options

- **In scope, a later slice.** The packet designs how an upgrade codemod is written and shipped (one command for an
  API move, run as a sweep with the re-pin). The first goal is repairs for our own laws; an upgrade codemod is
  written when the next re-pin needs one.
- **In scope, first slice.** Start with a rename table that `deprecated-apis` reads and repairs from; the daily
  refusal loop waits.
- **Out of scope.** Our own laws only; upgrades stay hand work or get their own packet.

Recommended: the first. The design costs little now and the codemod itself is worth writing only against a real
API move.

## Reversing it

A new answered decision that supersedes this one, moving the slice earlier or out.
