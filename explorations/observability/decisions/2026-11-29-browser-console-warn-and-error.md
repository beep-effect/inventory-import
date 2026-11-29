---
type: Decision
title: "A deployed browser console shows the app's warnings and errors, never the failure object"
date: 2026-11-29
state: answered
reversal: "Keep the console logger in development only."
---

Question: whether a deployed stage's browser console shows anything from the app's runtime. Effect's console logger
is kept in development only today.

Answer: Warn and Error lines print in every stage, with the trace id and the error's tag, never the raw failure
object, which carries request URLs with import ids. "I chose; the agent recommended the same."

Rationale: a screenshot of a person's console then holds the reference. Rejected: nothing in deployed stages, and
the full development logger everywhere.
