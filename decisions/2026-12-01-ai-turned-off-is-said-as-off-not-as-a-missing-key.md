---
type: Decision
title: "AI turned off is said as off, never as a missing key"
date: 2026-12-01
state: answered
---

**Decision:** With `AI_ENABLED=false` (a key set or not), what does the person read when a feature asks the model and
when the table assistant answers by its rules? Until now both said a key was missing, because every call made while AI
was off failed as "no key". Turning AI off already wins over a missing key
([decision](2026-12-01-when-ai-cannot-answer-the-person-is-told-at-once.md)); these are the words for it.

**Answer:** AI turned off gets its own trouble, `off`, beside `noKey`, and its own words. "No key" keeps its words.

- When a feature asks the model, before: "No AI key is set up, so the model was not asked. Everything else works
  without it." After: "AI is turned off, so the model was not asked. Everything else works without it."
- The table assistant, before: "No AI key is set, so the rules answered." After: "AI is turned off, so the rules
  answered."

Benjamin delegated the night's decisions to the orchestrator; the orchestrator chose these words, a variant of the
agent's proposal.

**Why:** The person who turned AI off, or who reads the screen after an admin did, is never told to set up a key that
would change nothing. The agent proposed "AI is turned off on this copy of the app, …"; the orchestrator dropped "on
this copy of the app", which an operations admin would not know the meaning of.

**Where:** `packages/catalog/contract/src/Answer/AiUnavailable.rejection.ts` (`modelSentences.off`),
`packages/catalog/domain/src/Assistant/Assistant.handler.ts` (`turnedOff`), the trouble in
`packages/drivers/openrouter/src/OpenRouter.schema.ts` (`ModelTrouble`) and
`packages/catalog/contract/src/Answer/values/AiTrouble.value.ts`.
