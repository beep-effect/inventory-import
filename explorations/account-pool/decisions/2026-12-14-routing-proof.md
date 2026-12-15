---
type: Decision
title: "Prove selection and isolation with synthetic runs"
date: 2026-12-14
state: answered
chose: benjamin
asked: dialog
options:
  - "Require deterministic route and isolation tests plus local synthetic smoke runs for Astra and Neon and each changed runner. Skip unsafe adapters and fail closed when none qualify"
  - "Require deterministic tests and capability inspection only. Avoid live model calls even on synthetic input"
  - "Require live synthetic proof of all four models on every runner. Hold completion until all support equivalent safeguards"
recommended: "Require deterministic route and isolation tests plus local synthetic smoke runs for Astra and Neon and each changed runner. Skip unsafe adapters and fail closed when none qualify"
answer: "Require deterministic route and isolation tests plus local synthetic smoke runs for Astra and Neon and each changed runner. Skip unsafe adapters and fail closed when none qualify"
decides: goals/agent-routing
---

# Prove selection and isolation with synthetic runs

## Question

What proof should close the local migration?

## Answer

Require deterministic routing and isolation tests plus local synthetic smoke runs for Astra, Neon and each changed runner. Skip any adapter that cannot enforce the job’s safeguards. Refuse the job if none qualify.

## Rationale

Catalogs and fixtures cannot establish that a runner passes the selected effort or limits its tools. Requiring every provider on every job would force incompatible adapters into private work. Synthetic inputs exercise actual launches without exposing replay material.

## How to reverse

A new decision can change the live proof matrix while preserving the privacy constraints.
