---
type: Decision
title: "When the client leaves, a read stops and a write finishes"
date: 2026-11-29
state: answered
reversal: "Run every handler to the end again."
---

Question: whether a client that leaves stops the work. A handler runs uninterruptibly today.

Answer: a search, a page read or a model answer is interrupted when the client goes: its resources are released and
its span ends as interrupted. Confirm, take-back and every other write run to the end and record their result. "I
chose; the agent recommended the same."

Rationale: a model call nobody waits for spends tokens, and stored data must never be left half-reported. Rejected:
everything finishes, and deferring it.

Not verified: what a Worker is told when a connection drops. The goal measures that before building on it.
