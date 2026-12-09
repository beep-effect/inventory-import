---
type: History
title: "The re-rating's brief, written before it runs"
description: "What each independent reviewer of step 15 receives, which commit it reads, what it may run, and how its scores are recorded. Written while main was held for repair, so the brief is fixed before any reviewer sees the evidence."
---

# The re-rating's brief, written before it runs

Step 15 runs last. It reads the commit `reference` names once every other acceptance line has its evidence. The
brief is written now, before that commit exists, so that no part of it is shaped by what the reviewers will find.

## When it runs

All of these hold, each confirmed on GitHub:

- Twenty consecutive main push CI runs passed, each from a queued merge. Bypass pushes before the drain's last mend
  ([#1368](https://github.com/beep-effect/inventory-import/pull/1368)) are recorded and not counted
  ([readback](2026-12-04-live-queue-merge-runs.md#december-5-admin-drain)).
- Seven consecutive scheduled runs of `proofs-nightly.yml` passed.
- The inside trials passed, the item-field trial included, with every refusal naming what to write.
- Each line of the [step 9 table](../PLAN.md#step-9-known-wrong-or-missing) is fixed and seen, accepted by
  Benjamin, or owned by a goal that is done.
- ~~The Alchemy domain uptake and repository acceptance goals are done, so nothing at the reference point is half
  moved.~~ Benjamin dropped this condition on December 9
  ([decision](../decisions/2026-12-09-the-re-rating-does-not-wait-for-staging-take-back.md)). Rows 6 and 17 of step
  9 are accepted as carried by alchemy-domain-uptake
  ([decision](../decisions/2026-12-09-rows-6-and-17-close-carried-by-alchemy-domain-uptake.md)). The brief below
  names both rows and the staging Take back as known and open, so each reviewer can deduct for them.

## Who rates

Three reviewers, each in a session of its own, none of which wrote or worked on this goal: the review panel of the
workstation's model policy, `gpt-6.2-astra` at xhigh effort through Codex, `claude-fable-5-1` at xhigh effort
through Claude Code, and `grok-4.7` at xhigh effort through the Grok CLI. Each gets the same brief and none sees
another's scores. A reviewer that cannot run is replaced only on a quota or availability failure, by the next route
of the same provider's chain, and the replacement is written down.

## The brief each reviewer receives

> You are rating one commit of a public repository as a reference: a repository whose structure, laws and
> standards agents from other projects read and copy. Clone `https://github.com/beep-effect/inventory-import` into
> a fresh directory and check out `<the reference commit, full SHA>`. Do not read `goals/reference-grade/` or
> `goals/repository-acceptance/` before you have written your scores: they hold the goal you are rating and its
> own claims.
>
> Rate each measure from 1 to 10 against what a 10 is, and give the evidence for each score as paths, lines,
> commands you ran and their output, or hosted run URLs. Say what you did not check.
>
> | Measure | What a 10 is |
> | --- | --- |
> | Domain modelling and import correctness | One system of record for the review's acts, with no bridge between two. Every line of "Known wrong or missing" fixed, or accepted in a recorded decision. |
> | Type and schema discipline | A value typed as a schema's class is valid wherever it is held. A failure made a defect is one a rule names. No check is turned off in the repository's own code. |
> | Test depth | No test fails on an unchanged tree. Mutants are sampled in every package that holds rules. The nightly proofs pass a week running. |
> | Automated enforcement | What the checks refuse cannot reach `main`: no merge lands on a red or unfinished run. |
> | Trunk health | Twenty push runs of `main` in a row pass, and a reference point moves only on a run that passed. |
> | Documentation and decision records | An agent from another project is told where to start, what to copy and what is archive, by a page a command writes from the structure. Every rule of a standard names its check, or says a person judges it. |
> | Fit to purpose as a reference | Nothing at the reference point is half moved. What another project can take with the kit is written down, law by law. |
> | Approachability for an agent | Measured, not read: fresh agents make a named change and pass the laws, and every refusal they met said what to write. |
> | Dependency and platform risk | Rate it, and separately say whether it is at the ceiling the repository can reach while its vendored dependency has no published release: a command says when a release can replace the pin, and the way out is written down. |
>
> Three things are known to be open at this commit, each owned elsewhere: a take-back restores at most ten replaces
> of one item, with no test of two rows replacing one SKU, and a hand-built tagged union remains for an old held-row
> form (both left for the `alchemy-domain-uptake` goal's later moves); and the staging deployment's Take back is
> still disabled (left for the `repository-acceptance` goal). Count them as you judge fit.
>
> Use hosted CI for anything that runs the repository's checks or tests: read the runs GitHub already has for the
> commit, and run nothing heavier than `bun install` and the repository's read-only commands on this machine. Do
> not push, open a pull request, deploy or change any setting. Write your scores and evidence to `<receipt path>`
> and end with that path.

## How the scores are recorded

Each reviewer's receipt is kept beside the trials' receipts with its SHA-256. The plan's table gains a column per
reviewer. The goal closes when each measure is a 10 from every reviewer and dependency risk is at its ceiling; the
closing note names any measure below 10 and why, as the [SPEC](../SPEC.md#acceptance) asks. A score below 10 is not
argued with: its evidence becomes a step of this plan, and the rating runs again at the next reference commit.
