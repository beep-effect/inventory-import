---
type: Decision
title: "The spec's line on sayError's \"once\" is reworded to where it is held now"
date: 2026-11-30
state: answered
reversal: "Restore the line's first words in goals/test-services/SPEC.md and add a test to packages/client/test/SayError.test.ts that a failure said three times is reported once through the reporting it is handed."
---

Question: `goals/test-services/SPEC.md` asked, as an acceptance line, that `SayError.test.ts` assert one
`console.log` call where it means "once". That cannot hold as written: since pull request 265 `sayError` writes no
line by itself, it hands the failure to the reporting the app installs, and `packages/client/test/Reference.test.ts`
holds that a failure said twice is handed over once. The stale assertion left `SayError.test.ts` in `8b4e6641`. The
goal's close-out (pull request 389) reworded the line to say that. Does the rewording stand, is a "once" test added
back to `SayError.test.ts`, or does the line stay unticked?

I chose the rewording; the agent recommended the same (dialog, 2026-11-30). The line now reads that
`SayError.test.ts` has no `console.error` spy and that its "once" is held in `Reference.test.ts` since pull request 265. `docs/standards/engineering.md` says the same (pull request 394).

It follows [sayError's spies fixed, and "once" asserted](2026-11-29-sayerror-spies-fixed-and-once-asserted.md),
which was written when `sayError` still logged.
