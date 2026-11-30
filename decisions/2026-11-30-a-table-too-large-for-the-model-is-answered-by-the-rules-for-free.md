---
type: Decision
title: "A table-assistant request too long for the model is refused up front, and costs nothing"
date: 2026-11-30
state: answered
---

**Decision:** A table's columns and their values travel to the model in the assistant's prompt, and the model service
takes at most 100,000 characters. A catalog at its own limits (40 columns, 100 values of 80 characters each) can pass
that. What the assistant does with such a request, and whether it costs one of the day's model calls.

**Answer:** Refuse it up front, free: no model is asked, the rules answer, and the answer says the table's columns and
their values are too long to send to the model. Nothing is taken from the day's allowance. I chose; the agent
recommended the same.

**Why:** the person gets an answer in words, as when no key is set or the day's calls are used, and loses no call to a
request the model service would refuse. Rejected: taking the call and failing it, which spends the allowance on
nothing, and letting the request fail as a server error, which tells the person nothing.

**Where:** `answerView` in `packages/catalog/domain/src/Assistant/Assistant.handler.ts` checks the prompt against
`maxModelPrompt` (`ModelQuestion.value.ts`) before `allowance.take`. Raised by the package quality loop's review of
`packages/catalog/host/src/Answerer.adapter.ts`.
