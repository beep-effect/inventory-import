---
type: History
title: The cache read token and the search for a workstation replay
description: The Worker refused the inventory read token for beep. The local and hosted summaries of PR 1014 show why remote proof hits alone do not identify a workstation write.
---

# The cache read token and the search for a workstation replay

## Team boundary

At 2026-12-22 00:51:50 UTC the orchestrator ran curl against
`https://beep-turbo-cache.beep-effect.workers.dev`. The orchestrator supplied the
read-only `ci-pr` credential through standard input and reported these results.

| GET request | Credential | HTTP status and response |
| --- | --- | --- |
| `/v8/artifacts/status?slug=inventory` | `ci-pr` | 200, `{"status":"enabled"}` |
| `/v8/artifacts/status?slug=beep` | `ci-pr` | 403, `{"error":{"code":"forbidden","message":"The credential does not authorize this team."}}` |
| `/v8/artifacts/status?slug=beep` | none | 401 |

This observation covers the read token only. For writes to `inventory`, the
[December 3 comparison](2026-12-03-acceptance-readings.md) matched misses on
[main](https://github.com/beep-effect/inventory-import/actions/runs/47061159701)
to remote hits on [#735](https://github.com/beep-effect/inventory-import/actions/runs/47064500912).
The check included 26 lint tasks, the Usage proof and verification, and three slow tests.

Repeat reading on 2026-12-24 UTC — HTTP 403.

Run this from a checkout containing the local reference file. Only the read
reference goes to `op run`. The shell's built-in `printf` sends the header to
curl on standard input. The command prints only the HTTP status.

```sh
(
  set -eu
  umask 077
  ref=$(mktemp)
  trap 'rm -f "$ref"' EXIT
  grep '^TURBO_CACHE_READ_TOKEN=.*op://' packages/infra/env/op.env.local > "$ref"
  test "$(wc -l < "$ref")" -eq 1
  op run --env-file="$ref" -- sh -c '
    set +x
    test -n "$TURBO_CACHE_READ_TOKEN" || exit 1
    printf "Authorization: Bearer %s\n" "$TURBO_CACHE_READ_TOKEN" |
      curl -q --silent --show-error --max-time 20 --header @- \
        --output /dev/null --write-out "%{http_code}\n" \
        "https://beep-turbo-cache.beep-effect.workers.dev/v8/artifacts/status?slug=beep"
  '
)
```

## Local and hosted results for PR 1014

I searched the retained Turbo summaries in the main checkout and its worktrees,
including T3 worktrees. I compared the revision and finish time of each successful
standard check with candidate pull requests. [#2202](2026-12-21-workstation-and-plan.md)
omitted proofs. The local run on #2230 finished at 20:53:03 UTC on December 21,
after its [CI run](https://github.com/beep-effect/inventory-import/actions/runs/50892577168)
started at 20:32:01. A query for CI runs at `ad0f53d27e` returned no match.
Local checks on merged main and December replays of November merges cannot
establish a write before the original pull request.

On December 4 the local standard check at `b1250a3693` finished at 02:07:28 UTC.
Turbo summary `3MzOhT5Gr4gePxXvNc3AjQgTG58` reported 679 successful tasks,
566 cached. Twelve cacheable tasks ran locally. The [CI run for #1014](https://github.com/beep-effect/inventory-import/actions/runs/47249244563)
started at 02:08:24 UTC and tested the merge `80391ec455`.

I joined the two sides by task ID. All twelve local misses had different hashes
on the merge. The [laws](https://github.com/beep-effect/inventory-import/actions/runs/47249244563/artifacts/15798011370)
account for six. The other six were tests for
[infra, app, Catalog host and model app](https://github.com/beep-effect/inventory-import/actions/runs/47249244563/artifacts/15797371078),
[the CLI](https://github.com/beep-effect/inventory-import/actions/runs/47249244563/artifacts/15798151370)
and [Catalog web](https://github.com/beep-effect/inventory-import/actions/runs/47249244563/artifacts/15798731053).

Both [proofs](https://github.com/beep-effect/inventory-import/actions/runs/47249244563/artifacts/15797885498)
were remote hits. Usage kept hash `7ec0b93047b09e22`. Catalog changed from
`d067376e4ed3404b` to `46414368f7e13b2e`. Both were already hits locally.
This run leaves the workstation write unverified.

## December 24 workstation check

On tbk-worker, the standard check at `b54e5f9e68` passed from 14:05:34 to
14:46:28 UTC. Turbo summary `3NvNTAjT3skrgCxD2oCCRROTSzE` recorded 916 tasks,
740 remote hits, 156 cacheable misses and 20 uncached tasks.

All four domain proofs were already remote hits in part one.

| Domain | Turbo hash |
| --- | --- |
| Access | `06bc784956284e39` |
| Catalog | `8d3c029eae7c2553` |
| Knowledge | `e0cf414eec499d1e` |
| Usage | `a6792a45dd0972d4` |

The workstation read all four results from the shared cache. A later pull
request that replays those hashes cannot establish a workstation write for
the proofs. That part of the replay criterion remains open.

## App-map check before publication

The standard check on tbk-worker at `051e4e264d03e005451c36b7ff00b588d3ec23ce`
ran from 15:07:09 to 16:05:25 UTC on December 24. Its parent was `643fe156f7`.
Turbo summary `3NvX4NE8MN3vegHh2LA6jPUH2Y2` recorded 916 successful tasks,
733 remote hits, 163 cacheable misses and 20 uncached tasks.

All six tasks chosen before the run missed and passed.

| Task | Turbo hash |
| --- | --- |
| `@beep/app-map#check` | `cb1889b15ace9e9d` |
| `@beep/app-map#encoded:write` | `ef34629c3c116675` |
| `@beep/app-map#examples:write` | `ceaa17655036ad55` |
| `@beep/app-map#lint` | `97bd01e24ae1c9cb` |
| `@beep/app-map#test` | `46be20d220292696` |
| `@beep/repo-cli#cycles:check` | `829295ab1f8c63e7` |

The runner reported remote reads and writes enabled for tbk-worker and no
upload errors. It gave no per-task upload receipts. The four domain proofs
changed hashes since part one and were again remote hits on the workstation.

## What pull request 2349 replayed

[The package job](https://github.com/beep-effect/inventory-import/actions/runs/51621473088/job/159558835570)
on [#2349](https://github.com/beep-effect/inventory-import/pull/2349) reported
remote hits for all five app-map hashes above. It also replayed a sixth local
miss outside the prediction, `@inventory/ontology#examples:write` at
`be1e0848dec0f0f4`. The package job reused 213 of 214 tasks. The hosted
summaries identify the pull request merge as `154d111b09`.

The sixth prediction failed. CI ran `cycles:check` at `1572a709a8f74eac`.
The only file difference was `.fallow/cache/dupes-tokens-v36/.gitignore`,
left by Fallow on the workstation. The task hashes every nested `.gitignore`.

The [run summaries](https://github.com/beep-effect/inventory-import/actions/runs/51621473088)
covered all 163 cacheable workstation misses. Six replayed. The other 157
had different hashes. CI reused 126 of its own entries and ran 31 tasks.

| Tasks with different hashes | Count | Difference |
| --- | ---: | --- |
| `docs:model` | 3 | The prepared `.data/docs/model.sha256` differed for Access web, the inventory app and UI. |
| `doc-findings` | 120 | Direct inputs matched. Each task depended on all three differing models. |
| CLI laws and patch proof | 34 | Broad input globs picked up generated examples, Encoded tests, documentation output, Turbo logs or Fallow cache files. |

The three model projects include tests in their TypeScript programs. The
workstation writes examples before the check and retains generated tests
between runs. CI prepares documentation in a separate checkout. The summaries
show the resulting fingerprints, without listing the compiler reads inside
each fingerprint. A comparison of those reads is still needed.

[#2348](https://github.com/beep-effect/inventory-import/pull/2348) landed at
`bc66be3388` with the same Turbo inputs and tracked-file guard as
`dd170f827c`. Its exclusions cover some differing paths for nine of the 34 tasks.
Each of the nine still has other differing inputs. The five app-map replays
show that CI can reuse workstation writes. The broader replay criterion,
including proof provenance, remains open.

## Comparing a warm checkout with a fresh install

I followed the TypeScript project references of all 120 documentation
packages in the worker checkout. Exactly three packages included generated
tests as compiler roots. Access web had 19, the inventory app 30 and UI 126.
None of the 10,198 generated TypeScript files declared a global or augmented
a module. The documentation extractor at `8bdd7d39ab` leaves generated tests
out of the project roots. An explicit import still brings a file into the
program and its fingerprint.

On December 24 I prepared the documentation models in two tbk-worker
checkouts at that commit. One retained the generated files from the standard
check. The other had only a frozen install before preparation. I ran Turbo
with `--dry=json` using the task list from part two. Preparation and both
dry runs finished between 16:36:46 and 16:55:10 UTC. I compared the 120
prepared fingerprint files separately because the dry runs omitted the
just-in-time inputs. All 120 matched byte for byte.

The 886-of-896 comparison was made at `8bdd7d39ab`, before the review fixes
in [#2353](https://github.com/beep-effect/inventory-import/pull/2353).
The matching dry-run hashes included all 120
documentation models, all 120 findings tasks and the four domain proofs.
The other ten were CLI tasks.

| Tasks | Differing input files per task |
| --- | --- |
| boundaries, misused-spread, typed-lint | 10,077 generated examples and 121 Encoded tests |
| deprecated, promises | The same generated tests and 11,828 scratchpad dependency files |
| discarded-nested-effect | The same generated tests and Fallow's cache ignore file |
| model-inputs | 10,005 generated examples and 117 Encoded tests |
| patches:prove | Five Turbo logs and one Encoded test |
| imports | 6,722 scratchpad dependency files |
| schema-operations | Two Vite and 194 Vitest cache files |

The earlier 157 differences compared a workstation run with hosted jobs.
This comparison holds the commit and host fixed and varies the checkout
state. Neither a dry-run match nor equal fingerprints prove that CI replayed
an uploaded result. The proof criterion remains open.

## Readings for acceptance

The cross-team request above meets the 403 criterion. The replay criterion
still needs two observations from pull request logs and Turbo summaries.

1. A documents-only pull request replays every cacheable task in its check.
   [#826](2026-12-03-step-7-readings.md) replayed 24 of 28. Four laws read
   the changed Markdown and ran again. Count uncached tasks separately.
2. A pull request on the exact commit that passed `bun run check` locally
   replays those tasks and the proofs. Record the local finish time before
   publication, the hosted “N cached” lines, and remote hits by task ID and
   hash. Identify any omitted proofs or changed hashes. A proof already
   cached locally cannot establish a workstation write.

The first observation needs only hosted evidence. For the second, use a
saved successful standard check on the same commit if one exists. Otherwise
run the complete standard `bun run check` once on tbk-worker before publishing
a commit whose PR plan includes the proofs. A dry run and a main push cannot
supply that local result.

## Post-merge reading

The [merge group for #2353](https://github.com/beep-effect/inventory-import/actions/runs/51635106831)
and the [main push](https://github.com/beep-effect/inventory-import/actions/runs/51637785101)
both ran at `a198c6e6be` on December 24. The queue forced execution. The
push replayed **all 926 cacheable invocations** from the remote cache.
Across 23 push artifacts and 26 Turbo summaries, that was 926 of 970
invocations (95.5%) and 924 of 945 distinct hashes. No local hit contributed.

All 44 invocations that ran again had `resolvedTaskDefinition.cache` set to
`false`. Turbo reports these as `MISS` even though the tasks cannot replay.
The [patch installation check](../../../packages/patches/turbo.json) ran
24 times. The app's live test and 19 CLI tasks ran once each. The queue
also ran all 19 CLI tasks and the live test successfully. Their hashes
matched the push, and their queue definitions disabled caching too.
The table groups repeated invocations by task and gives the shared hash.

| Task | Queue and push hash | Push executions |
| --- | --- | ---: |
| `@beep/repo-cli#alchemy:check` | `f3b0e38e96846971` | 1 |
| `@beep/repo-cli#companion-links:check` | `bfdf6419884dee67` | 1 |
| `@beep/repo-cli#configs:check` | `58d949d478540bd1` | 1 |
| `@beep/repo-cli#direction-classes:check` | `c26d48e99d098464` | 1 |
| `@beep/repo-cli#doc-ledgers:check` | `4cbef3095f1d8c98` | 1 |
| `@beep/repo-cli#doc-workspace-inputs` | `5e6bbef9168270d7` | 1 |
| `@beep/repo-cli#docs:check` | `5e146a4a0bfb8e28` | 1 |
| `@beep/repo-cli#internals:check` | `061fdbbe27fe0d53` | 1 |
| `@beep/repo-cli#ledger-laws:check` | `bb8f823e63750485` | 1 |
| `@beep/repo-cli#locale-format:check` | `782de7f40e1a9a74` | 1 |
| `@beep/repo-cli#logging-privacy:check` | `b54bcae6743e207f` | 1 |
| `@beep/repo-cli#manifests:check` | `bbbb1a59ad1afbf0` | 1 |
| `@beep/repo-cli#patches:check` | `5d27ddf71a84dcc8` | 1 |
| `@beep/repo-cli#plural-helpers:check` | `49ff55250c50dc0d` | 1 |
| `@beep/repo-cli#private-paths:check` | `bbd4b177e7d5c1ed` | 1 |
| `@beep/repo-cli#schema-messages:check` | `76252cf1e1133e44` | 1 |
| `@beep/repo-cli#scratch:check` | `37a397c99efec8ba` | 1 |
| `@beep/repo-cli#switch:check` | `dafc230e375aef83` | 1 |
| `@beep/repo-cli#tracked-ignored:check` | `67a39a55c576df14` | 1 |
| `@inventory/app#test:live` | `0fd4557fb5d0c628` | 1 |
| `@inventory/patches#patches:installed` | `aa5e2a5ac0347605` | 24 |

The push replayed all four domain proofs. Access used `1f041f169e212cfa`,
Catalog `ff84f7019ea1166f`, Knowledge `280eba25f380276b` and Usage
`d1e8a8122c54a0e3`. The workstation had already read these same hashes from
the remote cache in part two. This reading establishes replay on main.
It cannot identify a workstation write for the proofs or replace either
pull request observation above.
