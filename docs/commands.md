---
type: Reference
title: "Commands"
description: "Which runner, where commands run, every command of the three CLIs and every package.json line and what each does, the laws of bun run check, adding a dependency, a second dev server, and running with AI turned off."
---

# Commands

Written by `bun run beep docs commands --write` from the three CLIs' own `--help` (explorations/ideal-architecture/decisions/2026-12-03-help-is-the-source-of-the-commands-documentation.md) and the `package.json` files it tables. Never edit this page by hand: change a command's description or example where the command is defined, or the page's own words in `packages/tooling/tool/cli/src/commands/Docs/CommandsPage.data.ts`, then run the command. `bun run beep docs check` refuses a page that is out of date.

Moved here from `CLAUDE.md` word for word on 2026-11-26 (goals/focus-and-friction, step 4); `CLAUDE.md` keeps a line that links each section.

## Commands

**Which runner.** bun is the only package manager: run scripts with `bun run <script>`, install with `bun install`,
and one-off tools with `bunx`. Vitest, the dev server and Wrangler always run on Node, never under Bun's runtime: no `bunx --bun`, and never
`bun test`, Bun's own runner (`bun run test` runs Vitest on Node, where the sign-in, database and Worker tests pass).

**Where commands run.** The repository is a bun workspace driven by Turborepo. Root scripts (below, "The root's scripts") run
from the repository root; `check`, `check:full`, `build`, `lint` and `test` go through the check's runner, which gives
`turbo` the host's widths (how many tasks at once, and how many workers each Vitest run starts) and counts the run among
the host's check runs; turbo caches each package's task and replays it when nothing it reads has changed, from the
machine's shared cache once the machine is enrolled ([the machine's turbo cache](turbo-cache.md)). A bare
`vitest run` in a package starts 4 workers, or fewer on a small host (`vitest.shared.ts`). The app's own scripts ("`apps/inventory`'s scripts", below) run with
`bun run --cwd apps/inventory <script>`, or plain `bun run <script>` inside `apps/inventory`.

Every command of the three CLIs is reached from the root: `bun run beep <group> <command>`, `bun run beep app <group>
<command>` and `bun run beep ontology <command>`. Each CLI's section below lists its commands; `--help` on any of them
says the same, with its flags and an example.

## The root's scripts

| Script | What it does |
| --- | --- |
| `bun run beep` | `bun run beep`: The repository's own rules, as commands, each run by hand: `bun run beep laws boundaries`, `bun run beep quality ceilings`, `bun run beep vendor check`; `--help` on any of them lists its flags. `bun run check` runs them all under their root script names (`boundaries:check`, `vendor:check` and the rest). |
| `bun run build` | `bun run beep check build`: The production build (`build` in every package) through turbo and the check's runner (`bun run build`), as the root's line ran it. The runner gives turbo the host's widths and counts the run among the host's check runs. With the runner's `--continue`, a failing build no longer stops the rest: every task runs, and the failures are named at the end with their logs. The run's cache is the machine's (`bun run beep cache status` says what it does and why), and a cache token that cannot be read gives a run on the local cache, never a failure. |
| `bun run check:changed` | `bun run beep check changed`: Check the change's first stage, before every commit (`bun run check:changed`): the law partitions CI's plan allocates the change (`bun run beep ci plan`), run as `bun run beep check laws --part` runs them. Turbo replays each law while the files it reads are unchanged, and the ledger laws proven by file judge the changed files against main's ledger. The type-check, lint, tests, proofs and builds the change reaches are CI's heavy jobs'; `--stage reached` runs here as well the type-check and lint of the changed packages and their dependents and the changed packages' own tests and proofs, as the merge gate does. The change is counted from where HEAD and `origin/main` meet, or from `--base <commit>` (`bun run beep check changed --base <commit> -- <turbo flags>`). |
| `bun run check:full` | `bun run beep check run --tier full`: Run a tier of the check through turbo (its package tasks and every law), or any command with turbo's failure summary. The loop tier (`bun run check`, before every push) runs the package tasks the CLI's table gives the tier and every law, each a task of the tooling package's `turbo.json`: type-check with Effect diagnostics, lint (with the two design lints), the fast tests, the proofs of the review's model (`prove`: half a minute when they run, replayed by turbo until the model's own files or the pinned library change), and every law (the laws are listed in `docs/commands.md`). The full tier (`bun run check:full`) is `check` plus Verify's search of the whole model (`verify`: two minutes when it runs), the property that holds the model against the review region (`fold`: a minute and a half), a sample of each model's mutants (`mutants:sample`, the catalog's and the usage model's, each the sample its `mutants/mutants.json` names: under a minute), the slow tests (`*.slow.test.ts`: workerd, D1, sign-in, and the stack test, which deploys the app's own stack on Alchemy's local providers and imports `items_clean.csv` over HTTP), the one test that calls a real service on the network (`*.live.test.ts`, the task `test:live`, never replayed), the reasoner on the vocabulary (`reason`, a task of `@inventory/ontology` that is never replayed: it needs Java 17 on the machine, and fetches the pinned ROBOT jar into the user's cache folder the first time) and the production build. The model's tasks are replayed by turbo until what they read changes. The ci tier (`bun run beep check run --tier ci`) is what CI's check runs on one runner: `check:full` without the slow tests, the model's proofs, search, fold and mutants, and without the reasoner (`reason`: it needs Java and a jar no install brings, so CI runs it in the job `reason` of `ci.yml`). CI's check is jobs that start at once, allocated by its plan job from the partition table (`bun run beep ci plan`): `laws`, its root laws, `bun run beep check laws`; `parts`, the ci tier's package tasks without the catalog's screens in two halves (`bun run beep check packages`), that package's check, lint and tests, the slow tests and the data grid, and the browser journeys; the job named "Check, test and build" waits for them. CI runs the model's four in the job `model` of `ci.yml` (the proofs, the search, the fold, and the sample of mutants, the tasks of `bun run beep check proofs`, turbo's results replayed from the shared cache that merge groups and the workstation write (`goals/ci-speed`, step 9); the job named "Proofs and search of the model" waits for them), and every night with nothing replayed and every mutant (`.github/workflows/proofs-nightly.yml`; with them, 5,000 more walks over the whole model on a new seed each night (`explore`); `bun run beep check proofs --nightly` runs the same five tasks by hand with nothing replayed, with two differences: turbo starts the five at once on one machine, so the first mutants share it with the proofs, Verify's search, the fold and the walks, where the nightly runs the first three in one job and the walks and the mutants on runners of their own; and every mutant runs in one task, two at a time, with `row-open` given 50 minutes beside another mutant where the nightly runs it alone with 100: `docs/verify.md`). |
| `bun run check` | `bun run beep check run --tier loop`: Run a tier of the check through turbo (its package tasks and every law), or any command with turbo's failure summary. The loop tier (`bun run check`, before every push) runs the package tasks the CLI's table gives the tier and every law, each a task of the tooling package's `turbo.json`: type-check with Effect diagnostics, lint (with the two design lints), the fast tests, the proofs of the review's model (`prove`: half a minute when they run, replayed by turbo until the model's own files or the pinned library change), and every law (the laws are listed in `docs/commands.md`). The full tier (`bun run check:full`) is `check` plus Verify's search of the whole model (`verify`: two minutes when it runs), the property that holds the model against the review region (`fold`: a minute and a half), a sample of each model's mutants (`mutants:sample`, the catalog's and the usage model's, each the sample its `mutants/mutants.json` names: under a minute), the slow tests (`*.slow.test.ts`: workerd, D1, sign-in, and the stack test, which deploys the app's own stack on Alchemy's local providers and imports `items_clean.csv` over HTTP), the one test that calls a real service on the network (`*.live.test.ts`, the task `test:live`, never replayed), the reasoner on the vocabulary (`reason`, a task of `@inventory/ontology` that is never replayed: it needs Java 17 on the machine, and fetches the pinned ROBOT jar into the user's cache folder the first time) and the production build. The model's tasks are replayed by turbo until what they read changes. The ci tier (`bun run beep check run --tier ci`) is what CI's check runs on one runner: `check:full` without the slow tests, the model's proofs, search, fold and mutants, and without the reasoner (`reason`: it needs Java and a jar no install brings, so CI runs it in the job `reason` of `ci.yml`). CI's check is jobs that start at once, allocated by its plan job from the partition table (`bun run beep ci plan`): `laws`, its root laws, `bun run beep check laws`; `parts`, the ci tier's package tasks without the catalog's screens in two halves (`bun run beep check packages`), that package's check, lint and tests, the slow tests and the data grid, and the browser journeys; the job named "Check, test and build" waits for them. CI runs the model's four in the job `model` of `ci.yml` (the proofs, the search, the fold, and the sample of mutants, the tasks of `bun run beep check proofs`, turbo's results replayed from the shared cache that merge groups and the workstation write (`goals/ci-speed`, step 9); the job named "Proofs and search of the model" waits for them), and every night with nothing replayed and every mutant (`.github/workflows/proofs-nightly.yml`; with them, 5,000 more walks over the whole model on a new seed each night (`explore`); `bun run beep check proofs --nightly` runs the same five tasks by hand with nothing replayed, with two differences: turbo starts the five at once on one machine, so the first mutants share it with the proofs, Verify's search, the fold and the walks, where the nightly runs the first three in one job and the walks and the mutants on runners of their own; and every mutant runs in one task, two at a time, with `row-open` given 50 minutes beside another mutant where the nightly runs it alone with 100: `docs/verify.md`). |
| `bun run config-sync` | `bun run beep config-sync`: Write the configuration that follows from the workspaces: syncpack's sources and its list of the catalog's names, tsconfig references, each package's scripts, the paths that depend on a package's depth; say when a root task of `turbo.json` has no script, when an entry of the catalog that `.syncpackrc.json` pins exact is written as a range, and when `drizzle-kit` is not at `drizzle-orm`'s version or `@better-auth/drizzle-adapter` or `@better-auth/core` not at `better-auth`'s; and install when it wrote a package.json. `config-sync:check` (`--check`) only compares, `-- --dry-run` lists what would be written. |
| `bun run db:make-migrations` | `bun run beep app db make-migrations`: Generate a named migration or check that the declarations, snapshot and migrated database agree. |
| `bun run db:migrate` | `bun run beep app db migrate`: Record each re-housed migration under both its folder and its old file name, so checkouts from before and after the re-housing both run none again; apply the migrations and the seeds to the local database; and write a development secret |
| `bun run db:reset` | `bun run beep app db reset`: Delete the local database and migrate an empty one |
| `bun run dev` | `bun run beep app db migrate`: Record each re-housed migration under both its folder and its old file name, so checkouts from before and after the re-housing both run none again; apply the migrations and the seeds to the local database; and write a development secret; then `bun run --cwd apps/inventory cli/src/bin.main.ts dev local inventory` |
| `bun run format` | Runs `oxfmt` |
| `bun run lint:fix` | `bun run beep lint fix`: Repair what the lint and the import laws can repair, then format, over the files changed since `HEAD` (staged or not) and the untracked ones: the laws' safe fixes (each code file a law with a safe fix reads, fixed to its fixed point and written once; a law's fix leaves a file that law's ledger holds places for, for a person or a sweep, while the file's other laws fix it, and a file a fix could not finish is named and left as it was), then the imports law's repair (`laws imports --write`: each Effect import from its own path under its one name, and the paths of `docs/standards/imports.md`), then missedPipeableOpportunity suggestions until overlapping fixes settle, then oxlint `--fix` with each package's own config, then the `type-imports` and `sort-imports` configs, then oxfmt. With nothing changed it says so and does nothing; `--full` (`bun run lint:fix -- --full`) takes every file git knows. Every step runs even when one fails; what it cannot fix is printed and it exits 1. `--staged` is the pre-commit hook's run (`lefthook.yml`): the same fixes over the staged files whose working copy is the staged one, added to the commit; a partially staged file is named and left alone, a merge being committed is left alone, and it never fails the commit. It is beep-effect's `lint:fix` (`biome check --write` on the changed files) for oxlint and oxfmt |
| `bun run lint` | `bun run beep check lint`: Every package's lint (oxlint) and the module-cycles law through turbo and the check's runner (`bun run lint`), as the root's line ran them. The runner gives turbo the host's widths and counts the run among the host's check runs. With the runner's `--continue`, a failing task no longer stops the rest: every task runs, and the failures are named at the end with their logs. The run's cache is the machine's (`bun run beep cache status` says what it does and why), and a cache token that cannot be read gives a run on the local cache, never a failure. |
| `bun run prepare` | Runs `effect-tsgo patch --typescript --oxlint --tsrs && bun run beep conflicts install` |
| `bun run purge` | `bun run beep purge`: Remove ignored dist and dist-ssr builds, Turbo caches, installed node_modules, documentation models, generated workspace tests and the taxonomy app’s generated data. Keeps local databases, environment files outside build outputs, and bun.lock. Pass --lock to remove bun.lock too. Run bun install to restore dependencies. |
| `bun run start` | Runs `bun run --cwd apps/inventory preview` |
| `bun run test` | `bun run beep check tests`: Every test through turbo and the check's runner (`bun run test`): each package's fast tests, the models' proofs (`prove`), Verify's search (`verify`), the slow tests (`test:slow`) and the live test (`test:live`), as the root's line ran them. The runner gives turbo the host's widths (`--concurrency`, and `VITEST_MAX_WORKERS` for each task) and counts the run among the host's check runs. With the runner's `--continue`, a failing task no longer stops the rest: every task runs, and the failures are named at the end with their logs. The run's cache is the machine's (`bun run beep cache status` says what it does and why), and a cache token that cannot be read gives a run on the local cache, never a failure. The fold and the mutants are `check proofs`. |
| `bun run version-sync` | `bun run beep version-sync`: Every version and date written in more than one place equals its one source: bun, Node, Effect, the tools, Alchemy, the compatibility date. It names every place where a version or a date differs from its one source (`.bun-version`, `engines.node`, the `effect` the packages state, the app's `wrangler.jsonc` and the rest) and fails. `--write` (`-- --write` from the root line) rewrites them, `--dry-run` lists what would be written. `docs/sync-commands.md` has every source and what is left alone |

More on these lines:

- **`bun run dev`** starts the Inventory site and model Workers through Alchemy and prints the checkout's HTTPS URL. The dev command writes a sign-in secret to `apps/inventory/.dev.vars` on first run. The site opens signed in as the first test account. The Workers keep their data under `.alchemy/state` and `.alchemy/local`. Each linked worktree gets distinct Worker names so its site finds its own model. [Local development in a worktree](local-development.md)
- **`bun run --cwd apps/inventory dev`** starts the lightweight Inventory site Worker at its own HTTPS URL. Models run in memory inside the calling request. Cross-tab updates require a reload, and the Match step's live controls and the review's edits need the Alchemy stack from root `bun run dev`. The lightweight app keeps its database under `apps/inventory/.wrangler/state`.
- **`bun run build`**: The production build through turbo and the check's runner, bounded by the host's budget (`bun run beep check build`); a failing package no longer stops the rest
- **`bun run test`**: Every test: fast, the proofs, the search, slow and live (Vitest, Node), through the check's runner and bounded by the host's budget (`bun run beep check tests`); a failing task no longer stops the rest. Not the fold or the mutants: `bun run beep check proofs`
- **`bun run format`**: oxfmt, writes files: `bun run format -- <files>` for only yours, since a bare run rewrites every file. `format:check` only reports. It also holds the order of imports (IM-1) and of Tailwind class names, and in a domain's `*.rules.ts` and `*.transition.ts` a wrapped `&&` or `||` starts its line; the scripts of each `package.json` are in order by name
- **`bun run beep ontology write`**: Writes the three files under `packages/ontology/generated/` (the OWL and SKOS Turtle and the thread's graph) from the vocabulary module. They are committed: after a change to the vocabulary, run it and commit what it wrote, or `bun run check` fails and names the first line that differs. A second run changes nothing
- **`bun run db:reset`**: Deletes plain Vite's local database (`apps/inventory/.wrangler/state`) and re-applies migrations. `bun run dev`'s data is under `.alchemy/` at the root: stop it, delete `.alchemy/state` and `.alchemy/local`, start it again
- **`bun run start`** builds and serves the Inventory preview at the checkout's HTTPS URL with the production headers and compression. Set `PREVIEW_COMPRESSION=off` for the raw bytes.
- **`bun run beep app telemetry up`** starts the checkout's private collector in Docker and prints the Grafana HTTPS URL. The root Inventory dev stack picks up the collector. Run `bun run beep app telemetry down` to stop it and discard its data.
- **`bun run --cwd apps/inventory test test/server/Telemetry.test.ts`**: Site Worker OTLP tests against a stand-in collector, including all three signals' authorization, the trace rate and the background flush deadline

## The laws of `bun run check`

The laws of `bun run check`, each a row of its own and a task of the tooling package's `turbo.json`. A law with a ledger holds today's files, whose numbers only
fall, compared with the ledger at the branch's base: where it left main, or on a push the last push whose run passed
(`ledgers/<law>.json` in each package, the root's own for a file of no package), rising only once, in the change that
adds a rule to a law of several, whose `ledgers/<law>.reads.json` names the rules it counts (`docs/laws.md`, "How a
ledger rises once for a new rule").

| Law of `bun run check` | What it holds |
| --- | --- |
| `alchemy:check` | Check that the Alchemy packages kept as files match their hashes recorded in sources.json, and that the overrides, workspaces, lockfile and README agree |
| `assertions:check` | No type assertion and no `x!` is written (oxlint, .oxlintrc.assertions.jsonc), and the ban's lists only shrink, and no comment turns its rule off |
| `atom-builds:check` | No atom of a UI package's source is built outside a .atoms.ts or a .runtime.ts, and Atom.family is called only in the package whose source exports perKey (`docs/ui.md`, "State is atoms") |
| `atom-names:check` | No exported name of a UI package's .atoms.ts file ends in Atom: each is named for what it is, a keyed atom's ending in Of and a scoped one's in Scope (`docs/ui.md`, "State is atoms") |
| `block-files:check` | Every kind of block of a model is in the file its ending names (a command with its events and rejections in `.command.ts` or in the file of the aggregate or decision that decides it, an event beside the view or stream that emits it, a rejection beside the saga that fails with it), and a file with a block's ending holds only what that ending keeps, with `.command.ts` and `.external.ts` kept for a `Domain.Command` and a `Domain.ExternalSystem`, and a contract declares no block of the library outside those two endings, and nothing in them but their block and a command's events and rejections, ports and middleware included; in a UI package `src/internal/` holds `identity.ts` and nothing else, against its ledger. Every web `.state.ts` is one machine, exporting `State`, `Message`, `Intent`, `initial` and `update`, and read whole as `<Stem>State` in source and tests (its rule `state`; `docs/ui.md`); every export of a UI file is one its kind's file holds, a tagged error and a type in any (its rule `holds`; `docs/architecture.md`, "What a UI file holds") |
| `boundaries:check` | Every workspace imports only what it declares and what its family and layer allow |
| `cause-string:check` | No String(cause) or ${cause} outside a test: a cause is made text by Formatter.format (`docs/standards/errors.md`) |
| `ceilings:check` | The stage C ceilings of the packages with screens add up to at most the cap |
| `ci-partitions:check` | Every workspace's task of the full tier, each root law and the documentation laws is held exactly once by the partition table (CiPartitions.data.ts), whole or in every part, and every workspace, law and profile rule a partition names exists |
| `clones:check` | fallow dupes finds no clone group in the repository: each group is consolidated into one shared implementation, or, where a trace shows the copies must stay apart, given a reasoned duplicates.ignore entry in .fallowrc.jsonc |
| `collections:check` | Every collection is HashMap, HashSet, MutableHashMap or MutableHashSet, never the native Map or Set, as a value or as a type, in any code file |
| `comment-paths:check` | No comment names a repository path, ours or upstream: code is named in backticks or linked with `{@link}`, but in the files its ledger lists (`docs/laws.md`) |
| `component-names:check` | A .screen.tsx declares one component named for its stem; every component a .component.tsx exports starts with its stem (`docs/standards/building-screens.md`) |
| `config-sync:check` | Write the configuration that follows from the workspaces: syncpack's sources and its list of the catalog's names, tsconfig references, each package's scripts, the paths that depend on a package's depth; say when a root task of `turbo.json` has no script, when an entry of the catalog that `.syncpackrc.json` pins exact is written as a range, and when `drizzle-kit` is not at `drizzle-orm`'s version or `@better-auth/drizzle-adapter` or `@better-auth/core` not at `better-auth`'s; and install when it wrote a package.json. `config-sync:check` (`--check`) only compares, `-- --dry-run` lists what would be written. |
| `configs:check` | Type-check the root configuration files and verify Effect diagnostics across the repository |
| `conflict-markers:check` | No line of a merge conflict is left in any file git would commit, a Markdown code block excepted |
| `cycles:check` | Check for circular imports with Oxlint |
| `decision-pointers:check` | Each `decision: <slug>` line in a comment names one file of a `decisions/` folder whose `governs:` list names the file or its declaration, and every `governs:` entry resolves (`docs/laws.md`) |
| `defaults:check` | Absence, starting values and clean-ups are a schema's: no file holds more than its baseline allows of fallbacks (including an `O.match` whose `onSome` gives its value back, zero-argument synchronous onNone expression arrows returning numbers, empty strings, empty arrays, empty objects, null or undefined in contract/domain/host, and Result.getOrThrow or Effect.runSync member calls in src outside tests), absence checks (including Option/Result/Exit if or ternary guards in tests and unwrapped S.optionalKey in contract/domain/host), Option unwraps or clean-ups outside a schema. The baseline is compared with main's so its numbers only fall, unless the law itself counts more than when main's was written, which the baseline's `reads` says |
| `deprecated:check` | No deprecated API is used, in any code file git would commit outside .agents, read from every file's types (`docs/standards/deprecated-apis.md`) |
| `diagnostics:check` | No @effect-diagnostics directive turns a rule off, in any code file git would commit |
| `die:check` | No Effect.die of a string or a template: a defect is Invariant or a named tagged error |
| `direction-classes:check` | Screen layout uses logical directions |
| `doc-ledgers:check` | Checks the cached package findings of the selected documentation laws: no documentation law has a ledger, so any place found fails the check |
| `docs:check` | Check that a confirmation is a new decision naming delegated choices in `confirms`, that the frozen decision logs are unchanged and each decision file has a unique slug and says its state, that a decision `main` holds as answered changes on a branch only in a link's target, its `governs:`, a key declared by the Decision schema that `main` lacks (except the five who-chose fields and `confirms`) and the marks `bun run beep decisions supersede` writes (a branch of Markdown alone is compared too), that each entry of a decision's `supersedes:` names a decision file, whole or `#<part>`, and is answered by that decision's `superseded_by:` and the other way round, with `state: superseded` exactly where the whole is replaced, and that an open decision supersedes nothing, that a decision `main` does not hold yet says who chose it in `chose`, `asked`, `options`, `recommended` and `answer` (an open one `options` and `recommended` only) and that whatever of those fields any decision carries is in its shape, that a status cell of a `goals/*/PLAN.md` is one word (`todo`, `doing`, `done`, `dropped`) and at most one link, that a plan `main` holds changes on a branch only in its status cells and new rows (a branch of Markdown alone is not compared), that each list of `docs/laws.md` is in the order of its items' names, that every numbered rule of a standard (a heading `XX-N` in `docs/standards/`) ends with one closing line, `Check: `<command>`` naming the command that holds it (a script of the root's package.json; after `bun run beep`, a command of its help) or `Judged: <who>` naming who judges it, that every document of `docs/`, `goals/`, `explorations/` and the root `decisions/` that git would commit has frontmatter that is a YAML mapping (or no frontmatter block at all) and no link of its body outside code to a path where git holds nothing, each refusal with the file and the line (goals/documents-graph, step 2), that each of those documents holds to Open Knowledge Format 0.3 by this repository's own check, every folder a bundle: a document has frontmatter naming its `type`, an `index.md` has a section under a heading and frontmatter only at its folder's root (there `okf_version: "0.3"`, `title`, `description`, `license` and keys of our own, no key OKF gives a concept), and a `log.md` has no frontmatter and its level-two headings are days written YYYY-MM-DD, newest first, and each of the four folders has a root `index.md` declaring `okf_version: "0.3"`, that each of those documents' frontmatter decodes with the schema of its type: the `type` is one of the sixteen (Decision, History, Reference, Research, Plan, Goal, Standard, Brief, Exploration, Capture, Decisions, Index, Guide, Note, Glossary, Term), every key is one the type declares, each key it requires is there and each value has its shape (a goal's `status` active, done or dropped; an exploration's `status` active, parked, graduated or dropped and its `stage` capture, research, shape or graduated; a page's `status` draft, stable or deprecated; `generated` a writer and a time), each refusal listing what is allowed, with the file and the line, and that `goals/README.md` and `explorations/README.md` name the same words for those keys as the schemas, which are the one source of them, that every command, flag and argument of the three CLIs (`bun run beep`, `bun run beep app`, `bun run beep ontology`) has a description and every command an example, that `docs/commands.md` is current: what `bun run beep docs commands --write` writes from that help and the `package.json` lines, with every law's line running a command of a CLI, and that `docs/map.md` is what `bun run beep docs map --write` writes from the module kinds and the standards, with each kind's file to copy there and of its kind, each of its laws a command of `bun run beep laws`, and each law and each standard naming its reach (`kit`, `offered to the kit`, `offered to beep-effect` or `own`). Runs no Bash. |
| `dual:check` | Every helper that names the value it acts on takes it first and is dual, and so is every named generator of two values or more (its second ledger), but where an exception is named |
| `empty-checks:check` | Every emptiness test is a predicate of effect/Array or effect/String, never .length against zero or "" |
| `event-props:check` | Every prop named on<X> is a function, never an atom (`docs/standards/building-screens.md`) |
| `fallow-projects:check` | Every tsconfig git would commit that compiles files is named in typeAware.projects of .fallowrc.jsonc, and nothing else |
| `fast-refresh:check` | Every file of screens exports components only, so fast refresh keeps its state |
| `fn-return:check` | Every Effect.fn and Effect.fnUntraced generator states Effect.fn.Return<A, E, R>, and no function returns Effect.gen |
| `format:check` | Every file is as oxfmt writes it (oxfmt --check); nothing is written |
| `hazards:check` | Every hazard is a line `// hazard:` in a function's body, or the **Gotchas** section of a declaration's doc block, never another spelling (`docs/laws.md`) |
| `identity:check` | Checks that each declaration takes its name from its package composer |
| `imports:check` | Every Effect import comes from its module's own path under its one name (`imports:fix` repairs code) |
| `internals:check` | Each place a workspace breaks a rule of the public-surface standard, by rule, package, file and line. Owned breaks fail the check |
| `keys:check` | No key-shaped string is in any file git would commit |
| `law-inputs:check` | Every law task names the files it reads as its turbo.json inputs, or is listed by name as reading the whole tree (WholeTreeLaw) |
| `ledger-laws:check` | Run the 25 laws that compare their ledger with main (`ledger-laws:check`) on worker threads of one process, as many as the workers the runner gives the task (`RAYON_NUM_THREADS`, else four), one law at a time on each, each thread reading git's list of the files and each file's text once, and the CLI starts once. A law proven by file (`ByFileLaw`) judges only the files changed since main, against main's ledger, unless the change touches something else it reads (its ledger, the CLI's code or a workspace it imports, a manifest, an ignore file, a kit's manifest, `bun.lock`), or no base with main can be read; then it runs whole, and so does every other law. Each prints what it prints alone, then its verdict under its own task's name and how it was run; the run fails when any law fails. Never cached: main is no file turbo can hash. Each law still runs alone by its own name (`bun run beep laws readonly`). The laws that read nothing from main are not among them: each is a task of its own that turbo replays while the files it reads are unchanged. |
| `literal-aliases:check` | Every named set of words is a LiteralKit and its type, never a type alias that is a union of string literals, but in the files its ledger lists (`docs/laws.md`) |
| `literal-case:check` | Every string member of a LiteralKit, S.Literals or S.Literal, every S.tag, S.tagDefaultOmit, S.TaggedStruct, S.TaggedClass, S.TaggedError, Data.TaggedError or Data.TaggedClass tag and every S.TaggedUnion or Data.TaggedEnum key in code under apps/ and packages/, tests included, is PascalCase (an acronym as one word), or its call carries `// literal-case: <why>` on the line above it (`docs/standards/schema-first.md`, SF-12) |
| `locale-format:check` | Reader formatting goes through @beep/locale and catalogs are checked against their cases |
| `lockfile:check` | Check that `bun.lock` holds what every package.json asks for: resolve a copy of every package.json offline and fail when the lockfile bun writes differs from `bun.lock`, compared byte for byte. `--staged` is the pre-commit hook's run (`lefthook.yml`): when a package.json, `bun.lock` or `bunfig.toml` is staged it runs `bun install --lockfile-only` and adds a changed `bun.lock` to the commit; a `bun.lock` with unstaged changes of its own and a merge being committed are left alone, and it never fails the commit |
| `loggers:check` | No Logger.layer on the server that drops Logger.tracerLogger: a log line stays an event on its span |
| `logging-privacy:check` | Check log arguments and keys, Redacted openings and schema diagnostics |
| `metrics:check` | No metric made outside a .metrics.ts file, and none labelled past the allowed subset |
| `misused-spread:check` | No class instance, iterable or string is spread where the spread loses what it copies, in any code file git would commit outside .agents, the scratchpad included, read from every file's types: a class instance is copied with Struct.assign (`docs/standards/misused-spread.md`) |
| `model-inputs:check` | Every file a model, an Api, an aggregate or a decision reaches through its relative imports is an input of each task that reads it (`verify`, the mutants, `prove`), the mutants' tasks also walking from each package's `mutants/mutants.json` and every file it names, and no relative import names no file |
| `module-folders:check` | Every file of a package with module folders sits in a module its `package.json` lists, the context's own root files excepted, and every test in test/<Module>/ (`docs/architecture.md`) |
| `module-headers:check` | Every module opens with a JSDoc header closed by @packageDocumentation, and every source module has one |
| `native-arrays:check` | Every .includes, .slice, .at, .indexOf, .lastIndexOf, .sort, .reverse, .concat and Array.from is an effect/Array call: every list method the type-check's `preferEffectArray` leaves alone (`docs/standards/idioms.md`, ID-3) |
| `ontology-terms:check` | Every mark on a record is a typed helper's, where a gate reads it, and only the ontology package loads the vocabulary |
| `opaque-structs:check` | Every named struct schema is an S.Opaque class |
| `option-identity:check` | Where the defaults law (`defaults:check`) does not read (packages/tooling, `apps/inventory/cli`; never the kit's vendored components), an Option with a fallback is O.getOrElse, never O.match with an identity onSome (one whose `onSome` gives its value back), but in the files its ledger lists (`docs/laws.md`) |
| `or-die:check` | No Effect.orDie or Effect.orDieWith in code that is not a test: a failure a person can meet is typed, a defect is named at its place, with `Effect.die` and an `Invariant` (`docs/standards/errors.md`) |
| `patches:check` | Every patch to a dependency has its header and a test of its own, is for what bun.lock holds, applies, and is what is installed (`docs/patches.md`) |
| `patches:prove` | Every patch is needed: each patch's test fails when it is run beside the package with that one patch left out and the others applied (`docs/patches.md`) |
| `pattern-keys:check` | Every export key of a UI package is the pattern key of a kind its layer opens, or a named exception |
| `plural-helpers:check` | Plural words come from the catalog |
| `private-paths:check` | Check every repository file for private home paths and the scratchpad for private folders |
| `process-exits:check` | No process.exit and no write to process.exitCode, through any binding of the process (the global, globalThis.process, an import of node:process under any name, its exit imported by name, require), in any first-party code file git would commit, tests and fixtures included; the skill bundles an upstream owner holds and the kit's hashed files are not read. An expected failure carries its status on the typed failure ([Runtime.errorExitCode]) and runMain applies it (`docs/standards/no-throw.md`) |
| `promises:check` | No Promise is written: no async, await, new Promise, Promise.*, Promise type or .then chain |
| `props-types:check` | Every exported component takes its props as <Component>Props, a type declared in its own file (`docs/standards/building-screens.md`) |
| `provenance:check` | No comment carries where its rule came from (a date, a person's name, a goal's path or name, a plan step, a pull request number), but in the files its ledger lists (`docs/laws.md`) |
| `readonly:check` | Every property of an object type or an interface is readonly, but in the files listed |
| `refs:check` | Every ref is a DOM ref or a callback that stays the same across draws |
| `registry-order:check` | The scripts and turbo.json tasks of the root and of the tooling package are each in name order |
| `reporting:check` | Every error class with a 4xx httpApiStatus declares [ErrorReporter.severity]: Warn for 409 and 429, Info else |
| `runs:check` | No Effect.runFork, runPromise or runSync on the default runtime in browser code: the page's runtime runs it |
| `schema-messages:check` | Schema annotations describe values and a catalog words their issues |
| `schema-operations:check` | Use named schemas' own codecs, guards, equivalences and canonical presets |
| `schema-types:check` | Every exported schema exports its types under its own name, and no code writes typeof X.Type |
| `scopes:check` | No scope opened by hand without the guard that closes it on every exit |
| `scratch-lint:check` | Lint the scratchpad with the repository's browser and atom rules |
| `scratch-tests:check` | Run every experiment's tests, or one experiment's only |
| `scratch:check` | No install inside an experiment, a note for each, and the type-checker with the Effect diagnostics over all of them |
| `screens:check` | Every package with screens is in both lists the stylesheet is built from |
| `scripts:check` | Every runnable thing is a command on a CLI's bin.main.ts: no script file, interpreter line in a package.json or inline script in a workflow, and the root package.json keeps only the names of its closed list, each other command reached as `bun run beep <group> <command>` (`docs/standards/commands-only.md`) |
| `service-shape:check` | Every service's shape is a named XShape interface and its layers name each member |
| `silenced:check` | No comment turns a check off (a linter's disable directive, @ts-ignore, @ts-nocheck) under apps/ and packages/, tests included; the one exception is the components copied into `@inventory/ui` (`docs/laws.md`) |
| `sort-imports:check` | The names in an import's braces are sorted, case first; --fix sorts them and formats |
| `span-keys:check` | No span attribute written by hand: the span helpers take the registry's keys alone |
| `squash:check` | No Cause.squash outside a test: a cause is said through failureOf, sayCause or toastCause (`docs/standards/errors.md`) |
| `swallow:check` | No bare Effect.ignore, Effect.ignoreCause or .catch(() => {}) outside a test: each names a log level |
| `switch:check` | No switch statement is written in JavaScript, TypeScript or their JSDoc examples |
| `tags:check` | No _tag is told apart or built by hand in our own code and every test, with no file excepted |
| `test-asserts:check` | A test narrows a Result, an Exit or an Option with the assert that names the value, never assertTrue(X.isY(x)) or expect(X.isY(x)).toBe(true), but in the files its ledger lists (`docs/laws.md`) |
| `test-bodies:check` | A test body that runs a generator is Effect.fnUntraced(function* () { … }), never an arrow giving back Effect.gen(…), but in the files its ledger lists (`docs/laws.md`) |
| `throw:check` | No throw statement is written, in any code file git would commit or its doc comments' examples |
| `tracked-ignored:check` | No tracked file is one .gitignore names (`git ls-files -ci --exclude-standard` prints nothing): a generated file stays out of git, so two lanes that each write it never meet there |
| `try:check` | No try statement is written, in any code file git would commit or its doc comments' examples |
| `type-imports:check` | Every type-only import is its own import type statement, never import { type A }; --fix rewrites them and formats |
| `typed-lint:check` | The type-aware oxlint rules of .oxlintrc.typed-lint.jsonc (typescript/no-base-to-string: no value is written as [object Object]; typescript/no-useless-default-assignment: no default where the value is always there; typescript/no-implied-eval: no code run from text) find nothing, in any code file git would commit outside .agents (and, for no-implied-eval, app-map's Shapes.test.ts), the scratchpad included, read from every file's types in one run, with no rule turned off |
| `unchecked:check` | No disableChecks, a constructor's checks turned off, outside a schema's decode in code that is not a test: a value typed as a schema's class is decoded or proved (`docs/standards/schema-first.md`, SF-11) |
| `unions:check` | No discriminator (`kind`, `type`, `status`, …) compared by hand with a word, and no S.Union of structs without S.toTaggedUnion, in code that is not a test (`docs/standards/schema-first.md`, SF-6) |
| `unrun-examples:check` | Every `ts` fence of a doc block runs as a test (`docs examples`); a fence opened `ts check` (type-checked only, for one that needs a service) only in the files its ledger lists, and none opened `ts broken` (`docs/laws.md`) |
| `vendor:check` | Every vendored kit file still matches the hash recorded when it was copied |
| `version-sync` | Every version and date written in more than one place equals its one source: bun, Node, Effect, the tools, Alchemy, the compatibility date. It names every place where a version or a date differs from its one source (`.bun-version`, `engines.node`, the `effect` the packages state, the app's `wrangler.jsonc` and the rest) and fails. `--write` (`-- --write` from the root line) rewrites them, `--dry-run` lists what would be written. `docs/sync-commands.md` has every source and what is left alone |
| `waits:check` | No Effect.sleep or setTimeout in a test and no DateTime.nowUnsafe in source: time in a test is TestClock's (`docs/standards/engineering.md`, "Tests") |
| `words:check` | Every ...Words value is a table of constants in a .data.ts, and every ...Sentence function is in a .rules.ts |
| `workflow-fingerprints:check` | Every workflow file in .github/workflows has the fingerprint the pre-push plan was reviewed against (PrePushWorkflows.data.ts), and the plan names no other |

## `bun run beep`

The repository's own rules, as commands, each run by hand: `bun run beep laws boundaries`, `bun run beep quality ceilings`, `bun run beep vendor check`; `--help` on any of them lists its flags. `bun run check` runs them all under their root script names (`boundaries:check`, `vendor:check` and the rest).

| Command | What it does |
| --- | --- |
| `bun run beep agents` | The coding-agent record's own CLI (packages/tooling/tool/agent-record) from the root: capture of the enrolled repositories' Claude Code sessions into a local outbox, with a receipt for each source; every word after `agents` is handed to it: `bun run beep agents capture`, `bun run beep agents --help` for its commands. |
| `bun run beep app` | The app's own CLI (apps/inventory/cli) from the root: its database, dev server, build, telemetry and journeys; every word after `app` is handed to it: `bun run beep app db reset`, `bun run beep app --help` for its groups. |
| `bun run beep cache` | This machine's place in the shared turbo cache. A machine is enrolled once (`cache enroll`), and every checkout and worktree on it then reads and writes the cache through the repository's commands. `cache status` prints what a run here would do and why; `cache probe` stores and reads back a few bytes on the Worker. A token that cannot be read never stops a check: the run uses its local cache and says so. |
| `bun run beep changes` | What kinds of change the history holds, measured from git |
| `bun run beep check` | Run the check, a tier or a part of it, through turbo, or read how the last one ended |
| `bun run beep ci` | The workflows' steps that were inline shell or script, as commands (`goals/commands-only`, step 6), each run by its step as one line, `bun run beep ci <step>`, with the `env:` it gave the shell. Each appends to the runner's `GITHUB_OUTPUT`, `GITHUB_ENV` and `GITHUB_STEP_SUMMARY`, and prints those lines on standard output where a variable is not set, so each runs on a workstation too (a secret shows as `<redacted>`). |
| `bun run beep commits` | What a commit's message says, checked against what it changed |
| `bun run beep config-sync` | Write the configuration that follows from the workspaces: syncpack's sources and its list of the catalog's names, tsconfig references, each package's scripts, the paths that depend on a package's depth; say when a root task of `turbo.json` has no script, when an entry of the catalog that `.syncpackrc.json` pins exact is written as a range, and when `drizzle-kit` is not at `drizzle-orm`'s version or `@better-auth/drizzle-adapter` or `@better-auth/core` not at `better-auth`'s; and install when it wrote a package.json. `config-sync:check` (`--check`) only compares, `-- --dry-run` lists what would be written. |
| `bun run beep conflicts` | Where merges conflict, measured from git |
| `bun run beep create-package` | Make an empty package of an offered family (context with `--layer contract\|domain\|host\|web`, drivers, foundation with `--kind browser\|modeling\|primitive\|testing\|typing`, tooling, ui-system with `--layer review\|library`; a context's web layer and a review package also take `--module <Module>`, their first module, listed in `beep.modules` with its data file `src/<Module>/<Module>.data.ts` and the first test in `test/<Module>/`, and no other package takes it): the files its siblings have, its place in the root's workspaces, fallow's projects (`.fallowrc.jsonc`) and, with screens, the app's two lists, then the formatter, `config-sync` and the install, and the steps left to a person. `--dry-run` says it all and writes nothing; a refused run writes nothing. `docs/standards/new-packages.md` |
| `bun run beep decisions` | Decisions as one file each, and the logs frozen before them |
| `bun run beep deps` | The dependencies of every package |
| `bun run beep docs` | The repository's documents |
| `bun run beep goals` | Goals as main holds them: whether one is complete |
| `bun run beep guard` | Ends a child of a check or a push whose own process was killed outright, and has that process end it when the bun run that launched the process was. Started by the CLI beside each such child; not for typing. |
| `bun run beep hook` | The checks Claude Code's hooks run around a tool call, as commands |
| `bun run beep i18n` | The inventory application's message catalogs |
| `bun run beep infra` | What is deployed: the owner's setup before a first deploy, the guard on a plan, a dump of a stage's database, and the Dev stack run locally |
| `bun run beep laws` | The repository's rules over its own source |
| `bun run beep leftovers` | List the dev stacks, the worktrees merged into origin/main and the turbo run records older than a week, and remove on request only what a dead process of this repository's own commands left, merged, clean and unused worktrees named one by one, and run records older than a week. Another session's work may be in use, so it is only listed. The pre-push hook's own leftovers are `ci leftovers`'s. |
| `bun run beep lint` | The lint's fixers |
| `bun run beep mutants` | Run a domain package's mutants, from its `mutants/mutants.json`, each one change to its source in a copy, against its proof and the stories: `--all`, `--sample`, `--list` (nothing run), `--only <keys>`, `--except <keys>`, `--jobs <n>`, `--keep`, and the flags below. Inside a domain package, its `mutants` and `mutants:sample` scripts run `beep-cli mutants . --all` and `--sample` (`packages/catalog/domain/mutants/README.md` says how a run works) |
| `bun run beep map` | Run the app mapping tools with a target file. |
| `bun run beep ontology` | The ontology's own CLI (packages/ontology) from the root: writing and reasoning over the vocabulary; every word after `ontology` is handed to it: `bun run beep ontology write`, `bun run beep ontology --help` for its commands. |
| `bun run beep patches` | The repository's patches to its dependencies |
| `bun run beep pr` | Pull requests with a provenance footer naming the session that owns them |
| `bun run beep purge` | Remove ignored dist and dist-ssr builds, Turbo caches, installed node_modules, documentation models, generated workspace tests and the taxonomy app’s generated data. Keeps local databases, environment files outside build outputs, and bun.lock. Pass --lock to remove bun.lock too. Run bun install to restore dependencies. |
| `bun run beep push` | Push the current feature branch to origin under the same name, set upstream, and verify its remote commit. |
| `bun run beep quality` | What a package's strictness is measured against |
| `bun run beep quickbooks-online` | Offline generation, coverage reconciliation and drift checks for @beep/quickbooks-online from pinned Intuit Accounting API v3 inputs. |
| `bun run beep release` | Releases: cut one, and check the tag a production deploy starts from |
| `bun run beep schema-idioms` | The generated effect/Schema index and advisory schema field hints: `index` summarizes the index of installed Effect schemas, `index --write` regenerates it, and `index --check` checks for drift. `lookup <topic>` prints a slice (string, number, bigint, date, other, collections, constructors, getters). `hint <file>` gives advisory hints for TypeScript schema fields whose names suggest a richer value |
| `bun run beep effect-idioms` | The generated index of installed Effect modules grouped by need: `index` summarizes installed Effect modules by need, `index --write` regenerates the index, and `index --check` checks for drift. `lookup <need>` prints one slice, and an unknown need lists the 22 choices |
| `bun run beep scratch` | The scratchpad: experiments tried against the repository's packages, apart from every check |
| `bun run beep secrets` | Write secrets directly to 1Password and print their receipts. |
| `bun run beep scripts` | The root scripts that go, and the commands that take their place |
| `bun run beep vendor` | The kit packages vendored from beep-effect, and the Alchemy packages kept as files |
| `bun run beep version-sync` | Every version and date written in more than one place equals its one source: bun, Node, Effect, the tools, Alchemy, the compatibility date. It names every place where a version or a date differs from its one source (`.bun-version`, `engines.node`, the `effect` the packages state, the app's `wrangler.jsonc` and the rest) and fails. `--write` (`-- --write` from the root line) rewrites them, `--dry-run` lists what would be written. `docs/sync-commands.md` has every source and what is left alone |

### `bun run beep cache`

This machine's place in the shared turbo cache. A machine is enrolled once (`cache enroll`), and every checkout and worktree on it then reads and writes the cache through the repository's commands. `cache status` prints what a run here would do and why; `cache probe` stores and reads back a few bytes on the Worker. A token that cannot be read never stops a check: the run uses its local cache and says so.

| Command | What it does |
| --- | --- |
| `bun run beep cache enroll` | Write this machine's enrollment in the shared turbo cache to `$XDG_CONFIG_HOME/beep/inventory-import/turbo-cache.json` (`~/.config/...` when that variable is unset), mode 0600: the Worker's address, the team, the principal and the token's 1Password reference. Every checkout and worktree on the machine then reads and writes the cache with no step of its own; a checkout's own `.env` with all of `TURBO_API`, `TURBO_TEAM` and `TURBO_TOKEN` still wins. It refuses a token that is not an `op://` reference, reads the token with `op read`, and asks the Worker `GET /v8/artifacts/status` with it; anything but 200 is refused with the status, and then nothing is written. The token itself is never written or printed. |
| `bun run beep cache status` | Print, without the token: this machine's file and what it holds (the token's reference may be printed; it is not a secret), whether this checkout's environment overrides it, Node and Bun against `.tool-versions` and `.bun-version`, whether the token can be read, and the line a check run here prints: remote read and write, remote read only (a runtime off its pin publishes nothing), or local only and why. It exits 0 whatever it finds. |
| `bun run beep cache probe` | Prove this machine's read and write with the settings a run here would use: `PUT /v8/artifacts/<hash>` of a few bytes under a hash of its own (64 hexadecimal digits from a random value, which no task's hash can be), then `GET` of the same address, comparing the bytes. Each step's status is printed; a token that only reads is refused the upload with `403 read_only`, said as "reads, cannot write". A plan that only reads (off the pins, or a caller's mode that reads) publishes nothing here either: the write is skipped with why, and the read asks for an address nothing was stored under, where 404 means the token may read. It exits non-zero when the read fails, when the plan writes and the write is refused, and when the plan uses no remote cache. |

### `bun run beep changes`

What kinds of change the history holds, measured from git

| Command | What it does |
| --- | --- |
| `bun run beep changes census` | Read every commit reachable from `origin/main` (or `--at <rev>`, at most `--limit` of the newest), merges left out, with the paths it changed, and count: each path class (decision, packet, agent guidance, generated, docs, scratchpad, CI, dependency, configuration, migration, test, screen, schema, tooling, source, other) by the commits that touch it and those that touch it alone; how many classes a commit touches; the class sets each declared type comes with; the `docs` commits that touch code; and how often a declared scope names a workspace or packet the commit touched (explorations/change-taxonomy, research 04). Writes nothing. |

### `bun run beep check`

Run the check, a tier or a part of it, through turbo, or read how the last one ended

| Command | What it does |
| --- | --- |
| `bun run beep check summary` | Say how turbo's last check ended, each failed task with its log, without running another |
| `bun run beep check run` | Run a tier of the check through turbo (its package tasks and every law), or any command with turbo's failure summary. The loop tier (`bun run check`, before every push) runs the package tasks the CLI's table gives the tier and every law, each a task of the tooling package's `turbo.json`: type-check with Effect diagnostics, lint (with the two design lints), the fast tests, the proofs of the review's model (`prove`: half a minute when they run, replayed by turbo until the model's own files or the pinned library change), and every law (the laws are listed in `docs/commands.md`). The full tier (`bun run check:full`) is `check` plus Verify's search of the whole model (`verify`: two minutes when it runs), the property that holds the model against the review region (`fold`: a minute and a half), a sample of each model's mutants (`mutants:sample`, the catalog's and the usage model's, each the sample its `mutants/mutants.json` names: under a minute), the slow tests (`*.slow.test.ts`: workerd, D1, sign-in, and the stack test, which deploys the app's own stack on Alchemy's local providers and imports `items_clean.csv` over HTTP), the one test that calls a real service on the network (`*.live.test.ts`, the task `test:live`, never replayed), the reasoner on the vocabulary (`reason`, a task of `@inventory/ontology` that is never replayed: it needs Java 17 on the machine, and fetches the pinned ROBOT jar into the user's cache folder the first time) and the production build. The model's tasks are replayed by turbo until what they read changes. The ci tier (`bun run beep check run --tier ci`) is what CI's check runs on one runner: `check:full` without the slow tests, the model's proofs, search, fold and mutants, and without the reasoner (`reason`: it needs Java and a jar no install brings, so CI runs it in the job `reason` of `ci.yml`). CI's check is jobs that start at once, allocated by its plan job from the partition table (`bun run beep ci plan`): `laws`, its root laws, `bun run beep check laws`; `parts`, the ci tier's package tasks without the catalog's screens in two halves (`bun run beep check packages`), that package's check, lint and tests, the slow tests and the data grid, and the browser journeys; the job named "Check, test and build" waits for them. CI runs the model's four in the job `model` of `ci.yml` (the proofs, the search, the fold, and the sample of mutants, the tasks of `bun run beep check proofs`, turbo's results replayed from the shared cache that merge groups and the workstation write (`goals/ci-speed`, step 9); the job named "Proofs and search of the model" waits for them), and every night with nothing replayed and every mutant (`.github/workflows/proofs-nightly.yml`; with them, 5,000 more walks over the whole model on a new seed each night (`explore`); `bun run beep check proofs --nightly` runs the same five tasks by hand with nothing replayed, with two differences: turbo starts the five at once on one machine, so the first mutants share it with the proofs, Verify's search, the fold and the walks, where the nightly runs the first three in one job and the walks and the mutants on runners of their own; and every mutant runs in one task, two at a time, with `row-open` given 50 minutes beside another mutant where the nightly runs it alone with 100: `docs/verify.md`). |
| `bun run beep check changed` | Check the change's first stage, before every commit (`bun run check:changed`): the law partitions CI's plan allocates the change (`bun run beep ci plan`), run as `bun run beep check laws --part` runs them. Turbo replays each law while the files it reads are unchanged, and the ledger laws proven by file judge the changed files against main's ledger. The type-check, lint, tests, proofs and builds the change reaches are CI's heavy jobs'; `--stage reached` runs here as well the type-check and lint of the changed packages and their dependents and the changed packages' own tests and proofs, as the merge gate does. The change is counted from where HEAD and `origin/main` meet, or from `--base <commit>` (`bun run beep check changed --base <commit> -- <turbo flags>`). |
| `bun run beep check affects` | Say whether the change since a commit reaches the named workspaces, ending with run=true or run=false |
| `bun run beep check profile` | Say whether the change since a commit is documents only and whether it reaches what a CI job runs: what CI asks before a job's work on a pull request (`goals/change-classification`). The jobs are `rest`, `web`, `slow`, `prove`, `verify`, `fold`, `reason`, `two-reviewers`, `preview` and `fallow`. It prints one sentence naming the first file that decided it, then `documents=true` or `false`, then `run=true` or `false`. A change it cannot read, a change to the install, to a workflow or to its own rule files, and a file it does not know all run the job. Every workspace's manifest runs every job, and `bun.lock` is a change to the workspaces whose resolved packages it changed, or to every job when that cannot be told. |
| `bun run beep check replay` | Classify every commit of the merged pull requests (the latest ones with --last) with the change profile of the code it runs from, and set it beside how each CI job ended on it: for each job, how many runs the profile would have skipped and which of those were red. Each commit is placed with the workspaces it and its base held, read from git as one graph, and today's turbo inputs. One request to GitHub for each commit, about nine for each pull request, against the 5,000 an hour the tools share; run it from the branch that holds a rule before that rule skips anything. |
| `bun run beep check laws` | Run every law of bun run check through turbo, and no package task: what CI's `laws` job runs on every change, documents included. With --shard, one half of them; with --part <partition>, repeated, only the laws the partition table gives those partitions, as one runner of CI's laws job runs them. |
| `bun run beep check ledger-laws` | Run the 25 laws that compare their ledger with main (`ledger-laws:check`) on worker threads of one process, as many as the workers the runner gives the task (`RAYON_NUM_THREADS`, else four), one law at a time on each, each thread reading git's list of the files and each file's text once, and the CLI starts once. A law proven by file (`ByFileLaw`) judges only the files changed since main, against main's ledger, unless the change touches something else it reads (its ledger, the CLI's code or a workspace it imports, a manifest, an ignore file, a kit's manifest, `bun.lock`), or no base with main can be read; then it runs whole, and so does every other law. Each prints what it prints alone, then its verdict under its own task's name and how it was run; the run fails when any law fails. Never cached: main is no file turbo can hash. Each law still runs alone by its own name (`bun run beep laws readonly`). The laws that read nothing from main are not among them: each is a task of its own that turbo replays while the files it reads are unchanged. |
| `bun run beep check by-file` | The both-ways comparison a law passes before it is run by file: each of the latest merges of pull requests into main is checked out in a tree of its own (`.scratch/by-file/tree`, taken off at the end), and today's CLI runs `check ledger-laws` there twice, whole and by file, against the merge's first parent as main (`LEDGER_BASE`). One line a merge says how many laws ran by file and any verdict that differs; then each law's count. With `--write` the counts are kept in `packages/tooling/tool/cli/by-file-comparisons.json`, which the CLI's test holds `ByFileLaw` to: a law joins it on the latest 50 merges, run by file at least once where main passed it before the merge and with no verdict that differs there; a difference where main already failed the law is kept and does not count. Heavy: two runs of the laws for each merge, about four hours for 50 on the workstation guest. |
| `bun run beep check packages` | Run the package tasks of `bun run beep check run --tier ci` through turbo, and no root law: what CI's two package-check partitions run, without the catalog's screens. With `check laws` it is the whole of `check:ci` (`test/CheckPackages.test.ts`). |
| `bun run beep check types` | Type-check every package through turbo, and nothing else: each package's `check` task (tsrs with the Effect diagnostics), replayed until what it reads changes. |
| `bun run beep check proofs` | The models' proofs, Verify's search, the fold and a sample of each model's mutants through turbo, replayed until what they read changes; with `--nightly`, also the walks over the whole model (`explore`) and every mutant, with nothing replayed (`docs/verify.md`). |
| `bun run beep check tests` | Every test through turbo and the check's runner (`bun run test`): each package's fast tests, the models' proofs (`prove`), Verify's search (`verify`), the slow tests (`test:slow`) and the live test (`test:live`), as the root's line ran them. The runner gives turbo the host's widths (`--concurrency`, and `VITEST_MAX_WORKERS` for each task) and counts the run among the host's check runs. With the runner's `--continue`, a failing task no longer stops the rest: every task runs, and the failures are named at the end with their logs. The run's cache is the machine's (`bun run beep cache status` says what it does and why), and a cache token that cannot be read gives a run on the local cache, never a failure. The fold and the mutants are `check proofs`. |
| `bun run beep check lint` | Every package's lint (oxlint) and the module-cycles law through turbo and the check's runner (`bun run lint`), as the root's line ran them. The runner gives turbo the host's widths and counts the run among the host's check runs. With the runner's `--continue`, a failing task no longer stops the rest: every task runs, and the failures are named at the end with their logs. The run's cache is the machine's (`bun run beep cache status` says what it does and why), and a cache token that cannot be read gives a run on the local cache, never a failure. |
| `bun run beep check build` | The production build (`build` in every package) through turbo and the check's runner (`bun run build`), as the root's line ran it. The runner gives turbo the host's widths and counts the run among the host's check runs. With the runner's `--continue`, a failing build no longer stops the rest: every task runs, and the failures are named at the end with their logs. The run's cache is the machine's (`bun run beep cache status` says what it does and why), and a cache token that cannot be read gives a run on the local cache, never a failure. |
| `bun run beep check history` | List the check runs this host recorded, newest first: when each started, what ran, in which worktree and commit, its time on the clock, the CPU seconds of its process and every descendant it reaped, the most memory the tree held at one sample, taken every 2 s, so a peak between two is missed (private, the number to use, and resident, an upper bound), how many paths its change covered and whether they were documents only, the tasks turbo ran and replayed, the widths and where each came from, the most other check runs the host's budget counted beside it (not the checks a push runs, whose HOME is the clone's), how many recorded runs overlapped it, pushes included, the least memory the host had available, and how it ended. Every `bun run check`, `check:changed`, `check run`, `check laws`, `check packages`, `check types`, `check proofs`, `check tests`, `check lint`, `check build` (`bun run test`, `lint` and `build`), `ci preflight` and pre-push hook (the push and each of its steps), on a workstation or on GitHub's runner, writes a record to `~/.cache/beep/check-records/<host>.ndjson` (under `XDG_CACHE_HOME` when it is set); `BEEP_CHECK_RECORD=0` turns it off and `BEEP_CHECK_LABEL` labels the runs. A number not measured says "not measured" and why. A run with no end is "going" while its process (its pid with its start time) lives, and "unended" once it is gone. The last line counts the lines that could not be read. |
| `bun run beep check baseline` | Run one case of the check-footprint baseline `--runs` times, one after another, each recorded under a label (`baseline-<today>` unless `--label` names one), then print the label's summary as `check history --label <label> --summary` does. The cases: `warm` (`bun run check`, after one warm-up run), `changed-one-file` (`bun run check:changed` after a comment line is appended to one file of a package nothing depends on, the file's bytes put back after each run, an interrupted one too), `push-code` and `push-document` (`ci preflight --stage first <ref>`, the hook's own work with no push), and `types`, `promises` and `tests` (one task of the tooling package through `check run`). `--at-once <k>` starts k copies of each run at once, a check case in as many clean worktrees (`--worktrees a,b,...`), a push case all from this worktree, since each preflight clones its own. It refuses, in one sentence and before starting anything, a push case without `--ref`, a worktree with changes, the one-file case off `origin/main`, and more copies than worktrees. `--runs` has no default, so a long baseline never starts by accident; `--dry` prints each run it would start and how long they would take, from this host's records of the case or the plan's estimate. |

### `bun run beep ci`

The workflows' steps that were inline shell or script, as commands (`goals/commands-only`, step 6), each run by its step as one line, `bun run beep ci <step>`, with the `env:` it gave the shell. Each appends to the runner's `GITHUB_OUTPUT`, `GITHUB_ENV` and `GITHUB_STEP_SUMMARY`, and prints those lines on standard output where a variable is not set, so each runs on a workstation too (a secret shows as `<redacted>`).

| Command | What it does |
| --- | --- |
| `bun run beep ci ledger-base` | `ci.yml`, job `laws`, on a push: the base the bans' ledgers are compared with, as the step's `ledger_base`. On main, try recent passing pushes and then the push's `BEFORE`. On release branches, try the last passing push. Take the first candidate that holds every ledger and is an ancestor of HEAD, or an earlier merge base that holds them. HEAD itself cannot be the base. If no candidate works, the laws take their own base. A failed `gh` lookup emits a warning. |
| `bun run beep ci mask-deploy-emails` | Registers the emails in PREVIEW_ACCESS and SIGN_UP as masks in the Actions deploy job. |
| `bun run beep ci not-held` | Reads the pull request number from GITHUB_REF, including main's merge queue refs, and checks its current GitHub labels in GITHUB_REPOSITORY. Fails if the pull request has the hold label or its labels cannot be verified. |
| `bun run beep ci tested-main` | `ci.yml`, job `plan`, on a pull request: the `main` the run merged the head with, the checkout's first parent (`HEAD^1`), as the step's `main`; the next step's name, "The main this run tested, <sha>", is where the merge gate, `pr merge`, reads it. A checkout with no first parent stops the job. |
| `bun run beep ci shared-cache` | `ci.yml`, three jobs (`laws`, `parts`, `model`): turbo's shared cache from `API`, `TEAM`, `TOKEN` and `MODE`, written as `TURBO_API`, `TURBO_TEAM`, `TURBO_TOKEN` and `TURBO_CACHE` for the job's later steps, or the sentence that turbo keeps its local cache when one is empty. |
| `bun run beep ci robot-pin` | `ci.yml`, job `reason`: reads the reasoner's pin, `packages/ontology/robot.lock.json`, with a schema of its own, refuses a `release`, `sha256` or `javaMajor` that is not plain letters, digits and dots, and writes `XDG_CACHE_HOME` for the job and `java`, `sha256` and `folder` as the step's outputs, for the steps that set up Java and keep the jar. |
| `bun run beep ci staging-turn` | Staging's guard (`deploy.yml`, job `staging`): `deploy=true` when the commit is the head of main's last passing push run (`gh run list`, `GH_TOKEN`) or newer than it, `deploy=false` with a sentence when that head is a newer commit, whose own run deploys it. Main is fetched by name to compare the two. Exit 1 when GitHub lists no passing run, when `gh` or the fetch fails, or when neither commit's history holds the other. |
| `bun run beep ci release-head` | Production's guard (`deploy.yml`, job `production`), after the approval: exit 0 only while the commit is still the head of its release branch on origin and still carries its tag, exit 1 with a sentence otherwise, or when git cannot say. |
| `bun run beep ci reference` | `reference.yml`, after CI's push run of `main` passed: moves the reference point, the branch `reference` (`docs/reference.md`), forward to the commit, never back, by a push never forced; makes it the first time; leaves it where it is when it already holds the commit (an older run that passed second); exit 1 when `main`'s history does not hold the commit, when the branch was moved off `main`'s history, or when git refuses the push. |
| `bun run beep ci security` | `ci.yml`, job `audit`: fallow's security candidates on the lines changed since a commit (`fallow security --changed-since <base>`), as a Markdown table in the run's summary and, with a pull request, in its sticky comment (the one that starts `<!-- fallow-security -->`, edited, or added). Advisory: a finding never fails it. |
| `bun run beep ci fallow-tests` | Fails when an introduced test function exceeds a cyclomatic or cognitive limit in the native Fallow audit report. Lists each blocking function with its measured scores and limits. |
| `bun run beep ci similar-code` | `ci.yml`, job `similar-code-review`: reads one or more discovery files, one for each shard of the scan; warns, without failing, when a discovery's completion is partial (fallow fixes its run limits), naming each unfinished phase and the work it skipped; and runs `fallow similar-code review --require-verdict-for-each-candidate` on each against .fallow-similar-code-verdicts.json, failing on each candidate with no verdict, printing its id, review key, score and both functions, and how to record a verdict. fallow refuses a verdict for a candidate a discovery does not list, so each discovery is reviewed against the verdicts that name one of its candidates, written beside it as `<file>.verdicts.json`. |
| `bun run beep ci nightly-failed` | `proofs-nightly.yml`, each job after a failure: comments `<sentence>: <the run's address>` on the open issue labelled `proofs-nightly`, or opens "The nightly proofs failed" with it, through `gh api` (`GH_TOKEN`). The address is built from `GITHUB_SERVER_URL`, `GITHUB_REPOSITORY` and `GITHUB_RUN_ID`, which the runner sets; one unset is a failure that names it. |
| `bun run beep ci night-red` | `ci.yml`, after a red nightly run of everything on main (`schedule`, or `workflow_dispatch` when asked for again): names the run's red jobs, read from GitHub (`GITHUB_RUN_ID`), and the pull requests merged since the last green night (the commit of `ci.yml`'s last passing `schedule` or `workflow_dispatch` run on main, and the merges after it in git's first-parent history, which needs the whole history checked out), and comments it on the open issue labelled `main-nightly`, or opens "The nightly run of everything on main is red" with it, through `gh` (`GH_TOKEN`). A red night is main red: the merge gate (`pr merge`) reads the same run and refuses until it is mended. The run's address is built from `GITHUB_SERVER_URL`, `GITHUB_REPOSITORY` and `GITHUB_RUN_ID`; one unset is a failure that names it. |
| `bun run beep ci pre-push` | Called by Lefthook with Git's pre-push arguments and standard input. Checks the prospective merge of every pushed feature-branch commit with freshly fetched main, in clones in one lease folder on disk (`~/.cache/beep/pre-push/<repository>/<lease>`, never on a tmpfs); its steps' TMPDIR is a short folder of the lease's own, `~/.cache/beep/t/<nonce>`, so a socket bound under it fits a Unix socket's path. It first removes the leases whose process is gone, and its own lease is removed when it ends. |
| `bun run beep ci preflight` | Run the offline checks CI selects for the change in a clone in its lease folder on disk, to diagnose a failed run; with `--stage first`, only the plan's first stage, the laws, which is what the pre-push hook runs. Prints the leases it removed, its lease, the tested commit, base, tree, job selections, steps that require Actions or Cloudflare, how many tasks each step and the whole check replayed from the workstation's shared turbo cache, which it reads and never writes, and how many minutes it took. |
| `bun run beep ci leftovers` | Lists the publication check's leases in `~/.cache/beep/pre-push/<repository>/` and under `refs/beep/pre-push/` (LIVE, DEAD, or DOUBT when the owner cannot be proved gone), names that are no lease (STRAY, never removed), the steps' TMPDIR folders in `~/.cache/beep/t/` that no lease of this repository holds (TEMP, with the lease their `.beep-lease` names, size and age; a running push of another repository shows there as LIVE), and the hook's old unmarked leftovers: `beep-pre-push-*`, `beep-base-*` and `beep-baseline-*` folders in TMPDIR, /tmp and each `--legacy-in` folder, with size and age, and `refs/beep/pre-push/beep-base-*` refs. Exits 0 whenever git can read the repository, a lease folder on a tmpfs included. With `--remove` it runs the sweep a push runs at its start, which also removes a TEMP folder whose `.beep-lease` names a lease of its own name whose owner is proved gone, then removes the old folders and refs that prove they are this repository's hook's, that no process has open, while no other pre-push hook (`pr ready` included) runs, and in which nothing was touched for two hours. Nothing is deleted without the flag, and nothing is removed where /proc or its processes cannot be read or from inside a PID namespace of its own. |
| `bun run beep ci census` | Reads the completed runs of `ci.yml` made in a window (the last seven days by default) through `gh api`, halving a window whose listing reaches GitHub's 1,000 until each half fits, and the jobs of each run, four `gh` calls at a time. First reads the account's core quota (`gh api rate_limit`, which costs no call of it), counts the window's runs with one call and refuses, listing nothing, a window whose listing alone would take more than the census may make; then refuses, exiting non-zero, a census whose calls (the listing's pages and one for each run not in the cache) would take more than half of what remains; `--budget <calls>` replaces the half, reads the oldest runs not in the cache that fit, and leaves the rest for the next census, printing no table until every run is read. The jobs of an attempt of a completed run are kept, whatever they say, in `~/.cache/beep/ci-census/<owner>/<name>/` (under `XDG_CACHE_HOME` when it is set), so a second census of the same window makes only its listing calls. Counts first attempts only (`run_attempt` 1) and says how many reruns and runs of other events it left out. Prints: for each event (pull_request, merge_group, push), its runs and how many concluded success, failure and cancelled; on its own line, how many push runs to main failed, naming a window in which main was red; for each event and each required name ("Check, test and build", "Proofs and search of the model"), the time from the run being made to the name's answer at p50 and p95; for each event and job, its runs, the wait for a runner (started less made) and the work (completed less started) at p50 and p95, a cancelled or skipped job left out of both and counted apart. Times in seconds, percentiles by nearest rank. Ends with a line on the calls made to GitHub, the runs read from the cache and the quota left (on standard error with `--json`). Reads only; writes nothing to GitHub. |
| `bun run beep ci census-pulls` | Reads every completed run of `ci.yml` made in a window (the last seven days by default), every event, each run once at the latest attempt the listing shows, and the jobs of each, through `ci census`'s guarded read; the attempts before each run's latest are counted apart, not read. First reads the account's core quota (`gh api rate_limit`, which costs no call of it) and refuses, exiting non-zero, a census whose calls (the listing's pages and one for each run not in the cache) would take more than half of what remains; `--budget <calls>` replaces the half, reads the oldest runs not in the cache that fit, and leaves the rest for the next census, reading no pull request and printing no table until every run is read. The jobs of an attempt of a completed run are kept in `~/.cache/beep/ci-census/<owner>/<name>/` (under `XDG_CACHE_HOME` when it is set), the cache `ci census` keeps, so a second read of the same window makes only its listing calls. Once every run is read, reads the pull requests updated since the window began through GitHub's GraphQL API, with their file paths. A job's billed minutes are its length rounded up to a whole minute, as GitHub counts a job, when it started and ended and was not skipped (a cancelled job that started counts); a merged pull request is one whose merge is in the window. Prints, for each event (pull_request, merge_group, push, other) and in all: runs, runs cancelled, billed job-minutes and those inside cancelled runs, and each over the pull requests merged: a ratio over the window, every run whether its pull request merged or not. Prints the time from a push to both required gates ("Check, test and build", "Proofs and search of the model"): over first attempts of pull_request runs, from the run being made to the later end of the two, at p50 and p90 by nearest rank, over the runs both answered (success or failure) and over those both passed, for each class of change and in all. A run belongs to the pull request of its branch whose life holds the run's making; its class is code when any of the pull request's paths is not a document, documents when every path is one and the list is whole, and unread otherwise or when no one pull request matches. Times in seconds. Ends with a line on the calls made to GitHub's REST API, the runs read from the cache and the quota left (on standard error with `--json`). Reads only; writes nothing to GitHub. |
| `bun run beep ci plan` | Reads the run's event from GITHUB_EVENT_NAME (a pull request where none is set) and, on a pull request, the change since the base, as `check profile` reads it. A pull request allocates each partition its change reaches by the partition's profile rule, the root laws on every change; a merge group and a push allocate every partition. Prints each allocated partition with its job's name, required name, weight and reason, and each left out with its reason. With --github, writes to GITHUB_OUTPUT, or prints where it is not set: `jobs` (the jobs of ci.yml the plan gives work, as JSON), one matrix for each job, `laws`, `parts`, `model` and `reason` (a `strategy.matrix` whose rows are the job's allocated partitions packed onto runners by weight up to eight minutes, a partition with a recorded reason to run alone on a runner of its own, each row with its partitions, name, timeout and artifact), `check` and `proofs` (the partitions each required name waits for), `check_skipped` and `proofs_skipped` (what the plan left out of each, in words) and `plan` (the whole plan, as JSON). With --verify <partition>, repeated for each partition a runner runs, derives the plan again from the same event and change and compares it with the plan in PLAN (the plan derived here where PLAN is not set): fails, with a sentence for each, when that plan does not hold a partition or leaves out a partition with work. `ci.yml`'s plan job runs it with --github, and each allocated job with --verify before its work. |
| `bun run beep ci relevance` | Reads the pull requests merged in a window (the last seven days by default) with their paths through GitHub's GraphQL API, then the runs of `ci.yml` that belong to each: its own pull_request runs (its branch, made in its life, as `ci census-pulls` matches them), its merge groups' runs (the queue's branch names it) and the push its merge made (the first push run on main from a minute before the merge to fifteen after). Their jobs come through `ci census`'s guarded read: its quota check, its cache in `~/.cache/beep/ci-census/` and `--budget`. A job's billed minutes are its length rounded up to a whole minute, as `ci census-pulls` counts them; a cancelled run's count, and are shown apart. The planning job's minutes are billed and never irrelevant, and are shown apart. A job is reached when the plan (`ci plan`'s partition rules, asked as for a pull request with its paths and the checkout's workspaces) allocates a partition its name holds; a job it leaves out is irrelevant whole, cause "job not reached". Inside a reached job the tasks come from turbo's kept times, the `turbo-runs-*` artifacts each job uploads (`.turbo/runs/*.json`), downloaded with `gh run download` and kept in `~/.cache/beep/ci-relevance/`: a task is reached when a changed path is among the files turbo hashed for it, or a task it waits for is reached; a law listed as reading the whole tree counts as reached and is printed in a column of its own; a task turbo replayed is not counted against the change. Any other task that ran is irrelevant, cause "forced run" when its turbo run was given `--force`, "inputs wider than the change" when the change reached it only through what every task hashes (turbo's global inputs, the lockfile), and "no cache result" otherwise. A job's minutes are shared among its tasks by their share of the time its tasks ran, the tasks running at one moment sharing it equally; the job's time outside its tasks is shared the same way. Prints one row for each merged pull request (its class, its files, its billed minutes by event, the minutes in jobs and tasks it did not reach, the whole-tree column and its share irrelevant), the irrelevant minutes by cause, the window's share against the 10% line, and the documents-only changes' billed minutes at the median and p90 against the 5-minute line. Cost: a first read costs about 30 calls of the core quota for each merged pull request, about 5 for its runs' jobs and the rest for the kept times of its reached jobs (one call to list a run's artifacts and one for each downloaded); on 2026-12-09, 53 merged pull requests cost 1,629 calls. A week of a hundred merged pull requests is therefore about 3,000 calls, and of three hundred about 9,000, against the 5,000 an hour every agent of the account shares: the report refuses to take more than half of what remains unless `--budget` is given, which reads the oldest runs that fit, keeps them, and leaves the rest for the next read, so a week is read over two or more hours. A second read of the same window costs only the listing's few calls. Then the local section: this host's check runs that started in the window, read from its check record (`check history`'s file and archives) and the turbo summaries each run's worktree kept in `.turbo/runs`, those written while it ran. A run's task time is the minutes its turbo tasks ran, the tasks running at one moment sharing it equally; time outside turbo's tasks is not counted. Its tasks are judged by the same rules as a reached job's, against the paths its record kept (a push's step takes its push's): only a run whose record kept every path of its change is judged; a run over the whole tree (`bun run check`, `check laws` and the like) keeps the branch's paths against main and is judged the same way. One whose paths were cut, one of a change with no paths recorded (written before records kept them) and one over the whole tree recorded before such runs kept the branch's paths are counted apart with their task time, never as reached or not. A run stopped while turbo ran notes that turbo run with its counts unknown; its time is counted from the summary where one was kept, and the report says how many had none. A run whose summaries are gone (its worktree removed, `leftovers --remove`, or a push's step run in a clone since removed) is named, its task time a floor. No line is set for local runs: the share is printed and not judged. With `--local` only the local section is printed (or, with `--json`, one JSON document of the window and the local runs), and no call is made to GitHub; without it the local section follows the whole report, after the GitHub read. Ends with a line on the calls made and the quota left (on standard error with `--json`). Reads only; writes nothing to GitHub. |

### `bun run beep commits`

What a commit's message says, checked against what it changed

| Command | What it does |
| --- | --- |
| `bun run beep commits check` | Read every commit of `<range>`, merges left out, and check each: its header's type is a conventional one, as commitlint's parser reads it; its scope, read through the alias table, names a workspace, an exploration, `scratch` or `repo`, and a kind of change or a goal's slug is refused with the trailer it belongs in; its `Change-Class` trailer holds the classes its paths give it, `doc-comment` as the author adds it; its `Advances` trailer, when it has one, names a goal and a step that goal's plan numbers. Fails when a commit does, but with `--report`: then it writes what it found to the run's summary and passes, as CI runs it on the commits a pull request adds. Writes nothing else. |
| `bun run beep commits prepare` | Add `Change-Class:` from the staged paths and `Advances:` from a `<goal>/...` branch to `<file>` before any git comment block, keeping any trailer already written. Leaves merge, squash and amend messages alone. Run by lefthook's `prepare-commit-msg` hook. |
| `bun run beep commits query` | Read non-merge commits from `<range>` (default `HEAD`), decode each commit's header through the scope alias table and its `Change-Class` trailer (falling back to the classes derived from its paths for older history), apply any `--class`, `--scope`, `--goal`, `--type`, `--since`, `--until` or `--limit` filters, and print each match as one JSON line. |
| `bun run beep commits record` | Read the rolled-up `Change-Class` and `Advances` record for `<commit>` (default `HEAD`). For a two-parent merge commit, rolls up every non-merge commit reachable from its second parent excluding its first (`p1..p2`), avoiding double-counting nested merges and falling back to path-derived classes when a commit lacks a trailer. Prints JSON by default, or git trailer lines with `--trailers`. |

### `bun run beep conflicts`

Where merges conflict, measured from git

| Command | What it does |
| --- | --- |
| `bun run beep conflicts census` | Replay every merge reachable from `origin/main` (or `--at <rev>`) with `git merge-tree` and count its conflicted files by kind: logs, status documents, generated files, root registries, source (goals/merge-conflicts, step 7). `--after <rev> [--limit 50]` is the goal's count: it fails on each of the first 50 merges after that commit that conflicted in bookkeeping only. Writes nothing. |
| `bun run beep conflicts install` | Register the merge driver (`conflicts merge`) in this clone's git configuration, `merge.beep.name` and `merge.beep.driver`, and the pre-merge-commit and pre-commit hooks, shared by its worktrees. With Git 2.54+, a clean merge regenerates both pages. If either changes, git merge --continue includes the staged pages in the commit. After a real conflict, stage the resolution and commit normally to regenerate them. `bun install` runs it through the root's `prepare` line, which also installs the pinned Lefthook pre-push adapter. It also sets `core.sshCommand` to `ssh -o ServerAliveInterval=30 -o ServerAliveCountMax=6`, so a push's connection stays alive while the pre-push hook runs: only where no git configuration it reads (the clone's, the person's, the system's) has a `core.sshCommand`; one already set is left as it is, and the line says what to add to it. `GIT_SSH_COMMAND` in the environment still wins over it, and a `GIT_SSH` in the environment no longer applies once it is written. A keepalive git could not write is a sentence on standard error, never a failed install. It writes the same values each time, and outside a git clone it says so and writes nothing. |
| `bun run beep conflicts merge` | The merge driver the attributes file names (`merge=beep`) and `conflicts install` registers. For a plan, each table is merged row by row, a row known by its first cell: a row one side changed is taken, rows both sides add at a table's end are both kept in the order of their steps, a row both sides changed is merged cell by cell, and a cell both sides changed differently leaves the row between git's markers; the prose around the tables is merged as `git merge-file` merges it, and a plan whose tables differ in number, or repeat a first cell, is merged whole by `git merge-file`. A generated page (`docs/commands.md`, `docs/map.md`) is never merged as text: this side's page stands until the commit hook writes it from the merged sources. It writes the merge into the second file and says everything on standard error; exit 1 is a conflict to git. Git gives it the four values; a person runs `conflicts install` instead. |
| `bun run beep conflicts regenerate` | Write the generated pages from the resolved merge and stage them for its commit |

### `bun run beep decisions`

Decisions as one file each, and the logs frozen before them

| Command | What it does |
| --- | --- |
| `bun run beep decisions list` | Each decision file's date, state and title, a folder at a time. Writes nothing. With `--against`, the answered decisions of the packets named (every decisions folder when none is) by whether the answer is the recommendation, computed from the fields `chose`, `asked`, `options`, `recommended` and `answer` (explorations/knowledge-format/decisions/2026-12-03-the-who-chose-fields.md): first those taken against it, each with its file, title, recommendation, answer (said when it is outside the options) and who chose; then how many it cannot tell, a decision without the fields, each file listed; then how many agree. An open decision has no answer yet and is only counted. With `--unconfirmed`, list delegated choices awaiting confirmation, then confirmed choices with the files confirming them, then older decisions whose body reports delegation. |
| `bun run beep decisions move` | Move the entries this branch added to a frozen DECISIONS.md or VERDICTS.md into files, and put the log back |
| `bun run beep decisions supersede` | Writes the other end of a new decision's `supersedes:` (goals/decisions-frozen, step 1): for each decision it names, whole (`<path without .md>`) or one part (`<path without .md>#<the part, in your words>`), adds `superseded_by:` with the new decision and the part to the old file, and sets the old file's `state: superseded` only when the whole of it is replaced; one replaced in part stays `answered` (explorations/knowledge-format/decisions/2026-12-03-a-superseded-decisions-state.md). Every other byte of the old file is kept, so the freeze lets the mark through. With no file named it marks every decision a `supersedes:` names; run again it writes nothing. An entry that names no decision file is said and nothing is written. Never write `superseded_by:` by hand: `bun run beep docs check` holds the pair equal both ways. |

### `bun run beep deps`

The dependencies of every package

| Command | What it does |
| --- | --- |
| `bun run beep deps update` | Move every dependency of every package to its newest version, except the ones `.syncpackrc.json` holds back (each is named with its reason and how to move it), run `version-sync --write`, then `bun install` once, and say what moved from which version to which; a failed install puts every file back. `--dry-run` lists the moves and writes nothing. `deps lint` and `deps outdated` (syncpack) read the same packages and the same held list. |
| `bun run beep deps lockfile` | Check that `bun.lock` holds what every package.json asks for: resolve a copy of every package.json offline and fail when the lockfile bun writes differs from `bun.lock`, compared byte for byte. `--staged` is the pre-commit hook's run (`lefthook.yml`): when a package.json, `bun.lock` or `bunfig.toml` is staged it runs `bun install --lockfile-only` and adds a changed `bun.lock` to the commit; a `bun.lock` with unstaged changes of its own and a merge being committed are left alone, and it never fails the commit |
| `bun run beep deps lint` | syncpack's lint: a dependency more than one package uses has its version once, in the root's catalog, and each package.json says `"catalog:"`, never a version (`docs/sync-commands.md`) |
| `bun run beep deps outdated` | Which dependencies have a newer version on the registry, read by syncpack (`syncpack update --check`) against the same held list as `deps update`; nothing is written |

### `bun run beep docs`

The repository's documents

| Command | What it does |
| --- | --- |
| `bun run beep docs check` | Check that a confirmation is a new decision naming delegated choices in `confirms`, that the frozen decision logs are unchanged and each decision file has a unique slug and says its state, that a decision `main` holds as answered changes on a branch only in a link's target, its `governs:`, a key declared by the Decision schema that `main` lacks (except the five who-chose fields and `confirms`) and the marks `bun run beep decisions supersede` writes (a branch of Markdown alone is compared too), that each entry of a decision's `supersedes:` names a decision file, whole or `#<part>`, and is answered by that decision's `superseded_by:` and the other way round, with `state: superseded` exactly where the whole is replaced, and that an open decision supersedes nothing, that a decision `main` does not hold yet says who chose it in `chose`, `asked`, `options`, `recommended` and `answer` (an open one `options` and `recommended` only) and that whatever of those fields any decision carries is in its shape, that a status cell of a `goals/*/PLAN.md` is one word (`todo`, `doing`, `done`, `dropped`) and at most one link, that a plan `main` holds changes on a branch only in its status cells and new rows (a branch of Markdown alone is not compared), that each list of `docs/laws.md` is in the order of its items' names, that every numbered rule of a standard (a heading `XX-N` in `docs/standards/`) ends with one closing line, `Check: `<command>`` naming the command that holds it (a script of the root's package.json; after `bun run beep`, a command of its help) or `Judged: <who>` naming who judges it, that every document of `docs/`, `goals/`, `explorations/` and the root `decisions/` that git would commit has frontmatter that is a YAML mapping (or no frontmatter block at all) and no link of its body outside code to a path where git holds nothing, each refusal with the file and the line (goals/documents-graph, step 2), that each of those documents holds to Open Knowledge Format 0.3 by this repository's own check, every folder a bundle: a document has frontmatter naming its `type`, an `index.md` has a section under a heading and frontmatter only at its folder's root (there `okf_version: "0.3"`, `title`, `description`, `license` and keys of our own, no key OKF gives a concept), and a `log.md` has no frontmatter and its level-two headings are days written YYYY-MM-DD, newest first, and each of the four folders has a root `index.md` declaring `okf_version: "0.3"`, that each of those documents' frontmatter decodes with the schema of its type: the `type` is one of the sixteen (Decision, History, Reference, Research, Plan, Goal, Standard, Brief, Exploration, Capture, Decisions, Index, Guide, Note, Glossary, Term), every key is one the type declares, each key it requires is there and each value has its shape (a goal's `status` active, done or dropped; an exploration's `status` active, parked, graduated or dropped and its `stage` capture, research, shape or graduated; a page's `status` draft, stable or deprecated; `generated` a writer and a time), each refusal listing what is allowed, with the file and the line, and that `goals/README.md` and `explorations/README.md` name the same words for those keys as the schemas, which are the one source of them, that every command, flag and argument of the three CLIs (`bun run beep`, `bun run beep app`, `bun run beep ontology`) has a description and every command an example, that `docs/commands.md` is current: what `bun run beep docs commands --write` writes from that help and the `package.json` lines, with every law's line running a command of a CLI, and that `docs/map.md` is what `bun run beep docs map --write` writes from the module kinds and the standards, with each kind's file to copy there and of its kind, each of its laws a command of `bun run beep laws`, and each law and each standard naming its reach (`kit`, `offered to the kit`, `offered to beep-effect` or `own`). Runs no Bash. |
| `bun run beep docs commands` | docs/commands.md is what the CLIs' help and the package.json lines make of it; --write writes it. The page has a section for each CLI (its root's commands, then a table for each group, every command with its `--help` description), a table of the laws of `bun run check` (each with what the command its line runs holds), and a table for the scripts of the root, `apps/inventory` and `apps/model` (each line with what the command it runs does). A command's words change beside the command, the page's own words in `CommandsPage.data.ts`. Without `--write` it says whether the page is current, and `bun run beep docs check` refuses a page that is not, and a law whose line runs no command of a CLI (explorations/merge-conflicts/decisions/2026-12-01-commands-page-generated.md, explorations/ideal-architecture/decisions/2026-12-03-help-is-the-source-of-the-commands-documentation.md). Never edit the page by hand. |
| `bun run beep docs examples` | Every `ts` fence of a doc block in a package's `src` is written out under its `test/doc-examples/`, git-ignored, so the package's type-check checks it and its tests run it, each `// =>` line an assertion on the value of the expression it trails; a fence opened `ts check` is type-checked only, one opened `ts broken` is left out while it fails (`docs/laws.md`). `--write` writes every package's; each package's turbo task `examples:write` runs `--write --package .` before its own type-check, tests and build. Fails on a `// =>` line that trails nothing it can assert |
| `bun run beep docs fix` | Preview or apply generated categories, annotation leads and refused-tag removals |
| `bun run beep docs fix categories` | Write generated categories and remove twin blocks whose words the value retains. Reports the count for each package. Add --write to apply the edits. |
| `bun run beep docs fix leads` | Copy annotation descriptions into doc-block leads. Reports the count for each package. Add --write to apply the edits. |
| `bun run beep docs fix tags` | Remove refused tag entries. Move any prose or examples from those entries into the block first. Reports the count for each package. Add --write to apply the edits. |
| `bun run beep docs loop` | On a workstation with flock, start in a clean worktree at origin/main with the package's export ledger seeded by docs stale. Review stale export blocks and unreviewed source prose, verify findings on Opus and apply only the replacements Opus writes for confirmed findings. Record reviewed fingerprints with the changes. Run the publication checks and open one normal pull request for the package. With --apply-only, start at any clean commit, apply the changes in place, and print the verdicts for the owning pull request. Add --written-categories for a migration pass over current written categories and documented functions still missing one. If interrupted, rerun with the same flags in its worktree to resume from the saved edits and verdicts. |
| `bun run beep docs graph` | Read every Markdown file git would commit under `docs/`, `goals/`, `explorations/` and the root `decisions/` as one corpus: the frontmatter parsed as YAML, every link of the body outside code (a fence, an indented block, a code span, a comment, in a quote or not) resolved against its file, the whole a graph of documents and links (goals/documents-graph, step 1). Print the count of documents, of each `type` and of links (to a file that is there, to a path where nothing is, outside the repository), then each document that could not be read, each frontmatter block that is no YAML mapping and each link to a path where nothing is, with the file and the line. For each link field print its value count, resolved count and each unresolved identifier with the kinds it takes. Fails nothing: it exits 0 whatever it finds in the documents. |
| `bun run beep docs glossary` | Check the generated glossary of working and trade words, including each mistake and both directions of broader relations. Use --write to update the page. |
| `bun run beep docs migrate-glossary` | Preview the trade glossary migration. With --write, create the missing term files and generate the page. An existing term must match the migration exactly. |
| `bun run beep docs map` | docs/map.md is what the module kinds' registry, each kind's guide, the laws with their reach, and the standards' frontmatter and numbered rules make of it; --write writes it. The page has a row for each module kind (its ending, what a file of it declares, the layers that hold it, the one file to copy and the laws that hold it), a row for each law of `bun run beep laws` with what it checks and its reach (the `LawReach` annotation its command carries), a row for each standard of `docs/standards/` with its numbered rules counted by how each ends (Check: or Judged:) and its reach (the `reach:` of its frontmatter), and a link to the goals' and the explorations' own indexes, which list them. A kind's file to copy must be there and of its kind, and each of its laws a command of `bun run beep laws` (`Laws/KindGuides.data.ts`); a law or a standard with no reach is refused (explorations/ideal-architecture/decisions/2026-12-03-each-law-and-standard-names-its-reach-on-itself.md). Without `--write` it says whether the page is current, and `bun run beep docs check` refuses a page that is not (explorations/ideal-architecture/decisions/2026-12-03-the-map-is-a-generated-docs-map-md.md). Never edit the page by hand. |
| `bun run beep docs migrate-origins` | List every origin change in the corpus. With --write, validate all targets before replacing the files; running it again leaves migrated files alone. |
| `bun run beep docs migrate-packet-goals` | Preview the packet and goal changes. With --write, move the opening facts onto their owning goals before replacing the inverse lists. |
| `bun run beep docs model` | Read every package under `packages/` and `apps/` (or the one `--package` names, by folder or name) from its syntax trees with ts-morph, never importing a module, and write the documentation model to `.data/docs/model.json` (one package: `.data/docs/<folder with - for />.json`; `.data/` is git-ignored): a record for each module and for each export, namespace and member, its block split into lead, When to use, Details and Gotchas, its `**Example** (Title)` fences, its tags and its links resolved to a record. A model whose sources are unchanged is not written again unless `--force`; each link that resolves to no record is printed with its file and line. What in a block breaks the layout is kept in its record's diagnostics, an example heading with the title inside the bold among it. Fails only when a package cannot be read. |
| `bun run beep docs packet` | Print each path once, in order. Include documents in the goal folder, decisions whose decides field names the goal or one of its numbered steps, and frozen logs cited by the goal specification or plan. A cited log is included whole. |
| `bun run beep docs links` | Print goal paths and their current status for an exploration, or unique incoming document uses and narrower terms for a glossary term, in path order. |
| `bun run beep docs retype` | Rewrite the YAML type value of every document of `docs/`, `goals/`, `explorations/` and the root `decisions/` whose `type` is one of the `--from` names to `--to`, which must be one of the sixteen types a schema declares. It replaces the YAML type value, prints each file and line it changed with the type before and after, and when no document needs retyping, says so and changes nothing, so a second run changes nothing. It selects every matching document. Reversing a fold for only the recorded paths needs a path-scoped change. |
| `bun run beep docs stale` | Read the documentation extractor's export IDs and compare code and block hashes with each package's generated ledgers/docs-reviewed.json. The queue runs without a model and prints the location and ID of each candidate. Git history supplies the baseline for a new or rewritten block that has yet to enter the ledger. Missing blocks belong to the documentation block law. --seed creates missing ledgers from the current tree. --write requires --package and records new or changed blocks plus the export IDs explicitly acknowledged with --reviewed. Existing stale exports stay queued until acknowledged. |
| `bun run beep docs units` | Print JSON with units at the commit and the identifiers touched since its first parent. The clone and its locally swept origin/main come from the machine enrollment. Each packet path identifies its packet; only a changed numbered plan row identifies a step. |
| `bun run beep docs rework` | Print rework observations with the rewriting commits and line counts. Exclude later numbered steps of the same goal. A window still open at the locally swept tip is unknown unless rework has already been observed. |
| `bun run beep docs decision-outcomes` | Read one JSON decision outcome per file from enrolled main, using the recorded decision agreement |
| `bun run beep docs briefing-evidence` | Read package and skill inventory and stated outcome references from enrolled main. |

### `bun run beep goals`

Goals as main holds them: whether one is complete

| Command | What it does |
| --- | --- |
| `bun run beep goals done` | Whether a goal is complete as main holds it, never the working tree: fetches origin main, then reads goals/<slug>/SPEC.md and PLAN.md from origin/main. Complete means the SPEC's status is done (active is not, and dropped is said as dropped), no box of its Acceptance section is unchecked (a box in a code fence is not read), every status of the plan's step table (goals/README.md) is done or dropped, and GitHub shows no open pull request of the goal: one whose branch starts with <slug>/ or goals/<slug>, or whose title or body names goals/<slug> followed by a character no slug holds. Prints `goals/<slug>: complete` and exits 0, or each thing left on its own line, then `goals/<slug>: not complete`, and exits 1. A fetch that fails, or a GitHub it cannot ask, is not complete. An agent's harness marks a /goal run complete only on this command's word. |

### `bun run beep hook`

The checks Claude Code's hooks run around a tool call, as commands

| Command | What it does |
| --- | --- |
| `bun run beep hook bash` | Before Bash: read a Claude Code PreToolUse payload for Bash on standard input and print the refusal for its command, if it has one: a pull request body without the footer (`gh pr create`, `gh pr edit` with a body) or a push kept for Benjamin (a force push, a push of every branch or tag, a push to `main`, a `release/*` branch or a tag, and a push that names no destination when the branch it would send is `main` or cannot be named). At the root it also answers a root script that has left `package.json` (`bun run docs:check`) with the command to run instead (`bun run beep docs check`); the script of a package, run from its folder, passes. It prints the refusal on standard error and exits 2, and prints nothing otherwise. `.claude/settings.json` calls it before every Bash call; it loads the guard only for a payload that names `gh` and `pr`, `git` and `push`, or `bun run` and a script name (DECISIONS, "the push guard") |
| `bun run beep hook ask` | Before AskUserQuestion: read a Claude Code PreToolUse payload for AskUserQuestion on standard input and refuse it, with the questions at fault on standard error and exit 2, when a question has no option whose label ends "(Recommended)", more than one, or that option is not the first (CLAUDE.md, "Decisions by dialog"). A payload it cannot read says nothing and exits 0. `.claude/settings.json` calls it before every AskUserQuestion call |
| `bun run beep hook edit` | After an edit: read a Claude Code PostToolUse payload for an edit on standard input and read the file once. For a code file, apply the safe fixes of every law that has one and then the imports law's Effect-import repair (never its path repair) to the text, within 5 seconds; a fix that stops, fixing that does not settle, text that no longer parses, the bound passing and any failure of the fixing keep the text read, and a law's fix leaves a file that law's ledger holds places for. Format the text with its checkout's oxfmt on standard input, and write it only when it changed and the file still holds, byte for byte, what was read. Then run the laws of `hook defaults`, `hook shapes` and `hook idioms` on the file as written, in that order, within what is left of 15 seconds from the read, and say what those three say: their refusals on standard error with exit 2, then, when the write held more than formatting, a notice that the file on disk differs, then the idioms hint, each past a blank line; with no refusal, the notice and the idioms hint on standard output. Every call appends one line of counts, with no path and no code, to `beep/edit-hook.ndjson` in the git common dir. A payload it cannot read, a file that is gone, outside a checkout or of an ending oxfmt does not format, a file that changed under it, an oxfmt that fails, laws past the deadline and a failure of the hook itself say nothing but the notice and exit 0. A file in another checkout is judged by that checkout's own `hook edit`, or, where it has none or it exits with neither 0 nor 2, by its oxfmt and its three hooks; this checkout's fixes never run on it. `.claude/settings.json` calls it after every Edit, Write and MultiEdit, in place of `laws format-hook` and the three hooks, which ran at once, the formatter writing the file while the laws read it. |
| `bun run beep hook defaults` | After an edit: read a Claude Code PostToolUse payload for an edit on standard input and run the defaults law on the one .ts or .tsx file edited, in its own checkout, and refuse with exit 2 when it refuses. A refusal is printed on standard error with exit 2; a file of another kind, a payload it cannot read or a failure of the hook itself says nothing and exits 0. A file in another checkout is judged by that checkout's own program. |
| `bun run beep hook shapes` | After an edit: read a Claude Code PostToolUse payload for an edit on standard input and run the dual and shape-rules laws, and `unions:check` for a new break, on the one .ts or .tsx file edited, in its own checkout, and refuse with exit 2 when one refuses. A refusal is printed on standard error with exit 2; a file of another kind, a payload it cannot read or a failure of the hook itself says nothing and exits 0. A file in another checkout is judged by that checkout's own program. |
| `bun run beep hook idioms` | After an edit: read a Claude Code PostToolUse payload for an edit on standard input and run the idiom and failure laws on the one code file edited, in its own checkout, and refuse with exit 2 when one refuses. A refusal is printed on standard error with exit 2; a file of another kind, a payload it cannot read or a failure of the hook itself says nothing and exits 0. A file in another checkout is judged by that checkout's own program. On a successful check, standard output can suggest match APIs for switch statements and filter APIs for collection readers, ordered parsers or file selection. |
| `bun run beep hook schema-idiom` | The advisory hook after an edit: name a schema field just written whose name reads as a richer value than its schema decodes to, once for a field in a session. It never refuses, and always exits 0 |
| `bun run beep hook redact` | After any tool: read a Claude Code PostToolUse payload on standard input and, when its tool output holds a value of a known secret shape (a private key block, a GitHub, 1Password, OpenAI or Anthropic, Stripe, AWS, Slack or Google token, a JWT or an otpauth enrollment URI), print an answer whose updatedToolOutput is the same output with each such value replaced by [redacted <shape>]. A receipt's reference, length, prefix and hash pass unchanged. It prints nothing when nothing matches or the payload cannot be read, and always exits 0. A failed tool call is not covered: Claude Code sends it to PostToolUseFailure, whose answer cannot replace output, so a command that exits non-zero shows its output unredacted. A hygiene backstop, not a boundary |

### `bun run beep i18n`

The inventory application's message catalogs

| Command | What it does |
| --- | --- |
| `bun run beep i18n fill` | Fill a language's missing and stale entries through the inventory application |

### `bun run beep infra`

What is deployed: the owner's setup before a first deploy, the guard on a plan, a dump of a stage's database, and the Dev stack run locally

| Command | What it does |
| --- | --- |
| `bun run beep infra setup` | Set up deployment from a workstation terminal outside CI. The PATH `op` shim finds or creates the 1Password item and setup writes its reference. Setup checks Cloudflare accounts and Alchemy profiles, bootstraps the state store, then shows the plan for confirmation. `--test-stage` deploys a test stage, `--staging` sets up the GitHub environments, and `--production` deploys production with Benjamin’s approval. `--dry-run` prints the steps without running them (`goals/infra/PLAN.md`). |
| `bun run beep infra plan-check` | Check that a printed plan keeps the database and model Worker. Use `--require-existing-data` for staging to verify both resources remain managed by Alchemy. |
| `bun run beep infra export` | Dump one stage's rows into a private file under `~/inventory-dumps`. Staging uses the named staging account and token. Use `--legacy-staging` to read the old stage using the preview account and token. The staging export profile names its local state authentication cache. Production export requires Benjamin's approval. Use `--dry-run` to print the steps without starting tools or writing files. |
| `bun run beep infra dev` | The app's Dev stack on Alchemy's local providers (packages/infra/src/InventoryDev.stack.ts), the same stack as `bun run dev`, empty on every start: its state is in memory and it reads no `.dev.vars`; it reaches no account. `bun run two-reviewers -- --expect chosen` starts it. What its trial showed is in `goals/alchemy-uptake/PLAN.md` |

### `bun run beep laws`

The repository's rules over its own source

| Command | What it does |
| --- | --- |
| `bun run beep laws assertions` | No type assertion and no `x!` is written (oxlint, .oxlintrc.assertions.jsonc), and the ban's lists only shrink, and no comment turns its rule off |
| `bun run beep laws atom-builds` | No atom of a UI package's source is built outside a .atoms.ts or a .runtime.ts, and Atom.family is called only in the package whose source exports perKey (`docs/ui.md`, "State is atoms") |
| `bun run beep laws atom-names` | No exported name of a UI package's .atoms.ts file ends in Atom: each is named for what it is, a keyed atom's ending in Of and a scoped one's in Scope (`docs/ui.md`, "State is atoms") |
| `bun run beep laws block-files` | Every kind of block of a model is in the file its ending names (a command with its events and rejections in `.command.ts` or in the file of the aggregate or decision that decides it, an event beside the view or stream that emits it, a rejection beside the saga that fails with it), and a file with a block's ending holds only what that ending keeps, with `.command.ts` and `.external.ts` kept for a `Domain.Command` and a `Domain.ExternalSystem`, and a contract declares no block of the library outside those two endings, and nothing in them but their block and a command's events and rejections, ports and middleware included; in a UI package `src/internal/` holds `identity.ts` and nothing else, against its ledger. Every web `.state.ts` is one machine, exporting `State`, `Message`, `Intent`, `initial` and `update`, and read whole as `<Stem>State` in source and tests (its rule `state`; `docs/ui.md`); every export of a UI file is one its kind's file holds, a tagged error and a type in any (its rule `holds`; `docs/architecture.md`, "What a UI file holds") |
| `bun run beep laws boundaries` | Every workspace imports only what it declares and what its family and layer allow |
| `bun run beep laws cause-string` | No String(cause) or ${cause} outside a test: a cause is made text by Formatter.format (`docs/standards/errors.md`) |
| `bun run beep laws ci-partitions` | Every workspace's task of the full tier, each root law and the documentation laws is held exactly once by the partition table (CiPartitions.data.ts), whole or in every part, and every workspace, law and profile rule a partition names exists |
| `bun run beep laws clones` | fallow dupes finds no clone group in the repository: each group is consolidated into one shared implementation, or, where a trace shows the copies must stay apart, given a reasoned duplicates.ignore entry in .fallowrc.jsonc |
| `bun run beep laws collections` | Every collection is HashMap, HashSet, MutableHashMap or MutableHashSet, never the native Map or Set, as a value or as a type, in any code file |
| `bun run beep laws comment-paths` | No comment names a repository path, ours or upstream: code is named in backticks or linked with `{@link}`, but in the files its ledger lists (`docs/laws.md`) |
| `bun run beep laws component-names` | A .screen.tsx declares one component named for its stem; every component a .component.tsx exports starts with its stem (`docs/standards/building-screens.md`) |
| `bun run beep laws configs` | Type-check the root configuration files and verify Effect diagnostics across the repository |
| `bun run beep laws conflict-markers` | No line of a merge conflict is left in any file git would commit, a Markdown code block excepted |
| `bun run beep laws cycles` | Check for circular imports with Oxlint |
| `bun run beep laws decision-pointers` | Each `decision: <slug>` line in a comment names one file of a `decisions/` folder whose `governs:` list names the file or its declaration, and every `governs:` entry resolves (`docs/laws.md`) |
| `bun run beep laws defaults` | Absence, starting values and clean-ups are a schema's: no file holds more than its baseline allows of fallbacks (including an `O.match` whose `onSome` gives its value back, zero-argument synchronous onNone expression arrows returning numbers, empty strings, empty arrays, empty objects, null or undefined in contract/domain/host, and Result.getOrThrow or Effect.runSync member calls in src outside tests), absence checks (including Option/Result/Exit if or ternary guards in tests and unwrapped S.optionalKey in contract/domain/host), Option unwraps or clean-ups outside a schema. The baseline is compared with main's so its numbers only fall, unless the law itself counts more than when main's was written, which the baseline's `reads` says |
| `bun run beep laws deprecated-apis` | No deprecated API is used, in any code file git would commit outside .agents, read from every file's types (`docs/standards/deprecated-apis.md`) |
| `bun run beep laws diagnostics` | No @effect-diagnostics directive turns a rule off, in any code file git would commit |
| `bun run beep laws die` | No Effect.die of a string or a template: a defect is Invariant or a named tagged error |
| `bun run beep laws direction-classes` | Screen layout uses logical directions |
| `bun run beep laws doc-annotation-leads` | Checks that each annotated schema or block leads with its description, with no place allowed |
| `bun run beep laws doc-blocks` | Every export record has a doc block with a lead, with no place allowed |
| `bun run beep laws doc-categories` | Checks written and generated roles and twins with additional prose, with no place allowed |
| `bun run beep laws doc-findings` | Reads the package's cached documentation model once and writes each documentation law's findings beside it (`.data/docs/<law>.json`), as `laws <law> --local` does for one law; each law prints under its own name, and the run fails when any of them could not extract. It is each package's `doc-findings` task, which `laws doc-ledgers` checks, with no place allowed |
| `bun run beep laws doc-layout` | Each doc block orders its sections and gives each example one titled TypeScript fence, with no place allowed |
| `bun run beep laws doc-ledgers` | Checks the cached package findings of the selected documentation laws: no documentation law has a ledger, so any place found fails the check |
| `bun run beep laws doc-links` | Every documentation link resolves and each see tag says why to follow it, with no place allowed |
| `bun run beep laws doc-overloads` | A dual documents its shared behavior and each calling form, with no place allowed |
| `bun run beep laws doc-tags` | A declaration uses only the four allowed documentation tags, with no place allowed |
| `bun run beep laws dual` | Every helper that names the value it acts on takes it first and is dual, and so is every named generator of two values or more (its second ledger), but where an exception is named |
| `bun run beep laws empty-checks` | Every emptiness test is a predicate of effect/Array or effect/String, never .length against zero or "" |
| `bun run beep laws encoded` | Each schema's written-out Encoded is compared with its own by a generated type test (`docs/standards/schema-first.md`, SF-9). `--write` writes every package's; each package's turbo task `encoded:write` runs `--write --package .` before its own type-check, tests and build |
| `bun run beep laws event-props` | Every prop named on<X> is a function, never an atom (`docs/standards/building-screens.md`) |
| `bun run beep laws exports` | The package in this folder has exact exports, one for every component and hook |
| `bun run beep laws fallow-projects` | Every tsconfig git would commit that compiles files is named in typeAware.projects of .fallowrc.jsonc, and nothing else |
| `bun run beep laws fast-refresh` | Every file of screens exports components only, so fast refresh keeps its state |
| `bun run beep laws fn-return` | Every Effect.fn and Effect.fnUntraced generator states Effect.fn.Return<A, E, R>, and no function returns Effect.gen |
| `bun run beep laws format` | Every file is as oxfmt writes it (oxfmt --check); nothing is written |
| `bun run beep laws format-hook` | Formats the file Claude Code's payload names with its checkout's oxfmt, for a checkout whose settings still call it; the edit hook is now hook edit, which formats the file and runs the laws |
| `bun run beep laws hazards` | Every hazard is a line `// hazard:` in a function's body, or the **Gotchas** section of a declaration's doc block, never another spelling (`docs/laws.md`) |
| `bun run beep laws identity` | Checks that each declaration takes its name from its package composer |
| `bun run beep laws imports` | Every Effect import comes from its module's own path under its one name (`imports:fix` repairs code) |
| `bun run beep laws internals` | Each place a workspace breaks a rule of the public-surface standard, by rule, package, file and line. Owned breaks fail the check |
| `bun run beep laws keys` | No key-shaped string is in any file git would commit |
| `bun run beep laws law-inputs` | Every law task names the files it reads as its turbo.json inputs, or is listed by name as reading the whole tree (WholeTreeLaw) |
| `bun run beep laws literal-aliases` | Every named set of words is a LiteralKit and its type, never a type alias that is a union of string literals, but in the files its ledger lists (`docs/laws.md`) |
| `bun run beep laws literal-case` | Every string member of a LiteralKit, S.Literals or S.Literal, every S.tag, S.tagDefaultOmit, S.TaggedStruct, S.TaggedClass, S.TaggedError, Data.TaggedError or Data.TaggedClass tag and every S.TaggedUnion or Data.TaggedEnum key in code under apps/ and packages/, tests included, is PascalCase (an acronym as one word), or its call carries `// literal-case: <why>` on the line above it (`docs/standards/schema-first.md`, SF-12) |
| `bun run beep laws locale-format` | Reader formatting goes through @beep/locale and catalogs are checked against their cases |
| `bun run beep laws loggers` | No Logger.layer on the server that drops Logger.tracerLogger: a log line stays an event on its span |
| `bun run beep laws logging-privacy` | Check log arguments and keys, Redacted openings and schema diagnostics |
| `bun run beep laws lower` | Lower any ledger of a dual or shape-rules law to what the tree holds; since the sweep there is none |
| `bun run beep laws metrics` | No metric made outside a .metrics.ts file, and none labelled past the allowed subset |
| `bun run beep laws misused-spread` | No class instance, iterable or string is spread where the spread loses what it copies, in any code file git would commit outside .agents, the scratchpad included, read from every file's types: a class instance is copied with Struct.assign (`docs/standards/misused-spread.md`) |
| `bun run beep laws model-inputs` | Every file a model, an Api, an aggregate or a decision reaches through its relative imports is an input of each task that reads it (`verify`, the mutants, `prove`), the mutants' tasks also walking from each package's `mutants/mutants.json` and every file it names, and no relative import names no file |
| `bun run beep laws module-folders` | Every file of a package with module folders sits in a module its `package.json` lists, the context's own root files excepted, and every test in test/<Module>/ (`docs/architecture.md`) |
| `bun run beep laws module-headers` | Every module opens with a JSDoc header closed by @packageDocumentation, and every source module has one |
| `bun run beep laws native-arrays` | Every .includes, .slice, .at, .indexOf, .lastIndexOf, .sort, .reverse, .concat and Array.from is an effect/Array call: every list method the type-check's `preferEffectArray` leaves alone (`docs/standards/idioms.md`, ID-3) |
| `bun run beep laws ontology-terms` | Every mark on a record is a typed helper's, where a gate reads it, and only the ontology package loads the vocabulary |
| `bun run beep laws opaque-structs` | Every named struct schema is an S.Opaque class |
| `bun run beep laws option-identity` | Where the defaults law (`defaults:check`) does not read (packages/tooling, `apps/inventory/cli`; never the kit's vendored components), an Option with a fallback is O.getOrElse, never O.match with an identity onSome (one whose `onSome` gives its value back), but in the files its ledger lists (`docs/laws.md`) |
| `bun run beep laws or-die` | No Effect.orDie or Effect.orDieWith in code that is not a test: a failure a person can meet is typed, a defect is named at its place, with `Effect.die` and an `Invariant` (`docs/standards/errors.md`) |
| `bun run beep laws pattern-keys` | Every export key of a UI package is the pattern key of a kind its layer opens, or a named exception |
| `bun run beep laws places` | Every place under a path that breaks the dual or a shape-rules law, excepted or not |
| `bun run beep laws plural-helpers` | Plural words come from the catalog |
| `bun run beep laws private-paths` | Check every repository file for private home paths and the scratchpad for private folders |
| `bun run beep laws process-exits` | No process.exit and no write to process.exitCode, through any binding of the process (the global, globalThis.process, an import of node:process under any name, its exit imported by name, require), in any first-party code file git would commit, tests and fixtures included; the skill bundles an upstream owner holds and the kit's hashed files are not read. An expected failure carries its status on the typed failure ([Runtime.errorExitCode]) and runMain applies it (`docs/standards/no-throw.md`) |
| `bun run beep laws promises` | No Promise is written: no async, await, new Promise, Promise.*, Promise type or .then chain |
| `bun run beep laws props-types` | Every exported component takes its props as <Component>Props, a type declared in its own file (`docs/standards/building-screens.md`) |
| `bun run beep laws provenance` | No comment carries where its rule came from (a date, a person's name, a goal's path or name, a plan step, a pull request number), but in the files its ledger lists (`docs/laws.md`) |
| `bun run beep laws readonly` | Every property of an object type or an interface is readonly, but in the files listed |
| `bun run beep laws ref-callbacks` | Every ref is a DOM ref or a callback that stays the same across draws |
| `bun run beep laws registry-order` | The scripts and turbo.json tasks of the root and of the tooling package are each in name order |
| `bun run beep laws reporting` | Every error class with a 4xx httpApiStatus declares [ErrorReporter.severity]: Warn for 409 and 429, Info else |
| `bun run beep laws runs` | No Effect.runFork, runPromise or runSync on the default runtime in browser code: the page's runtime runs it |
| `bun run beep laws schema-messages` | Schema annotations describe values and a catalog words their issues |
| `bun run beep laws schema-operations` | Use named schemas' own codecs, guards, equivalences and canonical presets |
| `bun run beep laws schema-types` | Every exported schema exports its types under its own name, and no code writes typeof X.Type |
| `bun run beep laws scopes` | No scope opened by hand without the guard that closes it on every exit |
| `bun run beep laws screens` | Every package with screens is in both lists the stylesheet is built from |
| `bun run beep laws scripts` | Every runnable thing is a command on a CLI's bin.main.ts: no script file, interpreter line in a package.json or inline script in a workflow, and the root package.json keeps only the names of its closed list, each other command reached as `bun run beep <group> <command>` (`docs/standards/commands-only.md`) |
| `bun run beep laws scripts-hook` | The edit hook on Write: reads Claude Code's payload on standard input and refuses a new script file with exit 2 |
| `bun run beep laws service-shape` | Every service's shape is a named XShape interface and its layers name each member |
| `bun run beep laws shapes` | Each file that breaks a dual or shape-rules law more often than its exceptions allow |
| `bun run beep laws silenced` | No comment turns a check off (a linter's disable directive, @ts-ignore, @ts-nocheck) under apps/ and packages/, tests included; the one exception is the components copied into `@inventory/ui` (`docs/laws.md`) |
| `bun run beep laws sort-imports` | The names in an import's braces are sorted, case first; --fix sorts them and formats |
| `bun run beep laws span-keys` | No span attribute written by hand: the span helpers take the registry's keys alone |
| `bun run beep laws squash` | No Cause.squash outside a test: a cause is said through failureOf, sayCause or toastCause (`docs/standards/errors.md`) |
| `bun run beep laws swallow` | No bare Effect.ignore, Effect.ignoreCause or .catch(() => {}) outside a test: each names a log level |
| `bun run beep laws switch` | No switch statement is written in JavaScript, TypeScript or their JSDoc examples |
| `bun run beep laws tags` | No _tag is told apart or built by hand in our own code and every test, with no file excepted |
| `bun run beep laws test-asserts` | A test narrows a Result, an Exit or an Option with the assert that names the value, never assertTrue(X.isY(x)) or expect(X.isY(x)).toBe(true), but in the files its ledger lists (`docs/laws.md`) |
| `bun run beep laws test-bodies` | A test body that runs a generator is Effect.fnUntraced(function* () { … }), never an arrow giving back Effect.gen(…), but in the files its ledger lists (`docs/laws.md`) |
| `bun run beep laws throw` | No throw statement is written, in any code file git would commit or its doc comments' examples |
| `bun run beep laws tracked-ignored` | No tracked file is one .gitignore names (`git ls-files -ci --exclude-standard` prints nothing): a generated file stays out of git, so two lanes that each write it never meet there |
| `bun run beep laws try` | No try statement is written, in any code file git would commit or its doc comments' examples |
| `bun run beep laws type-imports` | Every type-only import is its own import type statement, never import { type A }; --fix rewrites them and formats |
| `bun run beep laws typed-lint` | The type-aware oxlint rules of .oxlintrc.typed-lint.jsonc (typescript/no-base-to-string: no value is written as [object Object]; typescript/no-useless-default-assignment: no default where the value is always there; typescript/no-implied-eval: no code run from text) find nothing, in any code file git would commit outside .agents (and, for no-implied-eval, app-map's Shapes.test.ts), the scratchpad included, read from every file's types in one run, with no rule turned off |
| `bun run beep laws unchecked` | No disableChecks, a constructor's checks turned off, outside a schema's decode in code that is not a test: a value typed as a schema's class is decoded or proved (`docs/standards/schema-first.md`, SF-11) |
| `bun run beep laws unions` | No discriminator (`kind`, `type`, `status`, …) compared by hand with a word, and no S.Union of structs without S.toTaggedUnion, in code that is not a test (`docs/standards/schema-first.md`, SF-6) |
| `bun run beep laws unrun-examples` | Every `ts` fence of a doc block runs as a test (`docs examples`); a fence opened `ts check` (type-checked only, for one that needs a service) only in the files its ledger lists, and none opened `ts broken` (`docs/laws.md`) |
| `bun run beep laws waits` | No Effect.sleep or setTimeout in a test and no DateTime.nowUnsafe in source: time in a test is TestClock's (`docs/standards/engineering.md`, "Tests") |
| `bun run beep laws words` | Every ...Words value is a table of constants in a .data.ts, and every ...Sentence function is in a .rules.ts |
| `bun run beep laws workflow-fingerprints` | Every workflow file in .github/workflows has the fingerprint the pre-push plan was reviewed against (PrePushWorkflows.data.ts), and the plan names no other |

### `bun run beep leftovers`

List the dev stacks, the worktrees merged into origin/main and the turbo run records older than a week, and remove on request only what a dead process of this repository's own commands left, merged, clean and unused worktrees named one by one, and run records older than a week. Another session's work may be in use, so it is only listed. The pre-push hook's own leftovers are `ci leftovers`'s.

| Command | What it does |
| --- | --- |
| `bun run beep leftovers list` | List what the repository's commands left on this host, in one table: each dev stack (an `alchemy dev` and its sidecar, with their Node and workerd children) with the worktree and the process that own it and its resident memory, each worktree merged into origin/main, and each worktree's turbo run records older than a week. Each row says whether removal on request may take it and why. It removes nothing; `leftovers stacks`, `leftovers worktrees` and `leftovers runs` remove with `--remove`. |
| `bun run beep leftovers stacks` | List each dev stack on this host: an `alchemy dev` (as `bun run dev`, `bun run beep infra dev` and the app's preview start it) with its sidecar and their Node and workerd children, or a sidecar whose `alchemy dev` is gone, with the worktree it runs from, its first process, its resident memory and its age. `--remove` ends only a stack whose `alchemy dev` is gone and that runs from a worktree of this repository: its process group with SIGTERM, then SIGKILL for any process left after five seconds, each process only while its pid still has the start time read. A stack whose `alchemy dev` still runs may be in use and is only listed: stop it where it was started. |
| `bun run beep leftovers worktrees` | List each linked worktree whose HEAD is merged into origin/main, with its branch, when git last wrote to it, and whether removal may take it: only when no file in it is changed or untracked, git has not locked it, no process works in it or names a file in it, and git has written nothing for it for two hours. `--remove <worktree>...` removes each worktree named, with `git worktree remove` and no force, and refuses each named one that may not be removed, saying why; it never removes a worktree not named, nor its branch. |
| `bun run beep leftovers runs` | List, for each worktree of this repository, the summaries turbo wrote in `.turbo/runs` more than a week ago, with how many, their size and the oldest's age. `--remove` deletes those files and no other: a record of the last week stays, and turbo reads a summary back only right after its run. |

### `bun run beep lint`

The lint's fixers

| Command | What it does |
| --- | --- |
| `bun run beep lint fix` | Repair what the lint and the import laws can repair, then format, over the files changed since `HEAD` (staged or not) and the untracked ones: the laws' safe fixes (each code file a law with a safe fix reads, fixed to its fixed point and written once; a law's fix leaves a file that law's ledger holds places for, for a person or a sweep, while the file's other laws fix it, and a file a fix could not finish is named and left as it was), then the imports law's repair (`laws imports --write`: each Effect import from its own path under its one name, and the paths of `docs/standards/imports.md`), then missedPipeableOpportunity suggestions until overlapping fixes settle, then oxlint `--fix` with each package's own config, then the `type-imports` and `sort-imports` configs, then oxfmt. With nothing changed it says so and does nothing; `--full` (`bun run lint:fix -- --full`) takes every file git knows. Every step runs even when one fails; what it cannot fix is printed and it exits 1. `--staged` is the pre-commit hook's run (`lefthook.yml`): the same fixes over the staged files whose working copy is the staged one, added to the commit; a partially staged file is named and left alone, a merge being committed is left alone, and it never fails the commit. It is beep-effect's `lint:fix` (`biome check --write` on the changed files) for oxlint and oxfmt |
| `bun run beep lint sweep` | A sweep: run `lint fix --full` with each law's safe fix applied to the files that law's ledger holds places for too, which `lint fix` and the edit hook leave alone, then lower the ledger of each law with a safe fix to what the tree now holds, never raising one. Its output, committed alone on fresh `main`, is a sweep's pull request (`docs/standards/sweeps.md`) |

### `bun run beep mutants`

Run a domain package's mutants, from its `mutants/mutants.json`, each one change to its source in a copy, against its proof and the stories: `--all`, `--sample`, `--list` (nothing run), `--only <keys>`, `--except <keys>`, `--jobs <n>`, `--keep`, and the flags below. Inside a domain package, its `mutants` and `mutants:sample` scripts run `beep-cli mutants . --all` and `--sample` (`packages/catalog/domain/mutants/README.md` says how a run works)

| Command | What it does |
| --- | --- |
| `bun run beep mutants patches` | Run each mutation registered in a dependency patch's `mutants.json` against that patch's tests in a copy of the installed package. Use `--list` to see the available keys or `--only <keys>` to select mutations. Exit 1 means a mutation passed the tests. Exit 2 means the unchanged copy failed. See `docs/patches.md`. |

### `bun run beep patches`

The repository's patches to its dependencies

| Command | What it does |
| --- | --- |
| `bun run beep patches build` | Write the file bun reads for each patched package from the package's patches |
| `bun run beep patches carry` | Carry the patches of a kept package to the file it is now redirected to, or stop on one that does not apply |
| `bun run beep patches check` | Every patch to a dependency has its header and a test of its own, is for what bun.lock holds, applies, and is what is installed (`docs/patches.md`) |
| `bun run beep patches installed` | What is in node_modules holds what every registered patch writes; every task that runs code waits until it does (`docs/patches.md`) |
| `bun run beep patches prove` | Every patch is needed: each patch's test fails when it is run beside the package with that one patch left out and the others applied (`docs/patches.md`) |

### `bun run beep pr`

Pull requests with a provenance footer naming the session that owns them

| Command | What it does |
| --- | --- |
| `bun run beep pr open` | Open the branch's pull request into `main` (`--base <branch>` for another, `--draft` for a draft, `--sweep` for a sweep, labelled `sweep` and refused while another sweep is open: `docs/standards/sweeps.md`), or stamp the open one again. It is refused when the branch holds a file as it was before a change `main` already has, which merging it would undo, naming the file and the change (`--revert` for a pull request that undoes it on purpose); otherwise it opens it with the file's body, then ends the body with the provenance footer naming the session that owns it: its T3 thread's title, its Claude or Codex session, its model. It never pushes, and refuses `main`, a `release/*` branch, and a branch whose head origin lacks, naming `git push -u origin <branch>`. On a branch whose pull request is open it changes neither the title nor the body's text and stamps the footer again, so it is run again after every push; with nothing new it writes nothing. Claude Code's Bash hook (`bun run beep hook bash`) refuses `gh pr create` and suggests this line (DECISIONS, "pull request provenance"); it also refuses a force push and a push to `main`, a `release/*` branch or a tag, a bare `git push` from a checkout of `main` included, and lets every other push run without asking (DECISIONS, "the push guard") |
| `bun run beep pr body` | Replace pull request `<n>`'s body with the file's, keeping its provenance footer, stamped for this session, and any text a bot added after it. The Bash hook refuses `gh pr edit` with `--body`, `--body-file`, `-b` or `-F` and suggests this line; `gh pr edit` with no body flag (a title, a label) still runs |
| `bun run beep pr footer` | Print the provenance footer this session would write for the branch checked out, with a sentence for each lookup that failed. Writes nothing, reaches no GitHub. `--pr <n>` names the pull request in its JSON, `--base <branch>` is the diff its packets are read from. `git config beep.provenance.titles off` keeps every title out of a clone's footers |
| `bun run beep pr publish-draft` | Checks the exact head and a fresh main. A failing check can pass for draft publication only if the same failure reproduces on untouched main. Attaches the evidence and repair link to the draft. |
| `bun run beep pr ready` | Checks the draft's exact head merged with freshly fetched main. After a green result, verifies the draft still has that head and marks it ready. |
| `bun run beep pr merge` | Submit pull request `<n>` to merge into `main` through the gate (explorations/ideal-architecture/decisions/2026-11-30-pull-requests-merge-through-a-check-at-merge.md). It reads `main`'s last finished push run of CI and its last finished nightly run of everything (`schedule`, or `workflow_dispatch` when the night was asked for again; a cancelled run passed over) and refuses while a job of either is red, unless the pull request's body names that job on a line `Mends main: <job>`: a red night is main red; reads the pull request's own run of CI on its head and refuses while any job is red, every job and not only the two the rule requires; stops while the run is still running, or with `--wait` waits for it (`gh run watch`, which can outlast a tool call's time limit: start it in the background). When that run tested the `main` there is now (named in its step "The main this run tested, <sha>", `bun run beep ci tested-main`), it submits the request. When the run tested an older `main`, or names none, and `main` has a merge queue (the pull request's `isMergeQueueEnabled`), it submits the request with no check here: the queue runs CI on the head merged with the current `main` before it lands (explorations/ideal-architecture/decisions/2026-12-04-check-footprint-the-merge-queue-checks-the-merge-not-the-workstation.md). Where `main` has no merge queue, it merges the head into the current `main` in a scratch worktree, `.claude/worktrees/pr-merge-<n>`, installs, runs `bun run beep check changed --stage reached --base <the main the run tested>` there at `--concurrency=2`, removes the worktree, refuses a conflict or a red task, and reads `main` again: moved, it checks again (three times at most); unmoved, it submits the request. Where `main` has a merge queue, the request is GitHub's `enqueuePullRequest` (`gh api graphql`) with the head as `expectedHeadOid`, and the queue's own settings decide how it lands; it first reads where the pull request stands (`mergeQueueEntry`), says its place when it is in the queue already and asks nothing, refuses naming both heads when it was pushed since, and otherwise prints its place in the queue, or GitHub's words when GitHub refuses it (read again after a refusal, a push or a queueing since is said as such). Where `main` has none, the request is `gh pr merge <n> --merge --match-head-commit <head>`, never `--auto`, and it prints the confirmed merge commit or says the pull request is still open. A draft, a closed pull request and one into another branch are refused first, and with `--head <sha>` so is one whose head is no longer the commit that was checked. The Bash hook refuses `gh pr merge` (all but `--disable-auto`) and suggests this line |
| `bun run beep pr opener-claims` | Read the merged pull request head references and opener claims used by the local agents links command. |

### `bun run beep quality`

What a package's strictness is measured against

| Command | What it does |
| --- | --- |
| `bun run beep quality ceilings` | The stage C ceilings of the packages with screens add up to at most the cap |
| `bun run beep quality strict` | The package in this folder has the root's plugin options, and exactly the style findings its ceiling records |

### `bun run beep quickbooks-online`

Offline generation, coverage reconciliation and drift checks for @beep/quickbooks-online from pinned Intuit Accounting API v3 inputs.

| Command | What it does |
| --- | --- |
| `bun run beep quickbooks-online generate` | Compiles the pinned Intuit Accounting API v3 JSON inputs and curated corrections offline into spec/inventory.json, QuickBooksOperations.schema.ts, QuickBooksOperations.service.ts and the wire contract manifest. |
| `bun run beep quickbooks-online check-coverage` | Reads spec/inventory.json and verifies a unique 1-to-1 reconciliation against public operation exports and wire contract test entries, failing on any missing, uninventoried or duplicate operation. |
| `bun run beep quickbooks-online check-drift` | Recompiles the pinned upstream inputs and curations in memory and compares the inventory and generated TypeScript files byte-for-byte against disk, reporting any new, removed or drifted operations. |

### `bun run beep release`

Releases: cut one, and check the tag a production deploy starts from

| Command | What it does |
| --- | --- |
| `bun run beep release cut` | Cut a release; Benjamin asks for it. `major` or `minor` makes `release/<major>.<minor>` from `main`, `patch` tags the next patch on the release branch it is run on; it sets the app's version, writes the notes, runs `check:full`, commits and makes an annotated tag. Nothing is pushed: it prints the one push that sends branch and tag together (`docs/releasing.md`). `bun run beep release verify <tag>` says whether a tag may deploy |
| `bun run beep release verify` | Whether a tag may deploy production: an annotated v<major>.<minor>.<patch> on origin/release/<major>.<minor> |
| `bun run beep release verify-head` | Whether the head of a release branch carries a release tag that may deploy production; none is not an error |

### `bun run beep schema-idioms`

The generated effect/Schema index and advisory schema field hints: `index` summarizes the index of installed Effect schemas, `index --write` regenerates it, and `index --check` checks for drift. `lookup <topic>` prints a slice (string, number, bigint, date, other, collections, constructors, getters). `hint <file>` gives advisory hints for TypeScript schema fields whose names suggest a richer value

| Command | What it does |
| --- | --- |
| `bun run beep schema-idioms index` | Summarise, regenerate (--write) or check (--check) the generated effect/Schema index under the schema-first skill |
| `bun run beep schema-idioms lookup` | Print the effect/Schema index slice for a wire type or role |
| `bun run beep schema-idioms hint` | Print advisory hints for schema fields whose name reads as a richer value; hints never fail the command |

### `bun run beep effect-idioms`

The generated index of installed Effect modules grouped by need: `index` summarizes installed Effect modules by need, `index --write` regenerates the index, and `index --check` checks for drift. `lookup <need>` prints one slice, and an unknown need lists the 22 choices

| Command | What it does |
| --- | --- |
| `bun run beep effect-idioms index` | Summarise, regenerate (--write) or check (--check) the generated Effect module index under the effect-first skill |
| `bun run beep effect-idioms lookup` | Print the Effect module index slice for one need |

### `bun run beep scratch`

The scratchpad: experiments tried against the repository's packages, apart from every check

| Command | What it does |
| --- | --- |
| `bun run beep scratch check` | No install inside an experiment, a note for each, and the type-checker with the Effect diagnostics over all of them |
| `bun run beep scratch drop` | End an experiment that is not pursued: delete its folder and log what it taught |
| `bun run beep scratch graduate` | End an experiment whose code moved into a package: delete its folder and log it |
| `bun run beep scratch lint` | Lint the scratchpad with the repository's browser and atom rules |
| `bun run beep scratch list` | The open experiments with their age and size, and the log of the ended ones |
| `bun run beep scratch new` | Start an experiment in its own folder of the scratchpad, `scratchpad/experiments/<name>`, from a template whose test already passes. `bun run beep scratch test [name]` runs the experiments' tests, or one experiment's folder only (Vitest, Node); `bun run beep scratch check` holds the scratchpad's own rules (no install inside an experiment, a note for each) and runs the type-checker with the Effect diagnostics; `bun run beep scratch list` shows what is open with its age; `bun run beep scratch serve experiments/<name>` serves a screen on the first free port from 5273; `bun run beep scratch graduate <name> --to <path> --learned "<line>"` or `bun run beep scratch drop <name> --learned "<line>"` ends one. `bun run check` and CI apply the repository formatter, the shared Effect diagnostics and the source laws to experiments (`docs/scratchpad.md`) |
| `bun run beep scratch serve` | Serve the scratchpad's pages with its own Vite server (scratchpad/vite.config.ts), for an experiment with a page |
| `bun run beep scratch test` | Run every experiment's tests, or one experiment's only |

### `bun run beep secrets`

Write secrets directly to 1Password and print their receipts.

| Command | What it does |
| --- | --- |
| `bun run beep secrets capture-page` | Blur and read a value shown once in the hidden agent browser, store it in 1Password, conceal it in the page, then print its receipt. |
| `bun run beep secrets generate-password` | Generate and store a password in 1Password, then print its receipt after read-back. |
| `bun run beep secrets import-qr` | Store a TOTP enrollment QR from a local image, then print its receipt after read-back. |
| `bun run beep secrets mint-github` | Mint a one-hour GitHub App installation token for one repository, narrowed to the permissions given (metadata read by default), then store and verify it in 1Password. |
| `bun run beep secrets mint-cloudflare` | Mint an expiring Cloudflare token for one account and the permission groups given, then store and verify it in 1Password. |
| `bun run beep secrets paste` | Accept one copy and paste on a private display in a masked KDE dialog, then print its receipt. |

### `bun run beep scripts`

The root scripts that go, and the commands that take their place

| Command | What it does |
| --- | --- |
| `bun run beep scripts rewrite` | Make each mention of a root script that goes (`bun run docs:check`) the line that runs its command from the root (`bun run beep docs check`), in the files given, from the repository's root. The 97 names and their commands are `RemovedScripts.data.ts`. A `--` that handed the script its words goes, and one its command hands on to turbo stays; where a text named the command again in brackets beside the mention, the brackets go. Without `--write` it names each file and how many mentions it holds; with it, it writes them. It is the codemod of the sweeps that rename them: a sweep is its output alone (`docs/standards/sweeps.md`). |

### `bun run beep vendor`

The kit packages vendored from beep-effect, and the Alchemy packages kept as files

| Command | What it does |
| --- | --- |
| `bun run beep vendor check` | Every vendored kit file still matches the hash recorded when it was copied |
| `bun run beep vendor sync` | Copy the used subset of beep-effect's kit packages from one commit, and record it |
| `bun run beep vendor alchemy` | The Alchemy packages kept as files in vendor/alchemy |
| `bun run beep vendor alchemy check` | Check that the Alchemy packages kept as files match their hashes recorded in sources.json, and that the overrides, workspaces, lockfile and README agree |
| `bun run beep vendor alchemy repin` | Move the Alchemy packages kept as files in `vendor/alchemy` to another commit of the library's `main`, or of one of its pull requests (`pr:<number>` for its head, `pr:<number>:<commit>`; `sources.json` then names the pull request): the files, the root `overrides`, the lockfile's hashes, the repository's patches to them carried to the new files (it stops on one that no longer applies, or is no longer needed), an install that is refused the library's registry, then `check:full` with nothing replayed from the cache (`vendor/alchemy/README.md`). Benjamin asks for it; it commits nothing. The root runs it as `bun run beep vendor alchemy repin <commit>`; `bun run beep vendor alchemy check` (`beep vendor alchemy check [--install]`) checks the pin as it stands. |
| `bun run beep vendor alchemy ceiling` | Say whether npm's newest Alchemy releases hold every block the code imports, the day the pin in vendor/alchemy can go; fails while one is not held. A block is a name the code reads in a module of Alchemy (`Decision` of `Domain.Decision`, `probe` of `import { probe } from "@alchemy.run/domain/Story"`), read from each file's syntax tree; a release holds it when its declarations export it, or, for a module imported for nothing more, when its `exports` open it. Each block a release does not hold is named with the file that reads it. With `--installed` it reads the releases in the root's `node_modules` instead, with no network. |

## `bun run beep agents`

Enroll a machine, schedule capture and delivery, and rebuild the coding-agent record

| Command | What it does |
| --- | --- |
| `bun run beep agents capture` | Capture the enrolled repositories' Claude Code sessions and optional T3 Code, Codex and Grok Build records into the local outbox with every secret replaced and counted, and a receipt for each source. Nothing leaves the machine |
| `bun run beep agents enroll` | Issue a writer credential using AGENT_RECORD_ADMIN (an op:// reference or injected secret) and save this machine's repository list |
| `bun run beep agents send` | Send queued runs oldest first and archive each acknowledged run |
| `bun run beep agents rebuild` | Rebuild date-partitioned Witness tables through the Worker using AGENT_RECORD_REBUILD and report unread records; --data rebuilds a local capture directory |
| `bun run beep agents erase` | Erase shared evidence by session or secret fingerprint, record a tombstone and rebuild Witness |
| `bun run beep agents view` | View one locally rebuilt session as OpenTelemetry spans. The viewer listens only on loopback and closes when the command ends |
| `bun run beep agents mcp` | Serve private briefings and read-only Witness SQL over local MCP for an enrolled repository. |
| `bun run beep agents briefing-reads` | Print confirmed briefing reads for a session or unread tool-call coverage for a UTC day. |
| `bun run beep agents build-briefings` | Build private package and skill briefings as part of a new shared Witness generation. |
| `bun run beep agents schedule` | Install the daily Linux systemd user timer for capture and send, and print its activation command |
| `bun run beep agents outcomes` | Record new first-parent main commits, their pull requests and checks for enrolled repositories |
| `bun run beep agents links` | Print private session-to-merge coverage first, followed by each link with its evidence and confidence. |
| `bun run beep agents rates` | Print private coverage and separate thirty-day rework and red-main rates by recorded Claude Code model and effort |
| `bun run beep agents replay-candidates` | Cut a replay candidate from each session linked to a merge the outcomes mark reworked or reverted, and keep it on the loop's prefix of the private bucket with AGENT_LOOP. Prints the sessions read, the candidates written, and each merge it could not judge or cut, with the reason |
| `bun run beep agents loop-proposal` | Count private replay cases of one assessed pattern against current Witness records and optionally publish the one checked change. |
| `bun run beep agents loop-weekly` | Run the weekly private review for an enrolled repository and publish a qualifying proposal. |

## `bun run beep app`

The app's own commands: its database, its dev server, its build, its checks and its journeys

| Command | What it does |
| --- | --- |
| `bun run beep app db` | The local database |
| `bun run beep app auth` | Sign-in's tables |
| `bun run beep app api` | The versioned HTTP API's own document |
| `bun run beep app dev` | The dev server |
| `bun run beep app telemetry` | The optional telemetry stack, in Docker |
| `bun run beep app build` | What runs after the build |
| `bun run beep app parity` | The spreadsheet readers' snapshots |
| `bun run beep app quickbooks-sandbox` | Run the opt-in sandbox authorization and accounting acceptance scenario |
| `bun run beep app lighthouse` | Run Lighthouse on the production build, mobile then desktop, and print what scored below 90 |
| `bun run beep app i18n` | Translations of the inventory application's messages |
| `bun run beep app journey` | The app played in a real browser |

### `bun run beep app db`

The local database

| Command | What it does |
| --- | --- |
| `bun run beep app db migrate` | Record each re-housed migration under both its folder and its old file name, so checkouts from before and after the re-housing both run none again; apply the migrations and the seeds to the local database; and write a development secret |
| `bun run beep app db reset` | Delete the local database and migrate an empty one |
| `bun run beep app db accounts` | Print seeds/accounts.sql: sign-in accounts for the seeded people, for local development |
| `bun run beep app db make-migrations` | Generate a named migration or check that the declarations, snapshot and migrated database agree. |
| `bun run beep app db studio` | Open Studio on the local Alchemy or Vite SQLite database. |
| `bun run beep app db violations` | Count every proposed table check on a read-only SQLite database and show one failing rowid. |

### `bun run beep app auth`

Sign-in's tables

| Command | What it does |
| --- | --- |
| `bun run beep app auth schema` | Print the SQL Better Auth still needs after migrations/, or say that nothing is missing |
| `bun run beep app auth store` | Move a stage's Better Auth tables from D1 to PostgreSQL, and compare the two |
| `bun run beep app auth store copy` | Copy the stage's Better Auth tables from D1 into its empty PostgreSQL store in one transaction, then read both back and compare. |
| `bun run beep app auth store readback` | Print each table's count, identifiers and digests in D1 and in PostgreSQL, and refuse on any difference except differing values in transient rateLimit (its count and identifiers are still compared). |
| `bun run beep app auth trial` | Verify the deployed integration hostname, both Worker bindings and the trial branch. |
| `bun run beep app auth trial-available` | Verify that the authentication trial can reserve its own Alchemy stage |
| `bun run beep app auth trial-challenge` | Verify the Turnstile challenge, the closed account routes and HIBP on the integration stage |
| `bun run beep app auth trial-directory` | Run the rest of the SCIM lifecycle on the dedicated stage and read the roster back |
| `bun run beep app auth trial-email-code` | Check step 7's email-code rows on the integration stage, reading mail back through Resend |
| `bun run beep app auth trial-inbox` | Verify the controlled inbox domain and record Resend account usage. |
| `bun run beep app auth trial-keys` | Check step 17's API key rows that the stage serves over HTTP |
| `bun run beep app auth trial-operators` | Check step 12's admin rows on the integration stage's seeded accounts |
| `bun run beep app auth trial-outputs` | Read the authentication trial's identifiers from the deployed Alchemy stage |
| `bun run beep app auth trial-passkey` | Check step 8's passkey rows on the integration stage in Chromium |
| `bun run beep app auth trial-providers` | Check the configured preview Cloudflare account and free Neon organization. |
| `bun run beep app auth trial-reference` | Check step 2's OpenAPI, i18n and last-login-method rows on the integration stage |
| `bun run beep app auth trial-removed` | Verify removal of the integration stage's Cloudflare and Neon resources. |
| `bun run beep app auth trial-tokens` | Check step 15's JWT and MCP rows that need no client grant on the integration stage |

### `bun run beep app api`

The versioned HTTP API's own document

| Command | What it does |
| --- | --- |
| `bun run beep app api document` | Print the API's OpenAPI document, made from the contract with no server running |

### `bun run beep app dev`

The dev server

| Command | What it does |
| --- | --- |
| `bun run beep app dev https` | Start the dev server over HTTPS with a local certificate |
| `bun run beep app dev local` | Serve a local app at its checkout’s named HTTPS origin |
| `bun run beep app dev stack` | Run the local Inventory Workers with this checkout's current telemetry binding |

### `bun run beep app telemetry`

The optional telemetry stack, in Docker

| Command | What it does |
| --- | --- |
| `bun run beep app telemetry up` | Start the telemetry stack and wait until it answers |
| `bun run beep app telemetry down` | Stop the telemetry stack and remove it |

### `bun run beep app build`

What runs after the build

| Command | What it does |
| --- | --- |
| `bun run beep app build identity` | Fail when the production Worker bundle carries the test identity, a test layer or Better Auth's Test Utils |
| `bun run beep app build preview` | Serve the built site and its model Worker on local Alchemy providers, with the site at localhost:4173 |
| `bun run beep app build report` | Say what each chunk of the browser's build is made of, largest first |
| `bun run beep app build startup` | Profile the built Website Worker with Wrangler and record active CPU time in the job summary when run in CI |

### `bun run beep app parity`

The spreadsheet readers' snapshots

| Command | What it does |
| --- | --- |
| `bun run beep app parity record` | Record the snapshots again with the current reader, for a change you mean to make |
| `bun run beep app parity record csv` | Record csv-expected/ from every CSV input of the corpus |
| `bun run beep app parity record xlsx` | Record xlsx-expected/ from every workbook and sheet case |

### `bun run beep app i18n`

Translations of the inventory application's messages

| Command | What it does |
| --- | --- |
| `bun run beep app i18n fill` | Fill missing or stale Spanish catalog entries and check their message variables and approved vocabulary |

### `bun run beep app journey`

The app played in a real browser

| Command | What it does |
| --- | --- |
| `bun run beep app journey api-reference` | Read the signed-in member and database health from the two API reference documents |
| `bun run beep app journey browser-handoff` | Hand an Inventory session to another browser and verify that reuse is refused |
| `bun run beep app journey browser-accounts` | Switch between two accounts and sign out of the shared browser |
| `bun run beep app journey grid-keys` | Type on every data grid editor in Chromium and read back what it stored (needs CHROME_PATH) |
| `bun run beep app journey two-reviewers` | Play two reviewers on one draft in Chromium and judge both screens after a reload |
| `bun run beep app journey item-editor` | Refuse an item edit, reopen its marked box, then save a correction |
| `bun run beep app journey username` | Claim and replace a username, then verify username and email sign-in |

## `bun run beep map`

Guard application mapping requests and scrub captures

| Command | What it does |
| --- | --- |
| `bun run beep map capture` | Verify the signed-in landing after restart and record the guarded browser until Enter or EOF |
| `bun run beep map cleanup` | Reconcile records from the target's exclusive capture session |
| `bun run beep map clip` | Cut one stretch of a raw video of an interaction to a GIF with the system's ffmpeg. The video must be inside the target's raw folder; the GIF is written beside it, never over a file already there, and its path and hash are printed as a capture manifest. |
| `bun run beep map components` | Shoot each component, variant and state the target's component rules name, with hover and focus forced, inside a guarded, recorded session. Screenshots stay in the run's raw folder; the report (each entry with its screenshot's path and hash) and the design tokens read from the computed styles go to the target's map folder. |
| `bun run beep map introspect` | Send at most one GraphQL introspection request to the target, keep its dated answer or refusal in the raw folder, and refuse every later run. |
| `bun run beep map operations` | Read a saved capture and bundles, group GraphQL operations by root fields and document hash, type them against the kept schema, and list rejected operations and unused root fields. Sends no request. |
| `bun run beep map query` | Run one DuckDB SQL statement over the map store's tables (states, transitions, components, operations, shapes) and print the rows as JSON. The tables are those map validate last rebuilt; the statement can read no file and write none. Sends no request. |
| `bun run beep map record` | Open the guarded browser headed and paused in Playwright's inspector to record a flow, with the target's lock held. The browser and the inspector open on the hidden X display APP_MAP_HIDDEN_DISPLAY names; --sign-in-on-screen puts the inspector on your screen. Prints the run's folder, which holds the trace and the refusals. |
| `bun run beep map routes` | List every route the app is known to have: the routes the walk's states are on (Reached), the routes a state links to or a saved bundle names that no state is on (Unreached), and those the target denies or never records (Denied), each with where it was seen. Sends no request. |
| `bun run beep map scrub` | Read har, streams and secrets from stdin. With --manifest, read only {"secrets":[...]} from stdin and verify the saved files before printing the scrubbed bundle. |
| `bun run beep map shapes` | Write a JSON Schema and an Effect v4 Schema module for each route's JSON bodies on the API host, and an OpenAPI document for its HTTP routes, to the target's map folder. |
| `bun run beep map stack` | Name a target app's stack from a saved capture and bundles, each finding with its evidence. Sends no request to the target: the only requests are the pinned rules, fetched once into the cache, and one DNS query per apex host. |
| `bun run beep map state` | Record the screen a driver's accessibility snapshot shows as a state of the walk's graph (route template, open dialog or menu, selected tabs, hash of the normalised snapshot), with the action that led to it. Prints the state and whether it is new. Sends no request. |
| `bun run beep map test` | Run a target's Playwright specs behind its guard: one worker, a trace of every test, the system's Chrome, the target's lock held. Specs import test and expect from @beep/app-map/playwright. |
| `bun run beep map validate` | Check the target's map store: every file is a part a map command writes and decodes with its schema; no HAR, trace, video, screenshot, clip, session file or browser profile sits in it; no HAR, trace, video, session file or browser profile is among the repository's tracked files outside a fixture folder; no raw file it names is inside a repository; and no value of the target's secrets is in it. When nothing is found, rebuilds the tables (tables/*.json) and writes the capture manifest (manifest.json). Prints the report; fails when it lists a finding. Sends no request. |

### `bun run beep map capture`

Verify the signed-in landing after restart and record the guarded browser until Enter or EOF

| Command | What it does |
| --- | --- |
| `bun run beep map capture check-owner` | Check exclusive ownership with an offline, temporary browser profile. A line or EOF closes it. |

### `bun run beep map cleanup`

Reconcile records from the target's exclusive capture session

| Command | What it does |
| --- | --- |
| `bun run beep map cleanup inspect` | List pending requests and last confirmed versions from the local journal. |

## `bun run beep ontology`

The ontology's own commands: write its generated files, run the reasoner and print vocabulary definitions

| Command | What it does |
| --- | --- |
| `bun run beep ontology write` | Write the generated Turtle files into the package from the kernel's vocabulary |
| `bun run beep ontology reason` | Gate 9: run the reasoner on the generated ontology and each fixture, with the pinned ROBOT |
| `bun run beep ontology definitions` | Print the vocabulary's named entries and their definitions as JSON |
| `bun run beep ontology browser-index` | Generate the public ERP taxonomy index as JSON for the standalone reference app |

## `apps/inventory`'s scripts

| Script | What it does |
| --- | --- |
| `bun run --cwd apps/inventory auth:schema` | `bun run beep app auth schema`: Print the SQL Better Auth still needs after migrations/, or say that nothing is missing |
| `bun run --cwd apps/inventory build:report` | `BUNDLE_REPORT=1 vite build`; then `bun run beep app build report`: Say what each chunk of the browser's build is made of, largest first |
| `bun run --cwd apps/inventory build` | `tsc -b --builders 2 --checkers 1`; then `vite build`; then `bun run beep app build identity`: Fail when the production Worker bundle carries the test identity, a test layer or Better Auth's Test Utils |
| `bun run --cwd apps/inventory check` | Runs `tsrs -b --fast` |
| `bun run --cwd apps/inventory db:check` | `bun run beep app db make-migrations --check`: Generate a named migration or check that the declarations, snapshot and migrated database agree. |
| `bun run --cwd apps/inventory db:make-migrations` | `bun run beep app db make-migrations`: Generate a named migration or check that the declarations, snapshot and migrated database agree. |
| `bun run --cwd apps/inventory db:migrate` | `bun run beep app db migrate`: Record each re-housed migration under both its folder and its old file name, so checkouts from before and after the re-housing both run none again; apply the migrations and the seeds to the local database; and write a development secret |
| `bun run --cwd apps/inventory db:reset` | `bun run beep app db reset`: Delete the local database and migrate an empty one |
| `bun run --cwd apps/inventory db:studio` | `bun run beep app db studio`: Open Studio on the local Alchemy or Vite SQLite database. |
| `bun run --cwd apps/inventory dev:https` | `bun run beep app db migrate`: Record each re-housed migration under both its folder and its old file name, so checkouts from before and after the re-housing both run none again; apply the migrations and the seeds to the local database; and write a development secret; then `bun run beep app dev https`: Start the dev server over HTTPS with a local certificate |
| `bun run --cwd apps/inventory dev:portless` | `bun run beep app db migrate`: Record each re-housed migration under both its folder and its old file name, so checkouts from before and after the re-housing both run none again; apply the migrations and the seeds to the local database; and write a development secret; then `bun run beep app dev local inventory-vite`: Serve a local app at its checkout’s named HTTPS origin |
| `bun run --cwd apps/inventory dev` | `bun run beep app dev local inventory-vite`: Serve a local app at its checkout’s named HTTPS origin |
| `bun run --cwd apps/inventory doc-findings` | `bun run beep laws doc-findings`: Reads the package's cached documentation model once and writes each documentation law's findings beside it (`.data/docs/<law>.json`), as `laws <law> --local` does for one law; each law prints under its own name, and the run fails when any of them could not extract. It is each package's `doc-findings` task, which `laws doc-ledgers` checks, with no place allowed |
| `bun run --cwd apps/inventory doc-inputs` | `bun run beep docs model --package . --inputs-only --use-prepared-inputs`: Read every package under `packages/` and `apps/` (or the one `--package` names, by folder or name) from its syntax trees with ts-morph, never importing a module, and write the documentation model to `.data/docs/model.json` (one package: `.data/docs/<folder with - for />.json`; `.data/` is git-ignored): a record for each module and for each export, namespace and member, its block split into lead, When to use, Details and Gotchas, its `**Example** (Title)` fences, its tags and its links resolved to a record. A model whose sources are unchanged is not written again unless `--force`; each link that resolves to no record is printed with its file and line. What in a block breaks the layout is kept in its record's diagnostics, an example heading with the title inside the bold among it. Fails only when a package cannot be read. |
| `bun run --cwd apps/inventory docs:model` | `bun run beep docs model --package . --force --use-prepared-inputs`: Read every package under `packages/` and `apps/` (or the one `--package` names, by folder or name) from its syntax trees with ts-morph, never importing a module, and write the documentation model to `.data/docs/model.json` (one package: `.data/docs/<folder with - for />.json`; `.data/` is git-ignored): a record for each module and for each export, namespace and member, its block split into lead, When to use, Details and Gotchas, its `**Example** (Title)` fences, its tags and its links resolved to a record. A model whose sources are unchanged is not written again unless `--force`; each link that resolves to no record is printed with its file and line. What in a block breaks the layout is kept in its record's diagnostics, an example heading with the title inside the bold among it. Fails only when a package cannot be read. |
| `bun run --cwd apps/inventory encoded:write` | `bun run beep laws encoded --write --package .`: Each schema's written-out Encoded is compared with its own by a generated type test (`docs/standards/schema-first.md`, SF-9). `--write` writes every package's; each package's turbo task `encoded:write` runs `--write --package .` before its own type-check, tests and build |
| `bun run --cwd apps/inventory examples:write` | `bun run beep docs examples --write --package .`: Every `ts` fence of a doc block in a package's `src` is written out under its `test/doc-examples/`, git-ignored, so the package's type-check checks it and its tests run it, each `// =>` line an assertion on the value of the expression it trails; a fence opened `ts check` is type-checked only, one opened `ts broken` is left out while it fails (`docs/laws.md`). `--write` writes every package's; each package's turbo task `examples:write` runs `--write --package .` before its own type-check, tests and build. Fails on a `// =>` line that trails nothing it can assert |
| `bun run --cwd apps/inventory grid:keys` | `bun run beep app journey grid-keys`: Type on every data grid editor in Chromium and read back what it stored (needs CHROME_PATH) |
| `bun run --cwd apps/inventory lighthouse` | `bun run beep app lighthouse`: Run Lighthouse on the production build, mobile then desktop, and print what scored below 90 |
| `bun run --cwd apps/inventory lint:shadcn` | Runs `oxlint --disable-nested-config --deny-warnings -c ../../.oxlintrc.shadcn.jsonc src/web` |
| `bun run --cwd apps/inventory lint` | Runs `oxlint --quiet; lint=$?; oxlint --disable-nested-config --deny-warnings -c ../../.oxlintrc.shadcn.jsonc src/web && exit $lint` |
| `bun run --cwd apps/inventory predev` | `bun run beep app db migrate`: Record each re-housed migration under both its folder and its old file name, so checkouts from before and after the re-housing both run none again; apply the migrations and the seeds to the local database; and write a development secret |
| `bun run --cwd apps/inventory pregrid:keys` | `bun run beep app db migrate`: Record each re-housed migration under both its folder and its old file name, so checkouts from before and after the re-housing both run none again; apply the migrations and the seeds to the local database; and write a development secret |
| `bun run --cwd apps/inventory preview` | `bun run build`; then `bun run beep app dev local inventory-preview`: Serve a local app at its checkout’s named HTTPS origin |
| `bun run --cwd apps/inventory quickbooks:sandbox` | `bun run beep app quickbooks-sandbox`: Run the opt-in sandbox authorization and accounting acceptance scenario |
| `bun run --cwd apps/inventory telemetry:down` | `bun run beep app telemetry down`: Stop the telemetry stack and remove it |
| `bun run --cwd apps/inventory telemetry` | `bun run beep app telemetry up`: Start the telemetry stack and wait until it answers |
| `bun run --cwd apps/inventory test:all` | Runs `vitest run` |
| `bun run --cwd apps/inventory test:live` | Runs `vitest run --project live` |
| `bun run --cwd apps/inventory test:slow` | Runs `vitest run --config vitest.slow.config.ts --project slow` |
| `bun run --cwd apps/inventory test:watch` | Runs `vitest` |
| `bun run --cwd apps/inventory test` | Runs `vitest run --project fast` |
| `bun run --cwd apps/inventory two-reviewers` | `bun run beep app journey two-reviewers`: Play two reviewers on one draft in Chromium and judge both screens after a reload |
| `bun run --cwd apps/inventory typecheck:tsc` | Runs `effect-tsgo tsc -b` |
| `bun run --cwd apps/inventory typecheck` | Runs `tsrs -b --fast` |

More on these lines:

- **`check`**: Type-check with tsrs plus the Effect diagnostics (`typecheck` is the same)
- **`lint`, `lint:shadcn`**: oxlint and the design-system lint; `lint:shadcn` alone. Fixes: `docs/kit.md` "The two design lints"
- **`test`, `test:slow`, `test:live`, `test:all`**: The fast tests, the slow ones, the one that calls a real service, all three
- **`dev:https`**: Optional. The dev server over HTTPS with a local certificate (mkcert), so an `https:` origin, Secure cookies and HSTS behave as deployed
- **`build:report`**: The browser's build, then each chunk's makeup by package, largest first (`-- index` for one chunk); the treemap is `.scratch/bundle/client.html`
- **`lighthouse`**: Lighthouse on the production build, mobile and desktop. `-- /path` for another page. Prints the scores and every audit that scored below 100
- **`auth:schema`**: After a change to Better Auth's options, prints the migration it still needs
- **`grid:keys`**: Types on every data grid editor in Chromium and reads what is stored (needs `CHROME_PATH`); by hand, after a change to the grid. The app CLI's `journey grid-keys`
- **`two-reviewers`**: Two reviewers on one draft in Chromium, judged on both screens after a reload (needs `CHROME_PATH`); `-- --expect chosen` runs the model-backed group undo on a fresh local Alchemy stack, as CI runs it. `-- --expect former` exercises the pre-cutover expectation on plain Vite (`bun run --cwd apps/inventory dev`). The app CLI's `journey two-reviewers`

## `apps/model`'s scripts

| Script | What it does |
| --- | --- |
| `bun run --cwd apps/model check` | Runs `tsrs -p tsconfig.json && tsrs -p tsconfig.test.json` |
| `bun run --cwd apps/model doc-findings` | `bun run beep laws doc-findings`: Reads the package's cached documentation model once and writes each documentation law's findings beside it (`.data/docs/<law>.json`), as `laws <law> --local` does for one law; each law prints under its own name, and the run fails when any of them could not extract. It is each package's `doc-findings` task, which `laws doc-ledgers` checks, with no place allowed |
| `bun run --cwd apps/model doc-inputs` | `bun run beep docs model --package . --inputs-only --use-prepared-inputs`: Read every package under `packages/` and `apps/` (or the one `--package` names, by folder or name) from its syntax trees with ts-morph, never importing a module, and write the documentation model to `.data/docs/model.json` (one package: `.data/docs/<folder with - for />.json`; `.data/` is git-ignored): a record for each module and for each export, namespace and member, its block split into lead, When to use, Details and Gotchas, its `**Example** (Title)` fences, its tags and its links resolved to a record. A model whose sources are unchanged is not written again unless `--force`; each link that resolves to no record is printed with its file and line. What in a block breaks the layout is kept in its record's diagnostics, an example heading with the title inside the bold among it. Fails only when a package cannot be read. |
| `bun run --cwd apps/model docs:model` | `bun run beep docs model --package . --force --use-prepared-inputs`: Read every package under `packages/` and `apps/` (or the one `--package` names, by folder or name) from its syntax trees with ts-morph, never importing a module, and write the documentation model to `.data/docs/model.json` (one package: `.data/docs/<folder with - for />.json`; `.data/` is git-ignored): a record for each module and for each export, namespace and member, its block split into lead, When to use, Details and Gotchas, its `**Example** (Title)` fences, its tags and its links resolved to a record. A model whose sources are unchanged is not written again unless `--force`; each link that resolves to no record is printed with its file and line. What in a block breaks the layout is kept in its record's diagnostics, an example heading with the title inside the bold among it. Fails only when a package cannot be read. |
| `bun run --cwd apps/model encoded:write` | `bun run beep laws encoded --write --package .`: Each schema's written-out Encoded is compared with its own by a generated type test (`docs/standards/schema-first.md`, SF-9). `--write` writes every package's; each package's turbo task `encoded:write` runs `--write --package .` before its own type-check, tests and build |
| `bun run --cwd apps/model examples:write` | `bun run beep docs examples --write --package .`: Every `ts` fence of a doc block in a package's `src` is written out under its `test/doc-examples/`, git-ignored, so the package's type-check checks it and its tests run it, each `// =>` line an assertion on the value of the expression it trails; a fence opened `ts check` is type-checked only, one opened `ts broken` is left out while it fails (`docs/laws.md`). `--write` writes every package's; each package's turbo task `examples:write` runs `--write --package .` before its own type-check, tests and build. Fails on a `// =>` line that trails nothing it can assert |
| `bun run --cwd apps/model lint` | Runs `oxlint --quiet src test` |
| `bun run --cwd apps/model test:slow` | Runs `vitest run --project slow` |
| `bun run --cwd apps/model test` | Runs `vitest run --project fast` |

More on these lines:

- **`check`**: Type-check with tsrs plus the Effect diagnostics, the code and the tests
- **`lint`**: oxlint on `src` and `test`
- **`test`, `test:slow`**: The fast tests (the Worker's `fetch` called in process, on the memory host), and the slow ones (the D1 client on a test database)

Agents deploy staging, previews and the GitHub stack. Use Alchemy or the API first for deploys and account
settings and record changes in the goal plan. `bunx alchemy deploy --stage <name>` runs the stack in
`packages/infra`. `bun run beep infra setup --dry-run` prints the setup steps and starts no tool.
Production releases (including `bun run beep release cut`) and production data exports require Benjamin's
approval. See [Releasing and deploying](releasing.md) and [the standing rule](../CLAUDE.md#how-we-work).

If you add or remove a dependency, do it with `bun add` or `bun remove` in the workspace that uses it
(`bun add --cwd apps/inventory <name>`); `bun.lock` at the root is the only lockfile of the workspaces, and `bunfig.toml` keeps one
hoisted `node_modules`. A dependency more than one package uses has its version once, in the `catalog` of the root's
package.json, and each package.json says `"catalog:"` (`docs/sync-commands.md`, "One place for a shared version");
`bun run beep deps lint` refuses one written as a version. The one other lockfile is the scratchpad's (`scratchpad/bun.lock`, committed), for the
libraries an experiment added: the scratchpad is no workspace, and a library the root already has never goes there.

**A second dev server.** Run `bun run dev` in its worktree and open the checkout's HTTPS URL. Portless shares the
HTTPS listener across checkouts and chooses a separate upstream port for each app. Wait for a response on that
origin from `/api/v1/system/status` (a 401 also confirms it is listening). Stop the app with Ctrl-C in its
terminal. See [Local development in a worktree](local-development.md) for prerequisites, previews and ports.
Never `pkill -f` or `pgrep -f` a string that is also in the command you are typing (`pkill -f vite`): it matches your
shell. After a change to `migrations/20261118191225_0001_init/migration.sql`, a copy that has run plain Vite needs `bun run db:reset` once, and
one that has run `bun run dev` needs `.alchemy/state` and `.alchemy/local` deleted once.

**Running with AI turned off**, without opening `apps/inventory/.dev.vars`: back it up, append the override (a later line
wins), run, and put the backup back. From `apps/inventory`:
`cp .dev.vars .dev.vars.backup && printf '\nAI_ENABLED=false\n' >> .dev.vars`, then
`bun run dev` (lightweight Inventory; run `bun run dev` from the root for the Alchemy stack). Afterwards, run
`mv -f .dev.vars.backup .dev.vars`. On the printed origin, `/api/v1/system/status`
then reports `"available": false` and "AI_ENABLED is set to false". The shell does not reach the Worker while
`.dev.vars` exists: wrangler reads `CLOUDFLARE_INCLUDE_PROCESS_ENV` only when it falls back to `.env` files
(`getVarsForDev` in wrangler 4.161), so `CLOUDFLARE_INCLUDE_PROCESS_ENV=true AI_ENABLED=false` changes nothing here.
