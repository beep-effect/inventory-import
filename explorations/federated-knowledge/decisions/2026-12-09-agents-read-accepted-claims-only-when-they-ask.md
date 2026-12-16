---
type: Decision
title: "Agents read accepted claims only when they ask"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Only when asked"
  - "Short list at start"
  - "Nothing until goal 3"
recommended: "Only when asked"
answer: "Only when asked"
---

# Agents read accepted claims only when they ask

I chose; the agent recommended the same.

## Question

Do agent sessions receive accepted claims without asking? A new session starting on `goals/x` either has "`goals/x#3`: Blocked, waits on #1509" injected at its start, or gets it only when it calls the read.

## Answer

Only when asked: a read by work item through the CLI or the read-only MCP server. Nothing is injected.

## Rationale

The benchmarks the sceptics confirmed show memory both rescuing and harming coding agents, and a clean comparison with memory off needs nothing injected. Hooks differ across harnesses and some fail open ([report 07](../research/07-the-lanes-merged-and-checked.md), sections 3 and 4.7).

## How to reverse

A new decision that adds a list at session start, taken on the paired rescue and regression counts.
