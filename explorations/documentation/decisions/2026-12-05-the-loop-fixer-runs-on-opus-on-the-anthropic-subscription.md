---
type: Decision
title: "The loop's fixer runs on Claude Opus 5.5 on the Anthropic subscription"
date: 2026-12-05
state: superseded
decides: goals/doc-loop
governs:
  - packages/tooling/tool/cli/src/commands/Docs/DocLoopFix.task.ts
chose: benjamin
asked: dialog
options:
  - "Fall back to Cursor Opus"
  - "Wait for Codex on Dec 12"
  - "Fixer on Claude Opus child"
recommended: "Fall back to Cursor Opus"
answer: "use opus-5.5 with my anthropic sub."
superseded_by:
  - "explorations/account-pool/decisions/2026-12-14-route-automation"
---

I chose against the recommendation.

- Question: the documentation loop writes the replacements its verifier confirmed with Codex `gpt-6.2-sol`, and
  Codex is out of quota until 2026-12-12. Ten packages still wait for the loop's pass, and the loop's acceptance
  needs one run that opens its own pull request. How does the fixer run until then?
- Answer: "use opus-5.5 with my anthropic sub." The fixer runs `claude-opus-5-5` through the `claude` command on
  the Anthropic subscription, the same route the verifier already takes. The lens and the verifier are unchanged.
- Rationale: rejected "Fall back to Cursor Opus" (the doctrine's Codex fallback through `cursor-agent`, spending
  the Cursor seat) and "Wait for Codex on Dec 12" (both goals held for a week).
- Reverse: point the fixer back at Codex `gpt-6.2-sol` in a new decision.
