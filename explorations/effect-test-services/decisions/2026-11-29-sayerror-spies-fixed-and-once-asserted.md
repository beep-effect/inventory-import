---
type: Decision
title: "sayError keeps its fork; its test spies on console.log and asserts the failure is logged once"
date: 2026-11-29
state: answered
reversal: "Move the log into the caller's fiber as a logFailure effect, and read it through TestConsole."
---

Question: `sayError` logs with `Effect.runFork` on the default runtime (`packages/client/src/SayError.rules.ts`), so
`TestConsole` cannot see it. The nine `vi.spyOn(console, "error")` in `SayError.test.ts` silence nothing, since the
default logger writes every level through `console.log` (probed on effect 4.1.7), and "logged once" has no test.

Answer: the fork stays. The test spies on `console.log` and asserts one call where it means "once". It stays the
one console spy in the repository. "I chose; the agent recommended the same."

Rationale: one test file, none of the roughly 17 callers, and the claim gets a check. Rejected: logging in the
caller's fiber (every caller changes, the person sees no difference); leaving it.
