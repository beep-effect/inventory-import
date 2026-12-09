---
type: History
title: "check-selection step 3a: every law task names its inputs"
description: The acceptance box "every law task names its inputs or is listed by name as reading everything", built as the law `law-inputs:check`, with the inputs given to the laws that named none and the gaps report 03 found closed for the uncached laws.
---

# Step 3a: every law task names its inputs

The lane built one acceptance box of the [SPEC](../SPEC.md): "Every law task names its inputs or is listed by name as
reading everything; `bun run check` refuses a law task with neither." Nothing of law selection itself was built. It
works from the exploration's report 03, "What each law reads" (branch `check-selection/research-law-inputs`), read
against each law's source before a set was written.

## What was built

- **The list.** `WholeTreeLaw` (`packages/tooling/tool/cli/src/commands/Check/WholeTreeLaws.schema.ts`), a
  `LiteralKit` of the seven law tasks that name no inputs because what they read is the whole tree, and
  `wholeTreeReasons`, each one's reason: `configs:check` and `scratch:check` (type-aware programs),
  `scripts:check` (the name of every file), `tracked-ignored:check` (git's index against every ignore rule),
  `private-paths:check` (any text file), `patches:check` (the installed packages) and `ledger-laws:check` (a
  container).
- **The law.** `bun run beep laws law-inputs` (`law-inputs:check`, `Laws/LawInputs.check.ts`) reads the root's
  `turbo.json` and the tooling package's, takes their law tasks as `rootLaws` does, and refuses a law task with no
  `inputs` (or an empty list) that is not listed, a listed task that names inputs, and a listed name that is no law
  task. Each refusal names the file and the task and says what to write. Its own task is cached on the root's
  `turbo.json` and `src/**` (turbo adds the package's own two). `check laws` and `bun run check` reach it as every
  other task of the tooling package's `turbo.json`, through `rootLaws`.
- **Inputs for the eleven that named none** (`alchemy`, `direction-classes`, `locale-format`, `plural-helpers`,
  `schema-messages`, `fast-refresh`, `internals`, `logging-privacy`, `switch`, `words`, `doc-ledgers`). Their `cache`
  settings are unchanged.
- **The gaps of the uncached laws.** The kit's manifests (`packages/foundation/**/vendor.json`) for the 23 laws whose
  spec has `leavesHashedKit` and named none; the ledger and every `{apps,packages}/**/package.json` (the ledger's
  routing to a package's part reads them) for `readonly`, `test-asserts`, `option-identity`, `literal-aliases`,
  `test-bodies` and `diagnostics`; the manifests for `comment-paths`, `provenance`, `unrun-examples`, `or-die`,
  `unchecked`, `unions` and `waits`; and for `assertions` its two ledgers, the kit's manifests, the manifests and the
  decision files an approval may name (`decisions/*.md`, `{explorations,goals}/*/decisions/*.md`).
- Not touched: `collections:check`, `model-inputs:check`, `imports:check` and `docs:check`, which
  `fix/cached-laws-name-what-they-read` changes. Their entries are byte for byte as on `main`.

## Where the sets depart from report 03

- **`scratch:check`** is not in the report (added after `7b8329955`) and named no inputs. It type-checks every
  experiment, which reaches any workspace by an import and the installed types, and walks each experiment's folder on
  disk, ignored files included: listed as reading the whole tree, beside `configs:check`. Naming it promises'
  type-aware set and `scratchpad/**` is the other answer (below).
- **`doc-ledgers:check`** reads no ledger: a documentation law has none (`DocLaw.task.ts`, `documentationLedgers`).
  It reads the `.data/docs/<law>.json` its `doc-findings` dependencies wrote, whose hashes turbo puts in its own, and
  each workspace's `package.json` and `tsconfig.json` to find the packages with a model. Its inputs are those two and
  `src/**`, not "the documentation ledgers". The root's comment that said it compared "every ledger shard and Git
  history" is rewritten.
- **`direction-classes`** reads the words law's files (`isWordsRead`), not every code file: its set is the code under
  `apps/`, `packages/` and `scratchpad/`, with the manifests, the kit's manifests and its ledger.
- **`locale-format`, `plural-helpers`, `schema-messages`** leave out the code of the folders their specs leave out
  (`vendor/`, `packages/infra/`, `apps/inventory/cli/`, `apps/docs/`, `.codex/`), but not `packages/tooling/`: a
  negation there would take out the law's own `src/**`.
- **`internals`** reads export targets by existence anywhere in a workspace; every target written today is under
  `src/`, `test/` or `cli/src/` (read from every manifest's `exports`), so the set is the manifests, `vendor.json` and
  `{src,test}/**`. A target written elsewhere would be read without being an input.
- **`switch`** takes `try:check`'s code set. The old comment ("scans even tracked files that Turbo would omit") said
  so of a tracked file git ignores, which `tracked-ignored:check` refuses.

## Measured

On tbk-worker, 2026-12-06, at the lane's tree:

- `bun run beep laws law-inputs` on this tree: OK, 96 law tasks (91 in report 03; since then `law-inputs`, `scratch`,
  `scratch-lint`, `scratch-tests` and `schema-operations` were added). Three runs, wall time 0.72 s, 1.14 s and 0.78 s.
- Before the inputs were written, the same law on this tree refused `scratch:check` alone, once the eleven had sets:
  that is how the law found the one task report 03 did not list.
- `turbo run … --dry=json` over the nine newly named tooling laws and `doc-ledgers:check`: each task hashes files
  (alchemy 553, doc-ledgers 574, fast-refresh 1509, internals 3592, locale-format 3765, logging-privacy 3840, switch
  3840, words 3866, direction-classes 3872), so every new glob parses and reaches files. Which files they are was not
  compared with what each law opens.
- The law's tests (`test/LawInputs.test.ts`, four: three on fixtures, one that the real `turbo.json` passes), and
  `TurboCache`, `CheckPackages`, `ConfigSync`, `CheckProfile`, `CommandsPage`, `CheckRoot`, `CheckChanged.property`,
  `Ci` and `Help`: all passed. The CLI's type check (`tsrs -p tsconfig.test.json`) and lint passed.
- `TurboCache.test.ts` holds that only `LedgerLaw`'s tasks say "compared with main's" in `turbo.json`; the locale laws'
  new comments first said it and failed that test, so they say "held against main's".
- `bun run beep docs check`: OK, after the laws page's entry was moved to where it sorts.

## Not checked

- No turbo hash was compared before and after a change to a newly named file: whether each glob reaches what the law
  reads is read from the source, not seen in a hash.
- That an input set is the files a law really reads is not held by the new law: it holds only that a set is named.
- `bun run check` and `check:changed` whole were not run; the laws that could name the lane's files were run one by
  one. Those that failed (`literal-case`, `literal-aliases`, `test-bodies`, `test-asserts`, `readonly`, `throw`, `try`,
  `tags`, `decision-pointers`, `config-sync`) failed on files of `packages/access`, `packages/drivers` and
  `.syncpackrc.json` that `main` already holds red; none names a file of this lane.
