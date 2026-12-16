---
type: History
title: "orchestrate, step 1: the record"
description: GitHub keeps a ref outside refs/heads and refuses a push to it that is not a fast-forward, so the role record lives on refs/beep/orchestrator; what step 1 built and what it left for later steps.
---

# Step 1: the record

## The ref, proved on GitHub

On 2026-12-10 at about 05:50Z, from a scratch repository with `origin` set to this repository:

- `git push origin <commit>:refs/beep/orchestrator-probe` created the ref (`* [new reference]`), and
  `git ls-remote` listed it at that commit (`81a3232`).
- A push of a second commit with no common parent to the same ref, without force, was refused
  (`! [rejected] ... (fetch first)`), and `git ls-remote` still listed `81a3232`.
- The probe ref was deleted afterwards (`git push origin :refs/beep/orchestrator-probe`); `refs/beep/*` on `origin`
  is empty again.

So the record lives on `refs/beep/orchestrator`, as the plan said, and the fallback branch `orchestrator/record` is not
needed. A ref outside `refs/heads` has no ruleset: a force push would still move it. The store never forces, and the
Bash hook refuses a force push from a Claude Code session.

## What was built

- `commands/Orchestrator/Role.schema.ts`: `MachineName`, `Generation`, `Taken`, `Holder` (the footer's `SessionFacts`
  and the machine), `RoleRecord` with its JSON codec, `RoleTip`, and `RoleFinding`.
- `Role.rules.ts`: `lapsesAt`, `isLapsed`, `whoHolds`, `claim`, `renew` and `release`, pure, and the sentence of each
  finding. These already include step 2's fence: a holder that another session replaced is refused.
- `Role.errors.ts` and `RoleStore.service.ts`: the store's contract (`read`, `write`) and the implementation through
  `Repo`: `ls-remote`, then `fetch` into `refs/beep/remote/orchestrator`, then `show`; a write is `hash-object`,
  `mktree`, an unsigned `commit-tree` on the tip it read, and a push without force, where a refused push is `StaleTip`.
- `bun run beep orchestrator who|claim|renew|release`, registered in `Group.schema.ts`, `Groups.command.ts` and
  `Root.command.ts`; `docs/commands.md` written by `docs commands --write`.
- `test/Orchestrator.test.ts`: the rules, and the store against a real bare repository. Of two claims written on the
  same tip, one lands and the other is `StaleTip`; a renewal then moves the record.

## Checked, and not

- `bun run beep orchestrator who` run here printed "the record is empty". Nobody has claimed yet: this session does not
  hold the role, so it did not claim on `origin`.
- The tests and the laws were not run locally (no local checks on any machine); hosted CI runs them.
- Left for step 10: `who` on the four machines, and a live claim race between two sessions.
