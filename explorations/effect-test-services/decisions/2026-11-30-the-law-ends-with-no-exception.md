---
type: Decision
title: "The waits law ends with no exception: PrSession's wait is rewritten, and the waits it does not read stay, written down"
date: 2026-11-30
state: answered
reversal: "Give packages/tooling/tool/cli/test/PrSession.test.ts a named exception in the law and put its 50 ms sleep back; or widen the law to read a file watch with a timeout, a timer in a template string and vi's fake timers, and name an exception for each."
---

Question: with pull requests 2, 3 and 4 of `goals/test-services` built, one place is left that the waits law counts
and no row moves by the clock alone: `packages/tooling/tool/cli/test/PrSession.test.ts:78`, where `pastTheBudget`
sleeps 50 real milliseconds, moves the test clock past the lookup budget, and repeats until the fiber ends, so a
real child process has time to start. Does it get the law's first exception? And the live waits the law does not
read: do they stay?

Answer: no exception. `pastTheBudget` is rewritten: the stand-in process says it has started, as
`packages/tooling/tool/cli/test/Vitest.test.ts` does (it writes a file, and the test waits on that event), and the
clock moves once. No sleep and no loop; the law's list of exceptions stays empty and the ledger empties. "I chose;
the agent recommended the same."

The waits the law does not read stay as they are, written down here and in the plan. "I chose; the agent recommended
the same." They are:

- `packages/tooling/tool/cli/test/Vitest.test.ts`: a wait on a file event, with a live guard of 8 seconds, for a real
  child process to print before the clock moves; and, in the stand-in it generates, a 300 ms fallback for a
  `SIGTERM` the descendant missed.
- vi's fake timers, each with a comment naming the line it stands in for: the atom registry's idle sweep
  (`effect/reactivity/AtomRegistry.ts`), `Atom.swr`'s freshness and `Atom.debounce` (`effect/reactivity/Atom.ts`),
  through `libraryClockFaked` in `packages/client/test/TestWorld.fixture.ts` and in
  `packages/foundation/ui-system/ui/test/TableSearch.test.ts`; and the vendored table's one timer in
  `packages/foundation/ui-system/ui/test/TableAddress.test.ts`.

Rationale: a wait on a signal from a real process rests on that process, not on a guess at how long it takes, so it
does not flake under load as the 50 ms did; and an exception list that is empty needs no keeper. Rejected: the one
exception (the sleep in a loop stays, and it is polling); leaving the line on the ledger (the ledger never empties).
Rejected for the unread waits: widening the law to read them (each would then need a named exception, for waits that
are a library's or a real process's and cannot move).
