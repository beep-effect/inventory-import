---
type: History
title: "Fallow's mutation samples in thirty groups"
description: "How the two domain packages' sources are dealt to thirty short jobs, what a group's saved answers are kept under and could still miss, and what the change has not shown yet."
---

# Fallow's mutation samples in thirty groups

Fallow's nightly mutated the catalog domain in one job of about an hour and the usage domain in another. Each source file
now belongs to one fixed group (`FallowGroups.data.ts`), 27 for the catalog and 3 for usage, and each group is a job of its
own, six at a time. `ci-partitions` refuses a source file in no group or in two.

- **What left the sample.** `--all` also mutated each package's `vitest.config.ts`. It is configuration, so no group
  holds it.
- **How the files were dealt.** By the seconds the reports of four nights (2026-12-20, 22, 23 and 24) give for each file's
  edits. 3,722 of the catalog's edits that a test reaches had a measured time. The other 2,483 had none, and count as
  the mean of the measured edits that as many tests reach. Usage is measured throughout. Six catalog files fill a group
  alone; the other 21 groups hold 12 to 27 files each.
- **The time.** Fallow gets 160 seconds from its start. That covers its plan, the suite's first run and the edits. A
  command still running after 195 seconds is stopped. A stopped group fails its step, says it is unfinished and saves
  nothing. The job stays green, as the nightly is advisory.

## What saved answers are kept under

Fallow gives each answer a key: the file, the tests that reach it, what those import inside the package, and the resolved
lockfile. It sees nothing outside the package's folder. On 2026-12-20 the old cache handed back 821 catalog answers
although a package the catalog depends on had changed since, so some may have been stale.

`ci fallow-group` names a group's answers by a hash of what Fallow leaves out:

- the resolved versions, patches and overrides of `bun.lock`, without ranges or the workspaces' own versions;
- the versions of node and bun, `packages/patches`, `vendor`, and the shared Fallow, TypeScript and vitest configuration;
- every file of each workspace the package reaches through its dependencies, and the package's own files that are not
  code under `src` and `test`;
- each file a test imports as text, today `docs/verify.md` and ten story files.

The decision asks for the versions the package resolves and not the whole lockfile. The hash takes all resolved
versions, because Fallow's own key does: a narrower name would restore answers that Fallow then refuses.

A file that reads through the file system, `import.meta` or an import of a computed name is outside the hash. While the
"fast" tests hold one, the command says so and restores nothing. None does today. Three things could still slip past: a
package the code depends on that itself reads a file outside its folder, a wrapper that reads files under another name,
and anything in the runner's image beside node and bun.

Over the last fifteen nights the name would have matched the night before on 4 for the catalog, as many as the old name
did, and on 5 for usage. On the others a group starts afresh.

## Predicted, not measured

| Job | Seconds | From |
| --- | --- | --- |
| A catalog group, median night | 207 | measured setup, restore and upload of the nightly's jobs, and 160 for Fallow |
| A catalog group, slow setup | 236 | the slowest of each |
| A group whose command is stopped | 276 | the same, with the stop and its ten seconds of grace |
| The usage groups | 207 or less | the whole package took 347 seconds of Fallow in one job on 2026-12-24 |

The catalog's groups together would give 2,837 new answers a night where the suite's first run takes 88 seconds, and
3,428 where it takes 30 (simulated with 165 seconds for Fallow, so 160 gives slightly fewer). The nights without
a usable cache gave 2,180 to 2,751.
