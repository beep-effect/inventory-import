---
type: History
title: "check-selection step 3b: the ledger laws that read nothing from main are cached tasks"
description: The 21 laws of LedgerLaw that read no ledger and nothing of main leave ledger-laws:check and become tasks of their own, each cached on the files it reads and waiting for the CLI's transit, as Benjamin decided on 2026-12-06.
---

# Step 3b: the ledger laws that read nothing from main are cached tasks

The lane built Benjamin's decision of 2026-12-06,
[the ledger laws that read nothing from main become cached tasks](../../../explorations/check-selection/decisions/2026-12-06-ledger-laws-that-read-nothing-from-main-become-cached-tasks.md):
each of the 21 laws that report 03 names ("Twenty-one ledger laws compare nothing with main") leaves
`ledger-laws:check`, and is a task of its own with `inputs` and turbo's cache. Each set was read from the law's code,
not only from the report.

## What was built

- **`LedgerLaw`** (`packages/tooling/tool/cli/src/commands/Check/LedgerLaws.schema.ts`) holds the 25 laws that read
  a ledger against main's. `ledger-laws:check` runs those 25; `lawTasks` gives turbo the 21 as tasks of their own.
- **The 21 tasks** in `packages/tooling/tool/cli/turbo.json`: no `cache: false`, `dependsOn: ["transit"]`, and the
  inputs in the table below. The comment each carried ("Its ledger is compared with main's") is gone, so the turbo
  cache test still finds exactly `LedgerLaw`'s tasks saying it.
- **`scripts:check` leaves `WholeTreeLaw`**: it names its inputs now, and the `law-inputs` law refuses a listed task
  that does. The law's fixture that used it as the example of a listed task uses `private-paths:check`.
- **`longestLaws`** gains `dual:check` (105 to 164 s inside `ledger-laws:check` in CI, its longest law), so `check
  laws` starts it in the first turbo run beside `promises` and `ledger-laws`.
- **A test** (`test/TurboCache.test.ts`, one case a law): each of the 21 is a task of the CLI's `turbo.json`, not
  `cache: false`, waits for `transit`, names `src/**` and the globs of what it reads, is not in `LedgerLaw`, and is a
  task of `lawTasks`.
- `docs/laws.md` says how the two groups run; the `check ledger-laws` help says 25, and `docs/commands.md` was
  rebuilt from it.

## The laws and their inputs

Every set also names the CLI's `src/**` (each law's exceptions are in its source) and waits for the CLI's `transit`,
which hashes the CLI's other files and every workspace it imports (`@beep/schema`, `@beep/utils` and the rest).
"Code" is `$TURBO_ROOT$/**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}` less installed, built, worktree and agent folders; "kit"
is `packages/foundation/**/vendor.json`; "every file" is the key scan's set: every file under the root less what the
root's `.gitignore` leaves out, with `.mutants` left out only in the two packages that ignore it.

| Law | Inputs | Why |
| --- | --- | --- |
| `cause-string`, `die`, `loggers`, `metrics`, `reporting`, `runs`, `scopes`, `span-keys`, `squash`, `swallow` | code, kit, `**/.gitignore`, `bun.lock`, the root's `package.json` and `turbo.json` | `listedLawOf` over a `ListedSpec` with `ledger: O.none()` (`Failures.check.ts`): it lists the files with `git ls-files --cached --others --exclude-standard`, so every ignore file decides what it reads, and leaves out the kit's hashed files, which the kit's manifests name |
| `empty-checks`, `module-headers`, `native-arrays` | the same | the same (`IdiomRules.check.ts`) |
| `dual`, `fn-return`, `opaque-structs`, `schema-types`, `service-shape` | the same | the same, three specs for `dual`, two for `fn-return` and `schema-types` (`Shapes.check.ts`, `ShapeRules.check.ts`) |
| `hazards` | the same | the same (`Comments.check.ts`); `bun.lock` added, which it did not name |
| `decision-pointers` | every file | the code and the decision files, and each `governs:` entry must name a file that is there (`entryProblem`, `Comments.check.ts`): the entry may name any file, not only code |
| `scripts` | every file | the name of every file git would commit, and the text of each manifest and workflow (`Scripts.check.ts`) |

## Where the sets depart from report 03 or the old inputs

- **`decision-pointers` reads more than the code and the decisions.** Report 03 lists the code, the kit, the decision
  files and "the code file each decision's `governs:` names". `GovernsLine` takes any path, and `entryProblem` asks
  only that it exists, so a `governs:` entry naming a Markdown or JSON file that is then deleted would not change a
  hash of code and decisions. Every `governs:` entry today names a code file (read from the 1117 decision files'
  frontmatter); the set is widened to every file all the same. It now runs on a change of Markdown alone.
- **`scripts` can be cached.** Report 03 and step 3a listed it as reading the whole tree because "a glob hashes
  contents, not the list of names". Turbo hashes each path a glob reaches, so a new file changes the hash: measured
  below. It is cached on every file, as `keys:check` is.
- **Every `.gitignore`, not the root's alone.** A law lists files with `--exclude-standard`, so a `.gitignore` below the
  root (two are tracked) changes what it reads; the old sets named the root's only.
- **`transit`.** No old set waited for it, so a change to a library the CLI imports changed none of their hashes; that
  did not matter while they were never replayed.
- **`bun.lock`** for `hazards` (the other code laws named it already): what is installed parses the code.

## What is left out

- `.git/info/exclude`, which `--exclude-standard` reads too: it is a machine's own file, outside the tree.
- A tracked file that `.gitignore` would ignore, under a folder the sets leave out (`dist`, `.turbo` and the rest): git
  still lists it, the glob does not reach it. `tracked-ignored:check` refuses such a file.
- CI's step "The bans' ledgers against the last passing push" (`.github/workflows/ci.yml`) still names `dual`,
  `decision-pointers` and `hazards`. They read no `LEDGER_BASE`, so there turbo replays the result the step before it
  stored. The workflow is ci-plan's to change; it was not touched.
- `goals/check-selection/PLAN.md` was not changed: its owner marks the step.

## Measured

On tbk-worker, 2026-12-09, at the lane's tree, with `turbo run … --dry=json` over `scripts`, `decision-pointers`,
`hazards` and `dual` (each change undone after it):

- At rest: `scripts` and `decision-pointers` hash 8421 files each, `hazards` and `dual` 3937.
- A new file `apps/inventory/tools/foo.sh`: `scripts` and `decision-pointers` changed (8422 files); `hazards` and `dual`
  did not.
- A line added to `docs/laws.md`: `scripts` and `decision-pointers` changed; `hazards` and `dual` did not.
- A new `apps/inventory/.gitignore`: all four changed.
- A line added to a `.tsx` file of the app: all four changed.
- A line added to `@beep/schema`'s `package.json`, which no input names: `hazards` and `dual` changed with the same
  3937 files, so `transit` brings it in.

The checks are in the hand-back of the lane and the commit; what was run and what was not is said there.

## Not checked

- That each glob reaches exactly the files the law opens: read from the source, and seen only in the counts above.
- A replay in CI from the shared cache.
