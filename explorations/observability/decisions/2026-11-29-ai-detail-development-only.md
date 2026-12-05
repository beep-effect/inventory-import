---
type: Decision
title: "The provider's text is logged in development only"
date: 2026-11-29
state: answered
governs:
  - apps/inventory/src/server/Model.layer.ts#modelLayer
reversal: "Log ai.detail in every stage again."
---

Question: whether `ai.detail`, provider text that can echo row content from the person's file, stays in production
logs.

Answer: no. In a deployed stage the line keeps the model, the outcome, the token counts and an error tag; the
provider's text is dropped. Locally it stays. "I chose; the agent recommended the same."

Rationale: `config-and-logs.md` says row content is never logged. Rejected: keeping it truncated (a cell can still
be in those characters), and keeping it whole.
