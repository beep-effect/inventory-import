---
type: Decision
title: "Main is checked once a night, by ci.yml's own night"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
options:
  - "Once, in ci.yml's night"
  - "Keep both"
  - "Drop the similar-code copy only"
recommended: "Once, in ci.yml's night"
answer: "Once, in ci.yml's night"
decides: goals/five-minute-jobs#3
---

# Main is checked once a night

## Question

`ci.yml`'s own night and the separate nightly workflows both run the model's proofs, its search, its fold and the whole
similar-code scan on main. Should each run once?

## Answer

Benjamin chose "Once, in ci.yml's night"; the agent recommended the same.

That copy stops merges when it fails, so it stays. What only the separate nightlies run stays with them: the walks,
every mutant, and Fallow's mutation sample.

## Options

- **Once, in ci.yml's night.** Saves about 25 minutes of runner time and four jobs a night. A failure caused by the
  runner itself has one chance a night to show, not two.
- **Keep both.** Both copies must be cut under five minutes, about four more jobs a night.
- **Drop the similar-code copy only.** The proofs, the search and the fold still run twice.

## Reversing it

Give the nightly workflow its steps again.
