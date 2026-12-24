---
type: History
title: "What the step 15 reviewers get, as of December 24"
description: "The ten measures with their evidence and commands, the runs so far, the reviewer brief, and a marked slot for each input that does not exist yet."
---

# What the step 15 reviewers get, as of December 24

This page collects the [step 15 review inputs](../PLAN.md#step-15-review-inputs). The review has not started and
nothing here is a score. Two conditions are still open: seven scheduled nights in a row, and the Alchemy
reconciliation. A line that starts with **SLOT** marks an input that does not exist yet and says what fills it.

GitHub was read on 2026-12-24 at about 18:05 UTC, when `main` was `a198c6e6be` and `reference` was `d28500d187`.
Files were read at `c6fc4996bb`. Read all of it again at the pinned commit.

## Slots to fill before the review starts

| Slot | What fills it |
| --- | --- |
| **SLOT 1.** Seven scheduled nights in a row | Six more passes after December 24. The earliest seventh is the night of December 30. |
| **SLOT 2.** The Alchemy reconciliation | [alchemy-domain-uptake](../../alchemy-domain-uptake/PLAN.md) complete, then [step 9](../PLAN.md#step-9-known-wrong-or-missing) rows 6–11 and 13 read against its evidence. Its moves 3–6 and 8–10 say `doing`. |
| **SLOT 3.** The pinned commit | The full SHA of `reference`, its passing push run and the Reference point run that moved it |
| **SLOT 4.** The twenty pushes at that commit | The [table below](#main-pushes-and-merge-checks), read again so that it ends at the pinned commit |
| **SLOT 5.** Changed inputs since the trials and the walk | `git diff --stat f462562d19..<pinned>` for the trials (`ea273f8cbe` for the field repeat) and `git diff --stat 9b1febab28..<pinned>` for the walk, with a list of the changes that touch what each one exercised |
| **SLOT 6.** The walk at the pinned commit | The messy sample through take-back and a second import, at 1440 and 375 px |
| **SLOT 7.** The Alchemy release check | The output of `bun run beep vendor alchemy ceiling` at the pinned commit |
| **SLOT 8.** Reviewers and their results | Each reviewer's session, confirmation that they did not write this goal, scores and disagreements |
| **SLOT 9.** The closing note | The commit, the results, the exceptions and the checks left unverified |

## The ten measures

The baseline is one agent's reading at `29c0ac0c`. The [SPEC](../SPEC.md#objective) holds the full wording of each 10.

| # | Measure | Baseline | Evidence | Command |
| --- | --- | ---: | --- | --- |
| 1 | Domain modelling and import correctness | 9 | [Step 9 table](../PLAN.md#step-9-known-wrong-or-missing), [two reviewers](2026-12-20-step-9-two-reviewers.md), [restore depth](2026-12-20-step-9-restore-depth.md), [waiting row](2026-12-15-waiting-row.md), SLOT 2 | `bun run beep goals done alchemy-domain-uptake` |
| 2 | Type and schema discipline | 8 | [Unchecked values](2026-12-15-unchecked.md), [defects census](../defects-census.md), [schema rules](../../../docs/standards/schema-first.md) | `bun run beep laws unchecked`, `bun run beep laws or-die`, `bun run beep laws assertions` |
| 3 | Test depth | 9 | [Mutants at step 8](2026-12-03-step-8-done.md), [the nights](#nightly-proofs), [current counts](#rules-and-mutants), SLOT 1 | `bun run beep check proofs` |
| 4 | Automated enforcement | 9 | [The refused pair](2026-12-03-queue-fixture-pair.md), [queue runs](2026-12-04-live-queue-merge-runs.md), [bypass exception](2026-12-22-queue-exception.md) | The rule-suite command [below](#main-pushes-and-merge-checks) |
| 5 | Trunk health | 4 | [Earlier twenty pushes](2026-12-15-acceptance.md), [latest pushes](#main-pushes-and-merge-checks), [forward-only reference](2026-12-15-forward-only.md), SLOTS 3 and 4 | The push command [below](#main-pushes-and-merge-checks) |
| 6 | Documentation and decision records | 8 | [The map](../../../docs/map.md), [how it was built](2026-12-03-step-10-map.md), [the reference point](../../../docs/reference.md) | `bun run beep docs map`, `bun run beep docs check` |
| 7 | Fit to purpose as a reference | 7 | [Reach at step 11](2026-12-03-step-11-reach.md), [kit reuse](#kit-reuse), SLOT 2 | `bun run beep docs map` |
| 8 | Approachability for an agent | 8 | [The trials](#fresh-agent-trials), SLOT 5 | The source commits and hosted runs named there |
| 9 | Dependency and platform risk | 6 | [Release check on December 3](2026-12-03-step-12-alchemy-ceiling.md), [the way out](../../../vendor/alchemy/README.md#the-way-out), SLOT 7 | `bun run beep vendor alchemy ceiling` |
| 10 | The person's experience | not rated | [December 15 walk](2026-12-15-walk-9b1febab28.md), SLOT 6 | `bun run beep app journey take-back --origin <origin>` |

The commands in this table were not run for this page, because checks run in CI at present.

## Main pushes and merge checks

```bash
gh run list --branch main --workflow ci.yml --event push --limit 100
gh api "repos/beep-effect/inventory-import/rulesets/rule-suites?ref=refs/heads/main&time_period=week&per_page=100"
```

Use `ci.yml`. The SPEC's `--workflow CI` now matches two workflows and `gh` refuses it.

The latest 51 push runs passed in a row, from [50967974880](https://github.com/beep-effect/inventory-import/actions/runs/50967974880) (`786af52d83`, December 22, 03:59 UTC).
Each has a rule suite with the result `pass` and a passing merge-queue run on the same SHA. The latest twenty:

| Push run | Commit | Pull request | Merge-queue run |
| --- | --- | --- | --- |
| [51637785101](https://github.com/beep-effect/inventory-import/actions/runs/51637785101) | [`a198c6e6be`](https://github.com/beep-effect/inventory-import/commit/a198c6e6be) | [#2353](https://github.com/beep-effect/inventory-import/pull/2353) | [51635106831](https://github.com/beep-effect/inventory-import/actions/runs/51635106831) |
| [51637163017](https://github.com/beep-effect/inventory-import/actions/runs/51637163017) | [`d28500d187`](https://github.com/beep-effect/inventory-import/commit/d28500d187) | [#2352](https://github.com/beep-effect/inventory-import/pull/2352) | [51634515940](https://github.com/beep-effect/inventory-import/actions/runs/51634515940) |
| [51632010053](https://github.com/beep-effect/inventory-import/actions/runs/51632010053) | [`060cccbe03`](https://github.com/beep-effect/inventory-import/commit/060cccbe03) | [#2351](https://github.com/beep-effect/inventory-import/pull/2351) | [51630617480](https://github.com/beep-effect/inventory-import/actions/runs/51630617480) |
| [51625548748](https://github.com/beep-effect/inventory-import/actions/runs/51625548748) | [`c6fc4996bb`](https://github.com/beep-effect/inventory-import/commit/c6fc4996bb) | [#2349](https://github.com/beep-effect/inventory-import/pull/2349) | [51623636849](https://github.com/beep-effect/inventory-import/actions/runs/51623636849) |
| [51624058729](https://github.com/beep-effect/inventory-import/actions/runs/51624058729) | [`bc66be3388`](https://github.com/beep-effect/inventory-import/commit/bc66be3388) | [#2348](https://github.com/beep-effect/inventory-import/pull/2348) | [51622180845](https://github.com/beep-effect/inventory-import/actions/runs/51622180845) |
| [51606107783](https://github.com/beep-effect/inventory-import/actions/runs/51606107783) | [`643fe156f7`](https://github.com/beep-effect/inventory-import/commit/643fe156f7) | [#2347](https://github.com/beep-effect/inventory-import/pull/2347) | [51604250638](https://github.com/beep-effect/inventory-import/actions/runs/51604250638) |
| [51602431529](https://github.com/beep-effect/inventory-import/actions/runs/51602431529) | [`df6b825f6a`](https://github.com/beep-effect/inventory-import/commit/df6b825f6a) | [#2345](https://github.com/beep-effect/inventory-import/pull/2345) | [51599984682](https://github.com/beep-effect/inventory-import/actions/runs/51599984682) |
| [51602301121](https://github.com/beep-effect/inventory-import/actions/runs/51602301121) | [`fea47c0d82`](https://github.com/beep-effect/inventory-import/commit/fea47c0d82) | [#2342](https://github.com/beep-effect/inventory-import/pull/2342) | [51598928416](https://github.com/beep-effect/inventory-import/actions/runs/51598928416) |
| [51599980863](https://github.com/beep-effect/inventory-import/actions/runs/51599980863) | [`dce5830094`](https://github.com/beep-effect/inventory-import/commit/dce5830094) | [#2343](https://github.com/beep-effect/inventory-import/pull/2343) | [51598312197](https://github.com/beep-effect/inventory-import/actions/runs/51598312197) |
| [51596265579](https://github.com/beep-effect/inventory-import/actions/runs/51596265579) | [`70e3177210`](https://github.com/beep-effect/inventory-import/commit/70e3177210) | [#2341](https://github.com/beep-effect/inventory-import/pull/2341) | [51594191774](https://github.com/beep-effect/inventory-import/actions/runs/51594191774) |
| [51596216235](https://github.com/beep-effect/inventory-import/actions/runs/51596216235) | [`19f21822ff`](https://github.com/beep-effect/inventory-import/commit/19f21822ff) | [#2344](https://github.com/beep-effect/inventory-import/pull/2344) | [51594027484](https://github.com/beep-effect/inventory-import/actions/runs/51594027484) |
| [51582478864](https://github.com/beep-effect/inventory-import/actions/runs/51582478864) | [`46c3c19d80`](https://github.com/beep-effect/inventory-import/commit/46c3c19d80) | [#2340](https://github.com/beep-effect/inventory-import/pull/2340) | [51580244609](https://github.com/beep-effect/inventory-import/actions/runs/51580244609) |
| [51578726861](https://github.com/beep-effect/inventory-import/actions/runs/51578726861) | [`4c89643f2d`](https://github.com/beep-effect/inventory-import/commit/4c89643f2d) | [#2338](https://github.com/beep-effect/inventory-import/pull/2338) | [51576356036](https://github.com/beep-effect/inventory-import/actions/runs/51576356036) |
| [51571521912](https://github.com/beep-effect/inventory-import/actions/runs/51571521912) | [`10630686b6`](https://github.com/beep-effect/inventory-import/commit/10630686b6) | [#2336](https://github.com/beep-effect/inventory-import/pull/2336) | [51569451372](https://github.com/beep-effect/inventory-import/actions/runs/51569451372) |
| [51567420431](https://github.com/beep-effect/inventory-import/actions/runs/51567420431) | [`515f7d0c7e`](https://github.com/beep-effect/inventory-import/commit/515f7d0c7e) | [#2334](https://github.com/beep-effect/inventory-import/pull/2334) | [51564633123](https://github.com/beep-effect/inventory-import/actions/runs/51564633123) |
| [51565810934](https://github.com/beep-effect/inventory-import/actions/runs/51565810934) | [`2145851cb3`](https://github.com/beep-effect/inventory-import/commit/2145851cb3) | [#2335](https://github.com/beep-effect/inventory-import/pull/2335) | [51562943867](https://github.com/beep-effect/inventory-import/actions/runs/51562943867) |
| [51564152027](https://github.com/beep-effect/inventory-import/actions/runs/51564152027) | [`576eba3e31`](https://github.com/beep-effect/inventory-import/commit/576eba3e31) | [#2329](https://github.com/beep-effect/inventory-import/pull/2329) | [51560087958](https://github.com/beep-effect/inventory-import/actions/runs/51560087958) |
| [51563000547](https://github.com/beep-effect/inventory-import/actions/runs/51563000547) | [`117bc910bc`](https://github.com/beep-effect/inventory-import/commit/117bc910bc) | [#2333](https://github.com/beep-effect/inventory-import/pull/2333) | [51558177679](https://github.com/beep-effect/inventory-import/actions/runs/51558177679) |
| [51558098966](https://github.com/beep-effect/inventory-import/actions/runs/51558098966) | [`f1db8fb1ce`](https://github.com/beep-effect/inventory-import/commit/f1db8fb1ce) | [#2328](https://github.com/beep-effect/inventory-import/pull/2328) | [51555142562](https://github.com/beep-effect/inventory-import/actions/runs/51555142562) |
| [51556284744](https://github.com/beep-effect/inventory-import/actions/runs/51556284744) | [`9cea071a28`](https://github.com/beep-effect/inventory-import/commit/9cea071a28) | [#2330](https://github.com/beep-effect/inventory-import/pull/2330) | [51553190343](https://github.com/beep-effect/inventory-import/actions/runs/51553190343) |

Reviewers should also know:

- The push before those 51, [50960767085](https://github.com/beep-effect/inventory-import/actions/runs/50960767085), passed but was the last of 22 merges made by
  [admin bypass](2026-12-22-queue-exception.md) on December 22. That page has the counts of cancelled runs.
- From December 17, 18:35 UTC, to December 24, 17:31 UTC, the rule suites were 156 `pass`, 22 `bypass` and
  1 `fail`. The failed suite was not examined.
- The last failed push run in the 100 read was [50779805075](https://github.com/beep-effect/inventory-import/actions/runs/50779805075) (`d6d5de5ef0`, December 21).
- The queue can land several pull requests in one push. Whether each merged commit in this stretch had its own push
  run was not verified.

## Nightly proofs

```bash
gh run list --workflow proofs-nightly.yml --event schedule --limit 20
```

Scheduled runs only, each on its first attempt. Manual runs do not count.

| Night | Run | Result | In a row |
| --- | --- | --- | --- |
| 2026-12-16 | [49879050390](https://github.com/beep-effect/inventory-import/actions/runs/49879050390) | Passed | 1 of 7 |
| 2026-12-17 | [50085746296](https://github.com/beep-effect/inventory-import/actions/runs/50085746296) | Failed | 0 of 7 |
| 2026-12-18 | [50323203901](https://github.com/beep-effect/inventory-import/actions/runs/50323203901) | Passed | 1 of 7 |
| 2026-12-19 | [50498608117](https://github.com/beep-effect/inventory-import/actions/runs/50498608117) | Passed | 2 of 7 |
| 2026-12-20 | [50638865495](https://github.com/beep-effect/inventory-import/actions/runs/50638865495) | Passed | 3 of 7 |
| 2026-12-21 | [50864085697](https://github.com/beep-effect/inventory-import/actions/runs/50864085697) | Passed | 4 of 7 |
| 2026-12-22 | [51102980654](https://github.com/beep-effect/inventory-import/actions/runs/51102980654) | Failed | 0 of 7 |
| 2026-12-23 | [51374432952](https://github.com/beep-effect/inventory-import/actions/runs/51374432952) | Failed | 0 of 7 |
| 2026-12-24 | [51618101973](https://github.com/beep-effect/inventory-import/actions/runs/51618101973) | Passed | 1 of 7 |

On December 22 and 23 the same two jobs failed on the same commit, `47f4cf7e40`: Catalog mutant shards 3 and 4 of 4.
Before the December 24 pass, [#2311](https://github.com/beep-effect/inventory-import/pull/2311) added proofs
for stale edits and retries using records the production codecs can read (`910900a112`).
[#2312](https://github.com/beep-effect/inventory-import/pull/2312) reported those proofs separately so a
failure could no longer hide the full Item report (`26dd2653ca`). It also made the prover and test runner
use the same copy of each mutant package (`9a617ff8d4`). This review did not examine the two nights’ logs,
so it cannot isolate which change fixed each failure.

The [December 16](2026-12-16-nightly-proofs.md) and
[December 19](2026-12-19-nightly-proofs.md) pages explain the earlier failures and passes.

## Rules and mutants

The [map](../../../docs/map.md) lists 110 laws and 41 standards. Ten standards have numbered rules, 99 in all:
72 name a command and 27 name a judge. The other 31 say "none numbered yet".

Entries in each `mutants/mutants.json`:

| Package | At step 8 | Now |
| --- | ---: | ---: |
| `packages/catalog/domain` | 272 | 345 |
| `packages/access/domain` | 45 | 108 |
| `packages/usage/domain` | 39 | 41 |
| `packages/review` | 40 | 40 |
| `packages/catalog/contract` | 40 | 39 |
| `packages/access/contract` | 25 | 26 |
| `packages/usage/contract` | 11 | 11 |
| `packages/knowledge/domain` | none | 4 |
| `packages/knowledge/contract` | none | 3 |
| `packages/foundation/modeling/workflow` | none | 1 |

That is 618 in ten packages. Four dependency patches hold 50 more. Count one with
`jq length packages/catalog/domain/mutants/mutants.json`. An entry is a planted change, and the count alone does not
show that a test caught it. The nightly jobs show that.

Verify's Catalog search leaves out four policies: `SuggestOnAsk`, `SuggestionDeadline`, `WriteOnConfirm` and
`TellTheChannel` ([why](2026-12-19-nightly-proofs.md#where-exploration-stopped)).

## Kit reuse

| Reach | Laws on December 3 | Laws now | Standards on December 3 | Standards now |
| --- | ---: | ---: | ---: | ---: |
| `kit` | 1 | 1 | 20 | 21 |
| `offered to the kit` | 8 | 8 | 0 | 0 |
| `offered to beep-effect` | 51 | 72 | 13 | 17 |
| `own` | 17 | 29 | 3 | 3 |

`kit` means `create-beep-app` carries it. "Offered" means it fits elsewhere, not that anyone has taken it. The step 11
page compared the `kit` standards with the template at `cdb5d30`. That comparison was not repeated. The outside trial
below is the one recorded build in an app made by the kit. The items prepared for beep-effect are in
[this list](../../package-quality-loop/beep-effect.md).

## Fresh-agent trials

| Trial | Source commit | Hosted run | Recorded result |
| --- | --- | --- | --- |
| A context in a generated app | `315b4fee` | [49573736983](https://github.com/beep-effect/inventory-import/actions/runs/49573736983) | 249 fast tests, 296 in the full check |
| Warehouse context | `897d46f7` | [49603560557](https://github.com/beep-effect/inventory-import/actions/runs/49603560557) | 701 tasks passed on the fifth run |
| Shelf code, first agent | `b6a9371d` | [49613406769](https://github.com/beep-effect/inventory-import/actions/runs/49613406769) | 673 tasks passed, with a weakened proof count |
| Shelf code, independent repeat | `45520acc` | [49677658395](https://github.com/beep-effect/inventory-import/actions/runs/49677658395) | 750 tasks passed, with no browser walk and the Verify lock not regenerated |
| Unit proposal | `40fbe1ee` | [49591439745](https://github.com/beep-effect/inventory-import/actions/runs/49591439745) | 673 tasks passed |

One further attempt was excluded. The [outside](2026-12-15-fresh-trials.md) and [inside](2026-12-15-inside-trials.md)
pages give each refusal, the help given and the reason for the exclusion, and link the transcripts. The
[assignments](2026-12-15-trial-assignments.txt) and [prompts](2026-12-15-trial-prompts.txt) are the exact text sent.

## Exceptions carried by other goals

- [ci-speed](../../ci-speed/PLAN.md#closing-note) closed with an exception: three November 29 pushes failed the full
  check. Its median longest job was 380 seconds against a target of 420.
- [ci-cache](../../ci-cache/PLAN.md#closing-note) closed with two unverified criteria: the cross-team request and the
  replay after a local check.
- [person-session](../../person-session/PLAN.md#1-the-session) has no record of a session with an operations person.

## Brief for each reviewer

Send this text with the pinned commit filled in. Send the same text to every reviewer.

> Rate this repository at `<SLOT 3: full SHA>` on ten measures. You qualify only if you wrote no part of
> `goals/reference-grade`. Work in your own session and do not read another reviewer's result first.
>
> **Read.** Start with `REVIEWING.md`, `docs/reference.md` and `docs/map.md`. Then read the objective, baseline and
> acceptance in `goals/reference-grade/SPEC.md`, its `PLAN.md`, and this page. Follow the links into the code. The
> history pages are claims by the agents who did the work, so check them against the commit.
>
> **Score.** Give each of the ten measures a whole number from 0 to 10, using the SPEC's "What a 10 is". The baseline
> shows where the work began and is not a floor. For each score give:
>
> 1. the evidence, as a file and line, a run or a command with its output, on the pinned commit;
> 2. what keeps it below 10, if anything, and what would change your mind;
> 3. what you could not reproduce, and why.
>
> Walk the messy sample yourself at 1440 and 375 px: Upload, Review, Confirm, take-back, then the same file again.
> Write down what you pressed and the counts you read. If you cannot, mark the tenth measure "not verified".
>
> **Disagree.** If the evidence does not support a claim here, name the claim, say what you found and score from what
> you found. If you think a measure or its 10 is wrong, say so separately and still score it as written. Report a
> defect outside the ten measures too. Do not change files or settle a difference with another reviewer.

## After the reviews

Record every result as it was given, including differences between reviewers. A score below 10 keeps its measure open.
Dependency and platform risk is the one exception: record the release check, the vendor exit instructions and why it
is below 10. Then fill SLOT 9.
