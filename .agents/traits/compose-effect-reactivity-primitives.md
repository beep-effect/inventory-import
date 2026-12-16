---
name: compose-effect-reactivity-primitives
subject: "TypeScript that implements atom subscriptions, asynchronous waits, mutation lifetimes or optimistic updates."
requirement: "Use installed Effect primitives for each part whose required behavior they support. Keep custom coordination only for behavior those primitives cannot preserve, and show the difference in a focused test or a nearby explanation."
purpose: "Avoid duplicating cancellation, cleanup and concurrency logic while preserving application behavior."
---

A one-shot wait built with `Effect.callback`, a registry subscription and manual cleanup often duplicates
`AtomRegistry.getResult` or `AtomRegistry.toStream`. The stopping condition matters. `getResult` waits through
`Initial`. A stream filtered to the first non-waiting value can also finish on an idle `Initial`.

An effect atom can own a scope for as long as the registry holds it. A write that must survive its row leaving
can run in that scope. A component subscription and a registry can have different lifetimes.

With overlapping writes, compare `Atom.optimistic` and `Atom.optimisticFn` with what the screen must show
between answers. An ordered list of edits can remove one refused edit immediately while another stays visible.
That difference can justify the list even when Effect owns the waits and cleanup.
