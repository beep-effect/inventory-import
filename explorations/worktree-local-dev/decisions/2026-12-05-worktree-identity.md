---
type: Decision
title: What owns a worktree’s local URL and Docker services
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
answer: Stable per checkout
options:
  - Stable per checkout
  - Follow the branch
recommended: Stable per checkout
---

# What owns a worktree’s local URL and Docker services

## Question

When an agent changes branches inside an existing worktree, should its app URL, Grafana URL and Docker project stay with that checkout or follow the branch?

## Answer

Benjamin chose “Stable per checkout.” A branch switch or detached HEAD keeps the same service instances and browser origins.

## Rationale

A readable checkout label with a short unique suffix can keep bookmarks, the browser origin and the service owner stable across branch changes and detached HEADs. Alchemy already scopes its Worker names to a checkout. Portless’s default branch prefix reads like the feature name, but branch changes require reconciling routes and services, and two names can normalize alike. Both designs need a collision test.

## How to reverse

Change the identity rule with a migration for active routes, projects and any origin-bound credentials.
