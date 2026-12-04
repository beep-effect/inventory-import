---
type: Decision
title: Capture T3 Code before Codex and Grok
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - T3 Code first
  - Codex first
  - Defer adapters
recommended: T3 Code first
answer: T3 Code first
decides: goals/agent-record#9
---

I chose to add T3 Code first, then Codex, then Grok, with one pull request per harness. The agent
recommended the same. T3 Code holds the crosswalk between its threads and the underlying harness sessions.
