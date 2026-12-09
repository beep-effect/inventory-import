---
type: Decision
title: "@shadcn/lint stays"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep @shadcn/lint"
  - "Remove it too"
recommended: "Keep @shadcn/lint"
answer: "Keep @shadcn/lint"
decides: goals/ui-sdk-migration#1
---

# @shadcn/lint stays

## Question

`@shadcn/lint` lints Tailwind use and import paths, not shadcn components, and six package scripts run it. With the shadcn CLI, skill and MCP server retired, does it go too?

## Answer

Keep @shadcn/lint.

## Rationale

I chose; the agent recommended the same. It stays: removing it would mean writing a replacement Tailwind check inside this pull request. It can be renamed or replaced later.

## How to reverse it

A new answered decision in this folder that supersedes this one.
