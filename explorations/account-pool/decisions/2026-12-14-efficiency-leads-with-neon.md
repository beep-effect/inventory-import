---
type: Decision
title: "Neon leads when efficiency is an objective"
date: 2026-12-14
state: answered
chose: benjamin
asked: dialog
options:
  - "When efficiency is an objective, including check selection and relevance, profiling, throughput, memory, bundle, query and cost optimization. Keep ordinary CI fixes on Astra"
  - "For all CI work plus any efficiency objective elsewhere. Include ordinary CI correctness fixes"
  - "Only for dedicated performance work. Keep check selection and relevance on Astra unless explicitly optimizing resources"
recommended: "When efficiency is an objective, including check selection and relevance, profiling, throughput, memory, bundle, query and cost optimization. Keep ordinary CI fixes on Astra"
answer: "When efficiency is an objective, including check selection and relevance, profiling, throughput, memory, bundle, query and cost optimization. Keep ordinary CI fixes on Astra"
decides: goals/agent-routing
---

# Neon leads when efficiency is an objective

## Question

When should Gemini Neon lead ahead of GPT 6.3 Astra medium?

## Answer

Swap the first two models when the requested outcome includes performance or efficiency. This includes CI performance, back-pressure, check selection and relevance, profiling, benchmarks, throughput, memory, bundle size, query optimization and cost. Fixing a broken assertion in CI starts on Astra.

## Rationale

Benjamin finds Neon stronger than Opus and Fable on efficiency work. Sending every CI failure there would include unrelated correctness work. Restricting it to dedicated performance projects would miss mixed tasks with an efficiency objective.

## How to reverse

Amend the objective test in a new decision and change the paired routing examples and tests.
