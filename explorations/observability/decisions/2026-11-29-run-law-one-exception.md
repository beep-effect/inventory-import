---
type: Decision
title: "The law against a global Effect.run* in browser code names one exception, the reader worker's entry"
date: 2026-11-29
state: answered
reversal: "Give the worker a runtime of its own and drop the exception."
---

Question: how the law treats the file reader's Web Worker entry (`reader.worker.ts`), which has no app runtime to
run on.

Answer: it is the law's one named exception, with its reason in the law's source. Every other place moves to the
app's runtime or loses the call, so the law has no ledger. "I chose; the agent recommended the same."

Rationale: a worker's entry is where its one Effect starts, as a `main` is. Rejected: a ledger that only shrinks
(old shapes stay), and a `ManagedRuntime` built in the worker (more code loaded on every file read).
