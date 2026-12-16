---
type: Decision
title: "The auth screens are one goal in four pull requests"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "One goal, a few PRs"
  - "One goal, one PR"
  - "Two goals"
recommended: "One goal, a few PRs"
answer: "One goal, a few PRs"
---

## Question

The answers of this packet add up to a large goal. How does it land?

## Answer

Benjamin chose "One goal, a few PRs"; the agent recommended the same. One goal, built in four pull requests, each
releasable alone:

1. The driver's outcomes, the stage flags, the fresh sign-in prompt and the sign-in card.
2. The settings page and its sections.
3. Mail on D1 previews and one mail per purpose.
4. The organization page, People's views, the device and consent frames and the operator banner.

## Rationale

- Security-sensitive code is reviewed in parts, and each part reaches people when it is done.
- Rejected, one pull request: the largest review, with sign-in, mail and the server changing at once.
- Rejected, two goals: the decisions are one packet's, and the first pull request already serves both halves.

## How to reverse

A new decision that merges or splits the pull requests.
