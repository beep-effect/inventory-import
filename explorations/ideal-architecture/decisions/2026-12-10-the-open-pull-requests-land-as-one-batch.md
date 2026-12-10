---
type: Decision
title: The open pull requests land as one batch through the gate
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
options:
  - One batch PR
  - Bypass green PRs only
  - Bypass all, repair after
  - Keep the gate
recommended: One batch PR
answer: One batch PR
---

# The open pull requests land as one batch through the gate

## Question

On 2026-12-10 forty-one pull requests were open: thirty-one waiting on CI, six red, three drafts and one green.
Benjamin asked whether to admin-bypass them all and repair `main` afterwards, since nobody reviews them and the
gate's one-at-a-time merging slows the packets down.

## Answer

The orchestrator merges every open non-draft pull request into one integration branch, `batch/2026-12-10`,
resolves the conflicts once, fixes that branch's red jobs, and merges it through the gate
([pull requests merge through a check at merge](2026-11-30-pull-requests-merge-through-a-check-at-merge.md)).
Each original pull request is marked merged once its head is in `main`.

## Why

An admin bypass of red pull requests turns `main` red, and the gate then refuses every session's merge until a
repair lands: the 2026-12-09 drain. One batch gets most of the speed with one CI run and one conflict resolution,
and `main` stays green.

## Rejected

- Bypass green PRs only: safe, but few were green; most were still pending.
- Bypass all, repair after: fastest to land, but blocks every gate until the repair is green.
- Keep the gate: the backlog grows faster than one-at-a-time merging clears it.

## How to reverse

A new decision that supersedes this one; the gate itself is unchanged.
