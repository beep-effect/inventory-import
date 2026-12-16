---
type: Decision
title: Read existing AI conversations first
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - Existing content first
  - Both, separately
  - Model clients only
recommended: Existing content first
answer: Existing content first
---

# Read existing AI conversations first

## Question

What should Claude, ChatGPT, Grok and Gemini drivers cover?

## Answer

Benjamin chose “Existing content first”. Investigate supported history APIs and approved exports.
Keep model calls in the existing AI work.

## Rationale

I recommended this because an inference key does not establish access to prior conversations.
Planning both would duplicate model work. Model clients alone would miss the source material.

## How to reverse

Supersede this decision if a named ingestion task needs new inference operations. Check the
[port plan](../../../goals/knowledge-substrate-ports/SPEC.md) first.
