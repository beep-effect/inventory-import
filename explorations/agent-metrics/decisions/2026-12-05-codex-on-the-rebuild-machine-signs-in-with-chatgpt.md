---
type: Decision
title: "Codex on the rebuild machine signs in with ChatGPT, never the API key"
date: 2026-12-05
state: superseded
chose: benjamin
asked: dialog
decides: goals/agent-loop#3
options:
  - "Sign in with ChatGPT"
  - "Use the existing API key"
recommended: "Sign in with ChatGPT"
answer: "Sign in with ChatGPT"
superseded_by:
  - "explorations/agent-metrics/decisions/2026-12-05-the-loop-runs-claude-opus"
---

I chose that the weekly loop's headless Codex session on the rebuild machine signs in with ChatGPT, on my existing
subscription. The agent recommended the same. The sign-in needs my device approval. No run of the loop uses the
OpenAI API key that machine held before, so no run is billed per use.

Rejected: the existing API key. It works with no sign-in, but every weekly run would be billed to the API account.
