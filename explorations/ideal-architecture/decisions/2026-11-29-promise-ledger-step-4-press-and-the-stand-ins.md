---
type: Decision
title: "promise-ledger step 4: the buttons keep today's follow-ups through press, and the platform stand-ins wait for step 8"
date: 2026-11-29
state: answered
---

Step 4 takes `packages/catalog/web` off the ledger. Seven of its buttons set a write with `useAtomSet(write, { mode:
"promiseExit" })` and wait on the Promise for their follow-up: a toast, opening the review, a filter. They are Match,
Review's column match, Suggest fixes, Reopen, Take back, and the table assistant's Ask. Ten test places stand in for
platform APIs that hand out Promises: TabRows' stand-in for `navigator.locks` (9) and UploadOwner's for `fetch` (1). The
agent mapped the 48 places and had three reviewers try to refute the design. It then asked me three questions. I
chose; the agent recommended the same each time.

- How should the buttons' follow-ups see their write's answer? Options: "Keep today's behaviour (Recommended)"; "Each
  press sees its own run". Answer: keep today's behaviour. A `press` helper (`packages/client`) sets the write
  synchronously, as atom-react does, then waits for the write's next answer (`AtomRegistry.getResult`, waiting
  suspended) on the page's runtime, and hands the exit to the follow-up. Nothing changes for the person: two quick
  presses of one write may both read the same run's answer, as they do today. Tying each press to its own run, which is
  the route step 3 took for "Add a person", can be a later change of its own.
- What happens to the ten stand-ins? Options: "Leave them for step 8 (Recommended)"; "List one test-support entry point
  now". Answer: they stay on the ledger at their counts. Step 8, the close, decides them with the ledger's end.
  UploadOwner's one may still go in step 4 if the test can mock `@inventory/client/Http` instead.
- May step 4 run a dev server on 5174 to see the buttons? Options: "Yes, 5174 for step 4 (Recommended)"; "Yes, for
  steps 4 to 8"; "No, say not seen". Answer: yes, for step 4 only. It runs once the buttons' commit is built, one session
  at a time, while the load is under 80.
