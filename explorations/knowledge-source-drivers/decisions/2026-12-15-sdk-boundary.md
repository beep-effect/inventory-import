---
type: Decision
title: Wrap compatible Distilled SDKs
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - Wrap compatible SDKs
  - Own the implementation
  - Use Distilled directly
recommended: Wrap compatible SDKs
answer: Wrap compatible SDKs
---

# Wrap compatible Distilled SDKs

## Question

How should drivers consume Distilled operations?

## Answer

Benjamin chose a stable @beep driver API. Test the resolved SDK first and implement missing or incompatible reads locally.

## Rationale

I recommended wrappers to contain the vendored core constraint and provider churn. Rewriting everything
duplicates codecs. Direct consumption would spread transport and version changes across callers.

## How to reverse

Reconsider with a failing compatibility fixture and a measured maintenance cost. A new global override needs separate review.
