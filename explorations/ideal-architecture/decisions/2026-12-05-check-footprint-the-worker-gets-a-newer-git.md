---
type: Decision
title: "The worker machine's Git is upgraded to 2.54 or later"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Yes, upgrade it"
  - "Leave it"
recommended: "Yes, upgrade it"
answer: "Yes, upgrade it"
decides: goals/check-footprint#7
---

I chose that Git on the worker machine is upgraded to 2.54 or later, through its admin route, with my approval asked
when it prompts. The agent recommended the same.

The worker has Git 2.53.0. `git hook list`, which the documentation loop's publication and the conflicts driver's
page regeneration call, needs 2.54, so `DocLoopCommand.test.ts` fails there on every run (`unknown subcommand:
'list'`), while hosted CI, on 2.56.1, passes it. The worker runs this goal's host proofs.

Turned down: leaving 2.53, with that test and the publication broken on the worker only.
