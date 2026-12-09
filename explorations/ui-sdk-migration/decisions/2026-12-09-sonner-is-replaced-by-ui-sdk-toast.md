---
type: Decision
title: "Sonner is replaced by ui-sdk's toast"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Replace with ui-sdk toast"
  - "Keep sonner"
recommended: "Replace with ui-sdk toast"
answer: "Replace with ui-sdk toast"
---

# Sonner is replaced by ui-sdk's toast

## Question

Sonner is the one library consumers import directly: 17 source files and 2 tests call `toast` from `"sonner"`, besides the shared helper in `packages/client` ([report 03](../research/03-repository-census.md), finding 2). ui-sdk has its own toast. Does the pull request replace sonner?

## Answer

Replace with ui-sdk toast.

## Rationale

I chose; the agent recommended the same. A toast helper in `@inventory/ui` over `@ui-sdk/react/toast` keeps the call sites short, the 19 files move to it, and sonner leaves the repository. An action's `onClick` becomes `onAction` ([report 02](../research/02-ui-sdk-api-and-component-map.md), 1.3). Keeping sonner was rejected: the move to ui-sdk would not be complete.

## How to reverse it

A new answered decision in this folder that supersedes this one, before the migration's pull request merges; after it,
a follow-up pull request.
