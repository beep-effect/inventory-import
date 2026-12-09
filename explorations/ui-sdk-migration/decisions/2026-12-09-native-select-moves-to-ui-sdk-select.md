---
type: Decision
title: "NativeSelect moves to ui-sdk's Select"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Move to ui-sdk Select"
  - "Keep the native <select>"
recommended: "Move to ui-sdk Select"
answer: "Move to ui-sdk Select"
---

# NativeSelect moves to ui-sdk's Select

## Question

Our `native-select` is a plain `<select>` imported by 8 files, and ui-sdk has no native-select part. ui-sdk's agent test (`createAgent`) does not see a bare `<select>`. Does it move to ui-sdk's `Select` or stay native?

## Answer

Move to ui-sdk Select.

## Rationale

I chose; the agent recommended the same. Moving it makes every select one component that agents and the agent test can read, and it looks like the other selects. The cost is the phone's system picker, which our popup replaces. Keeping the native element was rejected because it would stay invisible to the completion check ([report 02](../research/02-ui-sdk-api-and-component-map.md), 2.2).

## How to reverse it

A new answered decision in this folder that supersedes this one, before the migration's pull request merges; after it,
a follow-up pull request.
