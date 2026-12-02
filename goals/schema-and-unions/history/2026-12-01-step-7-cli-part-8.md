---
type: History
title: "Step 7, part 8: the unclustered lines"
description: Forty-four of the CLI's 57 places with no cluster moved to a schema, a kit or a union, twelve kept with the orchestrator's reasons, and tagsCode's Held left for a part of its own.
from: goals/schema-and-unions
---

# Step 7, part 8, 2026-12-01

The census gave 57 open lines of the CLI no cluster. Part 8 settles 56 of them: 44 moved, 12 kept.

**Moved, 44 lines.** The larger changes:

| Lines | What it is now | File |
| --- | --- | --- |
| 41, 45 | `JobRule` is a tagged union (`RootLaws`, `EveryCodeChange`, `Reaches`); `rest`'s documents rule is its own case in the jobs table | `CheckProfile.schema.ts` |
| 43, 201, 352 | Private unions in place of booleans and Options that hid three states: `Placed`, `Reading`, `RunOutcome` | `CheckProfile.schema.ts`, `ModelInputs.check.ts`, `PatchesProve.task.ts` |
| 62 | `BaseCandidate` is a tagged union (`Missing`, `InHistory`, `Apart`) | `Ci.schema.ts` |
| 61, 67 | `MainHeadSaid` (`Says`, `Stops`) | `Ci.schema.ts` |
| 95, 310 | `Data.taggedEnum`s: Deps' `Judgement`, tagsCode's `Bound` | `Deps.task.ts`, `tagsCode.ts` |
| 130, 132 | cf's whoami decodes to `CfLogin`; a zone's account decodes straight to an `Account` | `InfraSetup.task.ts` |
| 138 | One exported `StageName`, for setup and dump | `InfraSetup.schema.ts` |
| 361, 368 | `KeptRef` (`Main`, `ReleaseBranch`, `Tag`), for `pr open` and the push hook | `PrHook.schema.ts` |
| 365 | `FooterTwin`: the twin's escaping is the codec's encode side | `Provenance.rules.ts` |
| 102 | `ScannedWrong.scanned` is the counts the validator said, read by a codec | `Okf.check.ts` |
| 112 | `IdiomSeenHints` drops what is no digest when it decodes | `IdiomHook.schema.ts` |
| 23, 104 | `OctalNumber` and `StatusCell` codecs | `AlchemyTar.rules.ts`, `PlanStatus.check.ts` |

The others are a pattern schema asked with `S.is` (121, 262, 320, 323, 347, 407, 410), a kit and its `match` (36, 116,
396), a schema's own equivalence (379), a field derived from another schema (35), a decode with `Decision` (90), or a
read from Options in place of joined text (57). Three are answers from outside, decoded as strings and asked
through a private kit as part 7 did: Cloudflare's token status (133), the Codex row's source (372) and the Claude
transcript line's type (377).

**Kept, 12 lines** (the orchestrator's choice, 2026-12-01). Each keeps a sentence the person reads (77, 338, 339), or a
stored or printed shape a lane may not change (182, 340, 409), or would only wrap a function (108, 117, 414). 217 keeps
a law's own projection out of a shared reader, and 363 normalises bodies that come from three places. The census
line for 381 misread a refusal as an empty report: a blank answer is refused with its own sentence.

**Left open, 1 line:** 309, tagsCode's `Held`. It is used in 40 places of a 1000-line walker and gets a part of
its own.

`ledgers/unions.json` now lists 18 files where it listed 23.

No value, branch or sentence changed for a valid input. `bun run beep decisions list` prints the same 349 lines
before and after. A refusal that only invalid data reaches can now say more: a decision file whose frontmatter does
not decode is named, where it printed `?`.
