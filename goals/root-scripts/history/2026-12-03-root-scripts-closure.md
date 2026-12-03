---
type: History
title: Root scripts closure
description: The landed cut, the migration generator, and the remaining live root invocations checked at closure.
---

# Root scripts closure

Step 8 landed in #903 with 16 root scripts. The [Drizzle decision](../../../explorations/ideal-architecture/decisions/2026-12-03-the-root-forwards-db-make-migrations-and-not-db-studio.md)
then added the database migration generator. At closure the manifest has all 17 approved names, and the extra-name
test names both the 18th script and the decision it requires.

The [independent reader’s report](2026-12-03-step-9-preview-and-cache.md), merged in #944, records the live Claude
redirect, the generated commands page and the headless sample import through Review. It also records all 29 cacheable
laws replaying, all 54 explicitly uncached laws executing, and one tracked edit followed by restoration of its cache key.

## Live root invocations

The [scan decision](../../../explorations/ideal-architecture/decisions/2026-12-03-count-live-root-invocations.md)
retains historical commands and examples that explain a redirect. The inventory app still defines its local preview
and telemetry scripts. The closure scan found two obsolete root instructions in root tool configs. The Fallow
configuration now names the Fallow projects law, and the sort-imports configuration points to its repair command.

At base `16d187f51` the scan used the names removed from the manifest by the cut together with the redirect table
and the renamed preview. It looked for `bun run` followed by one of those 102 complete names. It covered root
guidance and configs, documentation, Claude agent instructions, GitHub workflows, app and package source outside
tests, and the active goal packets, including this one. After the two fixes, 70 matches remained in 46 files:
56 in historical records (including the immutable initial migration), 10 showing inputs to the hook or rewrite,
and four valid inventory package invocations. None instructed a reader to invoke a removed script from the root.

## Current checks

The root manifest printed the 17 approved keys. The root Turbo config held zero root law tasks. Config sync agreed
at 641 places. The documentation check verified 371 generated command rows and help for 236 commands across four
CLIs. Root help listed both forwarding groups. The database reset and ontology write help displayed their own CLI
usage. Six focused suites passed 93 tests, including the 18th-name refusal, missing help, generated rows, Bash
redirects and the CLI start-up budget.

PR review exposed a gap in the initial count: a root instruction can give only a task name, and Markdown can split
a command across lines. The follow-up inspected bare names in their surrounding instructions and searched for
commands across line breaks. It corrected the check and repair instructions for sort-imports and type-imports,
two line-wrapped commands in the architecture and UI guides, and operator guidance for configuration, scratch
experiments and the CI tier. The scratch command's full help supplies the generated commands page. Task keys in
Turbo, diagnostic labels, package-local commands and records of old runs keep their names.

After #972 merged, the follow-up repeated the scan on main at `6b54124bb`. It used the same 102 names and read
through line breaks. Among 64 literal matches in 44 files, 50 were historical, 10 showed a redirect or rewrite,
and four named inventory package scripts. The active packet set had changed since the earlier scan. Searching for
instructions such as “run” or “invoke” followed by a bare task name yielded no further candidates. The generated
commands page matched all 372 rows, and the help check covered 237 commands across four CLIs.
