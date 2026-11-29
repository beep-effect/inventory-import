---
type: Decision
title: "the Promise ledger: one Web Locks edge, a checker-backed typed half, and a goal to empty it"
date: 2026-11-29
state: answered
---

I spotted Promise code in `packages/client/src/Tab.atoms.ts` (lines 49 to 81: a `.then`, three `Effect.runPromise`)
and asked why it got past the checks. The agent traced three reasons. `ledgers/promises.json` has listed the file at
4 places since the ban landed (2026-11-23, `ddb054d3`), so five later edits passed while its count held; the ledger
excuses 212 places in 53 files and no goal works it down. `typescript/no-floating-promises` does not read an arrow's
expression body, so `(): void => void p.then(…)` passes the typed half (measured: the same `void p` as a statement is
found). And `requestAvailable` in `Storage.browser.ts` returns a Promise it never names, which neither half refuses
(the law's header says so). Holding a Web Lock for the page's life needs one Promise handed to the browser: the lock
is released when the granted callback's Promise settles. Four questions. I chose; the agent recommended the same each
time.

- How much does this pull request fix? Options: "Locks edge + goal (Recommended)"; "Whole ledger, one PR"; "Tab.atoms.ts
  only". Answer: one Effect-native Web Locks module; `Tab.atoms.ts` and the lock calls of `Draft.atoms.ts` rewritten
  on it and lowered in the ledger; `requestAvailable` removed; the law's holes closed. And `goals/promise-ledger`
  empties and deletes the rest of the ledger in later pull requests, as shape-rules and idiom-rules did theirs.
- May a new `packages/client/src/Locks.browser.ts` join `promiseEntryPoints`, exposing a scoped Effect? Options: "Yes,
  a named entry (Recommended)"; "No, keep it ledgered". Answer: yes. It is the one file that hands Web Locks its
  Promise, a rejection is a typed `LockRefused` rather than a defect, and the lock is held as long as the Effect's
  scope is open.
- Until the ledger is empty, what holds an edited ledgered file? Options: "Count only, goal empties it
  (Recommended)"; "Touch it, clear it". Answer: today's ratchet (a count only falls); the goal ends the excuse by
  deleting the ledger, and a small fix to one of the 53 files stays cheap meanwhile.
- How is "a function of ours that returns a Promise without naming it" closed? Options: "Checker-backed law
  (Recommended)"; "Name rule for void only"; "Leave it documented". Answer: `promises:check` gains a typed pass on the
  TypeScript checker the repository already installs, over each project, refusing an expression whose type is a
  Promise or a thenable outside the entry points, an arrow's `void` body included.

Reverse: take `Locks.browser.ts` off `promiseEntryPoints` and list its uses in the ledger; drop the checker pass from
`Promises.check.ts` and restore the header's sentence on what stays open.
