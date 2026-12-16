---
type: Decision
title: "Whether a driver keeps a target's session is learned on the first real session"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "On the first real session"
  - "On a development instance of the sign-in provider"
recommended: "On the first real session"
answer: "On the first real session"
---

# Whether a driver keeps a target's session is learned on the first real session

## Question

This repository's app opens already signed in, so no trial here shows whether the chosen browser driver keeps a
target's session after a restart. [Report 01](../research/01-the-tools.md) offers a trial on a development
instance of a sign-in provider, where a driver whose profile comes back signed out is ruled out. How is
it learned?

## Answer

Benjamin chose; the agent recommended the same. No trial runs against a sign-in provider's development instance.
Trial 1 picks the driver on what this repository's app can show. On the first session on a real target the
profile is closed and reopened; if it comes back signed out, the person signs in once more and the driver choice
is reopened.

## Rationale

- A development instance: the driver would be settled before a target is touched, at the cost of a new vendor
  account, and its settings would still not be the target's.

## How to reverse

Open the development instance and run the report's trial there.
