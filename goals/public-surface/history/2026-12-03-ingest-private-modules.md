---
type: History
title: "The ingest Worker and its modules are private"
description: "Census after the erase Worker integrated, with its three file-path consumers and the remaining public-surface findings."
---

# The ingest modules after erase

On main `cd4b10d28`, after [the erase change](https://github.com/beep-effect/inventory-import/pull/985), `bun run beep laws internals` reported eight findings in agent-record-ingest. Six files outside `internal/` lacked public keys. Two internal filenames started with capital letters.

All eight now live under `src/internal/` as `bucket.ts`, `quietRules.ts`, `quietSchema.ts`, `quietBucket.ts`, `quietWatch.ts`, `writerTokens.ts`, `rebuild.ts` and `worker.ts`. The erase handler imports the same credential checker. The Worker stack, external Worker fixture and promise-law entry all resolve the lowercase Worker filename. The driver exports only its package manifest. Its two private Effect service identifiers follow the new paths.

Across 43 workspaces the census went from 15 nonvendored findings to seven, with zero in ingest. Two internal-denial keys and two infra stack keys have their own [change](https://github.com/beep-effect/inventory-import/pull/991). Two browser foundation wildcard keys remain with their UI consumers. The taxonomy app has no exports field on this base; its owner is checking the manifest against its consumers.

After [the four key changes](https://github.com/beep-effect/inventory-import/pull/991) merged, a fresh census on `3e925a4a9` with the ingest moves reported three nonvendored findings: the two browser patterns and taxonomy. The documentation checker located the same three encoded-type documentation findings at the renamed quiet schema. Its ledger follows that file.

The driver type-check and three tests passed. The agent-record tooling’s 23 tests include the erase Worker fixture and the rebuild tests. The infra package’s 179 tests, the promise law’s eight tests and the public-surface law’s eight tests also passed.
