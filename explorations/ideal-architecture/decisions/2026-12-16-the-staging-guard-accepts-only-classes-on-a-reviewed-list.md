---
type: Decision
title: "The staging guard accepts only new classes on a reviewed list"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "Only classes on a reviewed list"
  - "Any added class"
recommended: "Only classes on a reviewed list"
answer: "Only classes on a reviewed list"
---

# The staging guard accepts only new classes on a reviewed list

I chose; the agent recommended the same.

## Question

Which new Durable Object classes should staging's deploy guard let through?

## Answer

Only classes on a reviewed list. A new class is named in a list in the repository, in the pull request that adds it. A
test fails when the list and the code differ. The guard still refuses to remove, rename or move a class, or to change
the ID of an existing store.

## Rationale

A class cannot be rolled back, so one made or misnamed by mistake should not reach staging unseen. The test shows a
forgotten class before the merge instead of on staging. The cost is one line for each new class.

Rejected: any added class.

## How to reverse

A new decision that widens what the guard accepts.
