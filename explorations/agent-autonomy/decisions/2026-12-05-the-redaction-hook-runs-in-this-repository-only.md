---
type: Decision
title: "The redaction hook runs in this repository's sessions only"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/blind-secret-capture#5
options:
  - "This repo only for now"
  - "Home entry on the main checkout"
  - "Dedicated clean main checkout"
recommended: "This repo only for now"
answer: "This repo only for now"
---

# The redaction hook runs in this repository's sessions only

## Question

`beep hook redact` replaces secret-shaped values in tool output before the model reads it, through this repository's `.claude/settings.json`. Should it also run in sessions outside this repository?

## Answer

I chose this repository only for now; the agent recommended the same. The capture commands run only here, and a home entry pointing at a checkout that changes branches would print an error on every tool call in every session.

## How to reverse

Add a home entry pointing at the primary clone, or at a separate checkout of main kept only for home hooks.
