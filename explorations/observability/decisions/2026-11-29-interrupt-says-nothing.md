---
type: Decision
title: "An interrupt says nothing, ever"
date: 2026-11-29
state: answered
reversal: "Give sayCause words for an interrupt."
---

Question: what a person reads when their own action is interrupted (Cancel on an upload, leaving a page mid-request).
Today 20 call sites squash the cause and can show "Something went wrong".

Answer: nothing. An interrupt is not a failure: no words, no error log line, no error on the span. One `sayCause`
checks `Cause.hasInterruptsOnly` before anything else. "I chose; the agent recommended the same."

Rationale: the person caused it or left; a cancelled upload already shows its own state. Rejected: words when the
app itself cut the press off (each interrupting site would have to mark why), and a quiet note every time (a message
on every navigation away from a loading screen).
