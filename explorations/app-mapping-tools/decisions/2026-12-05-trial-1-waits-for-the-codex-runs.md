---
type: Decision
title: "Trial 1 waits for its Codex runs"
date: 2026-12-05
state: superseded
chose: benjamin
asked: dialog
options:
  - "Wait for Dec 12"
  - "Decide on Claude Code now"
  - "Swap Codex for Grok CLI"
recommended: "Wait for Dec 12"
answer: "Wait for Dec 12"
decides: goals/app-mapping-tools#10
superseded_by:
  - "explorations/app-mapping-tools/decisions/2026-12-08-trial-1-drops-its-codex-runs"
---

# Trial 1 waits for its Codex runs

From Claude Code both drivers walked all ten states inside the guarded browser: the Playwright CLI in 8 tool calls
and 72 seconds, agent-browser in 13 and 54. Both Codex runs stopped at Codex's usage limit, which resets on
December 12, 2026. The brief's rule asks for both harnesses.

I chose; the agent recommended the same. The two Codex walks run after the reset and the rule decides then. Step 10
stays open until it does, and the steps that wait on it with it.
