---
type: Decision
title: "The only hard stops are money, deletion, people and DNS"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Money, deletion, people, DNS"
  - "Money and deletion only"
  - "Money only"
recommended: "Money, deletion, people, DNS"
answer: "Money, deletion, people, DNS"
---

# The only hard stops are money, deletion, people and DNS

## Question

With write access to 1Password and the consoles, which actions stay Benjamin's whatever a goal says?

## Answer

Benjamin chose; the agent recommended the same. Agents never add or change a payment method or a paid plan; never
delete or archive a 1Password item or vault; never delete a repository, a database or an account resource that holds
data; never add or remove a member of an organization or account; and never change DNS or registrar records of a live
domain. Everything else procedural is theirs. Product and architecture decisions were never procedural and stay his.

## Rationale

Each is costly or impossible to undo. Rejected: money and deletion only, and money only.

## How to reverse

A new decision that adds or removes a stop; the rewritten "Asking Benjamin" block is its one source.
