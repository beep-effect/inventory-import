---
type: Decision
title: "the kit moves to `packages/foundation/ui-system`"
date: 2026-11-29
state: answered
---

In beep-effect the generic components live under `packages/foundation/ui-system`. I asked for `packages/ui` to move
there unless the agent opposed; it did not, and named what the move must not change: a package's family is read from
its manifest (`beep.family`), not its folder, and every package may import the foundation family, while only a
context's web package and the app may import the ui-system family. Three questions. I chose; the agent recommended the
same each time.

- Which import rule does the moved kit get? Options: "Move the folder, keep the rule (Recommended)"; "Move and join the
  foundation family"; "Leave packages/ui where it is". Answer: the folder moves and the manifest keeps family
  `ui-system`, so a domain, a host, a driver and the kernel still cannot import a component. Its name stays
  `@inventory/ui`.
- Which packages go in the folder? Options: "ui and the new form package (Recommended)"; "ui, form and review"; "ui
  only". Answer: `packages/foundation/ui-system/ui`, and `packages/foundation/ui-system/form` when the form experiment
  graduates. `@inventory/review` stays at `packages/review`: it is the import's review region, with this product's
  outcomes and words.
- When? Options: "Its own pull request, after the experiment (Recommended)"; "Now, before the experiment"; "Together
  with the form package". Answer: one mechanical pull request from main (`git mv`, the path mentions, `bun run check`),
  the first step of `goals/forms`, so the form package is made in its final place.

Reverse: `git mv` back; no code names the folder but lint profiles, `@source` lines and documents.
