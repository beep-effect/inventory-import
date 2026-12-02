---
type: History
title: "Step 7, part 7: C10, the unions, and 419"
description: Forty-six of the CLI's C10 places told apart through a kit's or a union's own match, line 419's upstream manifests decoded, line 401 kept, and C10's ten struct-to-union lines left for a part of their own.
from: goals/schema-and-unions
---

# Step 7, part 7, 2026-12-01

C10 held 57 open lines: a union or a `LiteralKit` told apart by `switch` or by a word compared by hand. Part 7
settles 47 of them (46 moved, 1 kept), and moves line 419, which part 6 left until #641 merged.

**Moved, 47 lines** (46 of C10, and 419). Most now use the kit's or the union's own `match`, `is` or `guards`. Besides those:

| Lines | What it is now | File |
| --- | --- | --- |
| 123, 135, 145 | `TakenLine` (Missing, Reference, NotAReference) in place of a state and a placeholder file | `InfraSetup.schema.ts` |
| 190 | `StaleReason` (missing, stale, unneeded) on `EncodedFinding.Stale` | `Encoded.check.ts` |
| 210 | `OntologyRule` | `OntologyTerms.check.ts` |
| 230, 311 | `HowKind` on `At.how` and `ByHand.how` | `tagsCode.ts` |
| 140 | `Provider` | `InfraSetup.schema.ts` |
| 161 | `layerWords` | `Kinds.schema.ts` |
| 364 | `harnessOwnName` | `Provenance.schema.ts` |
| 81 | `isDomain`, beside `PackageTarget` (one, where there were two) | `CreatePackage.schema.ts` |
| 48 | `skipsWork`, beside `ChangeProfile` | `CheckProfile.schema.ts` |
| 408 | `needsProver`, `servesPage` | `ScratchTemplates.data.ts` |
| 419 | `UpstreamManifest`, decoded once per package | `VendorSync.task.ts` |

`PromiseUse`, `Verdict`, `ThrowForm` and `TryForm` are exported from their scanners so their laws can match on them.

An answer from outside stays decoded as a string and is asked with a kit: GitHub's check conclusion (50),
Cloudflare's policy effect (134) and the enrolment list's `as` (212). A word added there later is then a finding,
or nothing, instead of a decode failure of the whole answer (the orchestrator's choice, 2026-12-01). For the same
reason, line 419 still reads an export's target one entry at a time: a target that is no string (null, or an
object of conditions) names no file.

**Kept, 1 line:** 401, Scratch's graduate and drop handing `scratchEnd` the `--to` flag as an Option (the
orchestrator's choice, 2026-12-01). The raw path stays an Option until the law accepts or refuses it. `scratchEnd`
then builds `Ending`, the one union, from the checked path.

**Left open, 10 lines:** 19, 30, 129, 159, 162, 167, 198, 247, 316 and 321. Each turns a struct or a scanner into a
tagged union across many sites, so they go in a part of their own.

`ledgers/unions.json` now lists 23 files where it listed 33. A private kit of part 7 first named a word (`named`)
that other files compare `specifier.kind` with, and the unions law counted those as new places. The kit's words
were renamed, since they are this law's own.

No value, branch or sentence changed for a valid input. A real `vendor sync` at the recorded commit leaves every
vendored file as it is. One older VendorSync fixture gained the `version` and `description` every real kit package
has.
