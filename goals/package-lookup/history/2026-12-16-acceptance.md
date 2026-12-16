---
type: History
title: Public import lookup acceptance
description: Consumer resolution, documentation fallback, live queries, mutation tests and the limits of the paired comparison.
---

# Public import lookup acceptance

[PR #2052](https://github.com/beep-effect/inventory-import/pull/2052) introduced lookup at
`a2d59a0ee6e9f287c281599e9c8449f11562de45`. Its CLI source tree matches the
[measured revision](2026-12-16-results.md#reproduction-and-limitations).

The benchmark predates two follow-ups. `e447f531ef` shared path validation with the module creator,
separated caller checks and ranking, and added documentation categories. `f8b5ef885b` corrected two category
names. The refactor passed 11 focused tests, the CLI type check and lint. The config-event JSON compared
byte-for-byte equal with the benchmark implementation. Timings describe the measured revision only.
The Fallow audit reported zero complexity findings after the refactor. All 20 candidates returned by the
local similar-code scan had verdicts. Extraction limits and token truncation made that scan partial.
The regenerated CLI model produced zero findings across all seven documentation laws.

## Config loading events

`bun run beep docs model --package @beep/config-file` wrote 15 modules, 157 records and 29 links with zero
unresolved. The public module `@beep/config-file/ConfigEvent` had a lead and no `whenToUse`.

```sh
bun run beep docs lookup "config loading events" --package @beep/config-file --caller @beep/xdg --limit 1
bun run beep docs lookup "config loading events" --package @beep/config-file --caller @beep/xdg --limit 1 --json
```

Both put the module first, with [ConfigEvent.ts](../../../packages/foundation/capability/config-file/src/ConfigEvent.ts)
as source and the lead describing the opt-in event hook as purpose. The caller was allowed. The version 1 JSON
identified `ConfigEventPayload` as a value and type, and `ConfigEventsShape` as type-only. Two consecutive
JSON outputs compared byte-for-byte equal. The [usage guide](../../../docs/standards/new-packages.md#find-a-public-import)
also shows the file-specific server and browser queries.

## Caller and freshness evidence

- `bun run --cwd packages/tooling/tool/cli test` passed 1,953 tests in 126 files.
  `bun run --cwd packages/tooling/tool/cli test:second` passed 2,744 tests in 165 files.
  CLI type checking, lint and the documentation check passed.
- [Lookup tests](../../../packages/tooling/tool/cli/test/DocLookup.test.ts) warmed the model, changed the
  source, renamed a key, added and removed a pattern target, removed a dependency and changed the target
  family. The tests compared text and JSON after mutations, kept private aliases and denied patterns out,
  distinguished members and types, and checked that initialization left no marker. An unknown caller and
  a forbidden browser caller received no specifier.
- `bun run beep laws boundaries` passed across 108 workspaces. The [consumer check](2026-12-16-protocol.md#answer-key-and-checks)
  resolved seven legal paths and rejected the private and removed paths.

## Agent comparison

Both methods scored 32 of 32 with zero wrong imports. Search was faster in both cache states. Lookup
used fewer pooled median input tokens, with the opposite result on warm runs alone. Keep search as the
default. The [raw answers](2026-12-16-sessions.md) and [measurements](2026-12-16-results.md) cover two
sessions per method and cache state. The times include verification and writing an eight-answer batch.
They do not predict a single query's latency. Lookup checks local TypeScript sources and export maps.
It does not execute modules or verify published packages.

## Verification gates

`bun run check:changed --base 593efe7186fd82ba5729a619375533c0eaa08e09` passed on
`f8b5ef885bdf2a3c8bdef3c7c796b9ab27d06658`. The base was the merge base with main.
Receipt `mxq80ahe-gy4lrj` recorded 4 of 4 and 296 of 296 tasks passing, including zero
documentation findings. The run used one worker and a 40 GiB memory floor after an earlier
run was interrupted under workstation memory pressure.

[Hosted workflow 49818641339](https://github.com/beep-effect/inventory-import/actions/runs/49818641339)
passed on `f8b5ef885b`, including the [documentation laws](https://github.com/beep-effect/inventory-import/actions/runs/49818641339/job/153497898611),
Fallow audit and similar-code review. The repository gate submitted that exact head for testing against
the newer main in the merge queue. GitHub merged the tested candidate into main as
[16e7618e62](https://github.com/beep-effect/inventory-import/commit/16e7618e62aadb686d7976d91361df5475ea5c4b).
