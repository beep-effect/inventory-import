---
type: History
title: "Step 6: what every task hangs from"
description: Which upstream each of a week of main's merges moved and how many task hashes changed between merges, the two narrowings made (a package's check no longer hashes the CLI's source; patches:installed moved to the patches folder), their hash experiments both ways, and the acceptance pair.
date: 2026-12-05
---

# Step 6, what every task hangs from

Every number here comes from git and from `turbo run check lint test prove --dry=json`. A dry run starts no task, so
nothing was run on the host beyond turbo reading the tree. The graph of those four tasks holds 303 tasks: 43 each of
`check`, `lint`, `test`, `prove`, `transit`, `encoded:write` and `examples:write`, the app's `db:check`, and
`@beep/repo-cli#patches:installed`, which is never cached (302 cacheable). The laws and the document chain are not in
it; their own steps (8 and 9) count them.

## Part (a): which upstream each merge moved

**Counted from git**, for every first-parent commit of `origin/main` from 2026-11-27 23:45 to 2026-12-04 23:44 UTC:
1,022 merges. A merge counts against an upstream when its diff with its first parent touches one of that upstream's
inputs. A source change means a file of the package other than a `.md` file and outside `test/`, as `transit` reads it.

| Upstream | Its inputs, as turbo reads them | Merges that moved it |
| --- | --- | ---: |
| `@beep/repo-cli#patches:installed` | the root `package.json` | 71 |
| | the CLI's `package.json` | 30 |
| | the CLI's `turbo.json` | 29 |
| | a patch, `.bun-version`, `.tool-versions`, `bunfig.toml` | 10 |
| | `bun.lock` (the CLI's installed dependencies are hashed from it) | 83 |
| | any of the five | **149** |
| `@beep/repo-cli#transit` | the CLI's source | **376** |
| | of which one of the 32 CLI files `encoded:write` and `examples:write` name | 120 |
| | of which the CLI's source alone, no other upstream | 255 |
| `@beep/cli-help#transit` | its source | 10 |
| `@beep/identity#transit` | its source | 10 |
| `@beep/schema#transit` | its source | 17 |
| (the root `turbo.json`, for comparison) | | 68 |
| any upstream above | | 412 |
| none | | 610 |

A turbo task's hash holds the hash of every task it depends on, a task that is never cached included. Turbo always
adds a package's own `package.json` and `turbo.json` to a task's inputs, and a `!turbo.json` in `inputs` does not take
it out: tried, the CLI's `patches:installed` still listed both. So `patches:installed` carries the CLI's
`turbo.json`, which holds 88 laws, into every task of the graph.

**Measured**, with a dry run at each of the last 41 merges (in this lane's worktree, checked out detached and back),
the hashes two consecutive merges share, of 303:

| Merge | Pull request | Upstream it moved | Same hash as the merge before |
| --- | --- | --- | ---: |
| `ea0d37bda` | #1057 | CLI source | 254 |
| `d18ce4117` | #1077 | none | 303 |
| `75d83b98a` | #1078 | none | 290 |
| `44870c083` | #1080 | CLI source | 254 |
| `cc269e819` | #1082 | none | 303 |
| `ddd6bae7b` | #1063 | none | 286 |
| `37d4abe2a` | #1066 | none | 286 |
| `f2da8757e` | #1068 | none | 286 |
| `8138ca429` | #1085 | CLI source (a file the writers read) | 128 |
| `d8c0328ae` | #1084 | none | 303 |
| `ad5d91303` | #1089 | none | 303 |
| `4d47bf6d8` | #1070 | none | 286 |
| `d95012c33` | #1091 | none | 276 |
| `4254bf066` | #1092 | none | 294 |
| `953b8ec26` | #1093 | CLI package.json, CLI turbo.json, CLI source | 0 |
| `3e50fcd05` | #1095 | none | 286 |
| `ae49b8449` | #1096 | none | 303 |
| `5ff6c87b3` | #1098 | none | 303 |
| `b02cf5ca9` | #1099 | none | 303 |
| `12dfb0190` | #1097 | none | 282 |
| `4eec2c967` | #1102 | none | 303 |
| `c6a6f4e43` | #1101 | none | 303 |
| `d029007fd` | #1104 | none | 272 |
| `10cc22939` | #1100 | none | 303 |
| `4cdef4d18` | #1103 | none | 292 |
| `223014a2c` | #1107 | none | 244 |
| `3e6dbcf35` | #1112 | CLI source | 254 |
| `3da9c79be` | #1111 | none | 303 |
| `ac35c9cf3` | #1114 | CLI source | 254 |
| `0d784b7dc` | #1105 | none | 265 |
| `bad558c84` | #1110 | none | 233 |
| `dba4866e7` | #1119 | root package.json, CLI package.json, a patch or pin, bun.lock, CLI source | 0 |
| `6929f7d89` | #1113 | none | 292 |
| `96b494d55` | #1121 | CLI source | 254 |
| `eeb167726` | #1124 | CLI source | 254 |
| `a1ca9c6ca` | #1109 | none | 282 |
| `473be2e26` | #1122 | none | 303 |
| `488329996` | #1116 | none | 227 |
| `37f2534dd` | #1123 | none | 303 |
| `a42d187e5` | #1115 | CLI source | 254 |

So, between consecutive merges:

- A merge that moved none of these upstreams kept 227 to 303 of 303; what changed was the packages it touched and
  the ones that import them.
- A merge that changed the CLI's source kept 254: all 43 checks changed, because the shared `check` waited for
  `@beep/repo-cli#transit`. When the file was one of the 32 the writers read (#1085) it kept 128: every package's
  `encoded:write`, `examples:write`, `test` and `check` changed, as they must.
- A merge that touched the CLI's `package.json` or `turbo.json` (#1093) or the root's `package.json` and `bun.lock`
  (#1119) kept 0.

Over a week, 149 merges of 1,022 gave every task a new hash, and 376 gave every check one. Two pushes of different
branches sit on mains some merges apart, so one such merge between them is enough. That is why the audit's nine
pushes shared no hash.

## Part (b): what was narrowed

**The shared `check` no longer waits for `@beep/repo-cli#transit`.** A package's check script is the type checker
(`tsrs -p tsconfig.json && tsrs -p tsconfig.test.json`) in 41 of the 43 packages. It reads the package's files and
what it imports, which its own `transit` brings. Read in the tree: no package but the CLI depends on
`@beep/repo-cli`, no tsconfig of a package names a CLI file, and the only files outside the CLI that name its path do
so in comments (`apps/model/src/BackfillWait.data.ts`, `packages/infra/src/StagePlan.rules.ts`). The comment on
`check` still named `quality strict`, which no check script runs any more.

Where a check does start the CLI, it keeps the CLI's source in its hash:

- `@inventory/ui#check` runs `beep-cli laws exports` after the type checker. It has its own entry in the root
  `turbo.json`, waiting for `@beep/repo-cli#transit` as before.
- `@inventory/app#check` already had its own entry, which waits for `@beep/repo-cli#transit`. It is left as it is:
  this lane did not show that its `tsrs -b` reads no CLI file.
- The CLI's own check reads its source through its own `transit`.

**Held by** a new case in `packages/tooling/tool/cli/test/TurboCache.test.ts`: the root's `check` does not wait for
the CLI's `transit`, and every package whose `check` script contains `beep-cli` has a `<name>#check` entry in the root
`turbo.json` that does (the list must hold `@inventory/ui`, so the rule cannot pass on nothing).

### The hash experiment, both ways

Commands, from the worktree's root, each probe a line `// probe` appended and taken back with `git checkout`:

```sh
turbo run check lint test prove --dry=json > a0.json   # the branch as committed
# probe one, a law: packages/tooling/tool/cli/src/commands/Laws/Collections.check.ts
# probe two, a package's own source: packages/kernel/src/AccessError.errors.ts
# probe three, a CLI file the writers read: packages/tooling/tool/cli/src/Text.schema.ts
```

| Probe | Must | Same of 303, before | Same of 303, after | Hashes |
| --- | --- | ---: | ---: | --- |
| a law's source | leave every package's check but the UI's, the app's and the CLI's | 254 | **294** | `@inventory/kernel#check` `ce4af8f7…` stays `ce4af8f7…`; `@beep/csv#check` stays `f0513c8b…`; `@inventory/ui#check` `34c3040e…` to `cbff6e84…` |
| the kernel's source | change the kernel's check and its importers' | | 248 | `@inventory/kernel#check` `ce4af8f7…` to `501532f3…` |
| a CLI file `encoded:write` reads | change every package's check and tests | 128 | 128 | all 43 `check`, `test`, `encoded:write`, `examples:write` |

The law probe changed exactly three checks after the change: `@beep/repo-cli#check`, `@inventory/app#check` and
`@inventory/ui#check`.

Over the merges of the sample that changed only the CLI's source, rerun with this branch's root `turbo.json` on both
sides (the root `turbo.json` did not change in any of them): #1057, #1080, #1112, #1114, #1121, #1124 and #1115 kept
**294** of 303, against 254; #1085, which changed a file the writers read, kept 128 as before.

## The acceptance pair

The line: between two pushes of branches that differ in one package and whose mains differ by a merge that touched
only the CLI, at least half of the cacheable tasks have the same hash.

Main one is `37f2534dd` (#1123), main two `a42d187e5` (#1115), a merge that touched only the CLI's source. Push A is
main one with one edit in a package, push B is main two. Cacheable tasks (all but `patches:installed`): 302.

| Push A's edit | Before this step | After |
| --- | ---: | ---: |
| `packages/kernel/src/AccessError.errors.ts` (its check changes with 15 others that import it) | 214 of 302 | **239** of 302 |
| `packages/foundation/modeling/csv/src/Csv.ts` | 232 of 302 | **265** of 302 |

The same pair over a merge that touched the CLI's `package.json` and `turbo.json` (#1093) shares **0 of 302** before
and after, and over #1085 (a file the writers read) 116 before and after.

With the check narrowing alone, the line held for a merge that touched only the CLI's source, and not for one that
touched the CLI's `turbo.json` or `package.json` (a new law does both). The move below mends that. On the branch as
pushed, push A is the branch with one edit in a package and push B the branch with an edit to the CLI's `turbo.json`,
its `package.json` and a law's source, standing for a main one law-adding merge later:

| Push A's edit | Today (#1093's pair) | This branch |
| --- | ---: | ---: |
| `packages/kernel/src/AccessError.errors.ts` | 0 of 302 | **239** of 302 |
| `packages/foundation/modeling/csv/src/Csv.ts` | 0 of 302 | **265** of 302 |

The "none today" of the line is the hook's whole graph, laws and document chain included, which this lane did not
dry-run.

## The move: `patches:installed` out of the CLI

Every task waited for `@beep/repo-cli#patches:installed`, so its hash, and with it the CLI's `package.json`,
`turbo.json` and installed dependencies, was in every task's hash. What a waiting task needs from it is the patch
files and the root `package.json`, which names the file bun applies to each package.

First measured as a probe and reverted, then asked: Benjamin chose by dialog on 2026-12-05 to move it
([the decision](../../../explorations/ideal-architecture/decisions/2026-12-05-patches-installed-moves-to-the-patches-package.md)).
It is now `@inventory/patches#patches:installed`, run by `beep-cli patches installed` from the patches folder, with
`inputs` `["*.patch", "$TURBO_ROOT$/package.json"]`. Every `dependsOn` in the eleven `turbo.json` files names it, and
so do the patches law (`installedTask` in `PatchesCheck.check.ts`), config sync's ledger entry, the new-package
template, their tests and `docs/patches.md`. `docs/commands.md` was written again by `bun run beep docs commands
--write`. A new case in `TurboCache.test.ts` holds that only the patches folder's `turbo.json` declares it, that it is
never cached, that its inputs are those two, and that no `turbo.json` waits for it under the CLI's name.

**The hash experiment, both ways**, on the commit, each probe appended and taken back:

| Probe | Must | Same of 303 | `patches:installed` |
| --- | --- | ---: | --- |
| the CLI's `turbo.json` | leave all but the CLI's own | **294** (0 before) | stays `002b462d…` |
| the CLI's `package.json` | leave all but the CLI's own | **294** (0 before) | stays `002b462d…` |
| a law's source | leave all but the CLI's, app's and UI's | 294 | stays `002b462d…` |
| a patch (`cloudflare.patch`) | change every task | 0 | `a9b2b706…` |
| the root `package.json` | change every task | 0 | `00939c8e…` |
| the kernel's source | change the kernel and its importers | 248 | stays `002b462d…` |

Over the week, the move stops 33 merges from giving every task a new hash (those that touched the CLI's
`package.json` or `turbo.json` and none of the root `package.json`, a patch or a pin), and starts 5 doing so (those
that touched the patches folder's own `package.json` or `turbo.json` alone). The patches folder's installed
dependencies (Alchemy, the domain library, Vitest) take the place of the CLI's in every hash: over the 41 sampled
merges each package's installed dependencies changed once (the CLI's, the patches folder's and the app's each once;
whether at the same merge was not read).

## Left as it is, and why

- `encoded:write` and `examples:write` hash 32 CLI files: the ones their writers import, which the existing test holds
  to the imports. 120 merges of the week touched one of them, and each gives every package's tests and check a new
  hash. They read those files.
- `test` waits for `encoded:write` and `examples:write`, so it takes their hashes: it must wait for the files they
  write, and turbo has no wait that stays out of the hash.
- `lint`, `prove` and `transit` wait for `patches:installed`: the patches law asks it of every task that runs code.
- The root `package.json` in `patches:installed`: 71 merges of the week. It says which patch bun applies to which
  package, and turbo cannot hash one key of a file.
- `@inventory/app#check` keeps the CLI's `transit`, as above.
- No law, test or check was removed. The laws that compare with main stay uncached; none was touched.

## The whole push, in CI

On December 5 a hosted run took the hook's whole graph, every step CI and the preview run, laws and the document
chain included, on two pushes, each at its own main: push A is main one with one edit in a package, push B main two,
which differs from main one by a merge touching only the CLI (`package.json`, `turbo.json` and one law's source). For
every turbo step it recorded the task hashes of both pushes and compared them by task.

| Main one | Cacheable tasks | Same hash on both pushes |
| --- | ---: | ---: |
| `a5d62123b`, before this goal's changes | 599 | **0** |
| `742e49ecc`, with them | 385 | **198** (51.4%) |

The count fell from 599 to 385 because the document chain now runs a package's document laws in one task (step 8).
Every step's task list was recorded on both sides, each task with its hash. The job is red because one real run
beside the comparison, of the documentation step, failed in `doc-ledgers:check` on that day's main; the compared
hashes come from the recorded task lists, not from that run.
[Hosted run](https://github.com/beep-effect/inventory-import/actions/runs/47528598050); both comparisons, the plans and
the hashes are kept with the run's artifacts.

## Not shown

- No check, test or type check ran on the workstation: the baseline was being measured. The new test case and the
  `turbo.json` change were checked by CI only.
- The hook's whole graph (laws and the document chain) was not dry-run. To count it, the orchestrator can dry-run the
  hook's task list at two mains, as above.
- How many tasks a real second push replays: to measure, after the baseline, `bun run check` on a branch, then on a
  sibling branch whose main is one CLI-source merge later, and `bun run beep check history` for the replays.
- `installedTask` changed, so its entry in the CLI's `ledgers/docs-reviewed.json` is stale: `bun run beep docs stale`
  queues it for review. That queue is in no check, and the ledger was not written here.
