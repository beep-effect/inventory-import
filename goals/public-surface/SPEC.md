---
type: Goal
title: "Public surface and internals"
description: "An exhaustive audit of every workspace package against Effect's pattern of a small public surface over a private internal/ folder, as our answered decisions adapt it: each rule written down with its check, every place that breaks one counted by a law, fixed one family of packages at a time, and held at zero by bun run check."
status: active
from: explorations/ideal-architecture
---

# Public surface and internals

Benjamin asked on 2026-12-03: "[Effect] has this pattern to keep their public API organized & clean keeping internals
in a `./internal` directory. We've been following this pattern but I want to do an audit of our modules & packages to
ensure we're following this pattern consistently. Create a new goal packet for a comprehensive & exhaustive
repository wide audit to ensure we are following this pattern to the best standard possible." A goal he asks for by
name needs no brief ([ideal-architecture DECISIONS.md](../../explorations/ideal-architecture/DECISIONS.md), "goals
without a brief"). Its decisions go in that exploration's `decisions/`, which already holds every decision on
`internal/` and `exports`. [PLAN.md](PLAN.md) has the steps.

The reference is Effect v4 at `~/YeeBois/references/effect/effect` (`63930ca60f` when this packet was scouted).
A scout on 2026-12-03 at `e4bdf664` read Effect, our rules and all 35 workspaces. A completeness critic then checked
its results and refuted two of them. What it found is in
[history/2026-12-03-scout.md](history/2026-12-03-scout.md). The counts below come from there and are a first count,
not the audit.

## What is there today

- **30 `internal/` folders in 27 of 35 workspaces**, four of them nested under a module (`catalog-domain`'s
  `Review/internal/`, `@beep/schema`'s `LiteralKit/internal/` and `SchemaUtils/internal/`, and the CLI's
  `commands/Laws/internal/` with 43 files). `@beep/identity`'s holds a `generated/` folder.
- **15 export keys open a file under `internal/`**: `access-host` 2, `catalog-host` 4, `catalog-web` 9. The rule
  says `internal/` is never exported ("file naming", 2026-11-18), and no law checks it. Six of the 15 keys exist so
  that the package's own tests can import the file by its package name.
- **No package has a `null` entry in `exports`.** Effect closes every `internal/` folder with one
  (`"./internal/*": null`, and `"./http/FindMyWay/internal/*": null` for a nested one). A pattern key's `*` matches
  across `/`, so `"./*.handler"` would export `src/internal/x.handler.ts`. No file is exposed this way today; nothing
  stops one being added.
- **Two workspaces have no `exports` field at all**, `apps/inventory` and `packages/patches`, so every file in them
  resolves (`@inventory/app/src/server/App.layer.ts` does).
- **Four public files re-export from `internal/`** (one of them vendored), which Effect never does. Effect re-declares each export with its
  type, so a public signature never names an internal type. One public signature does name one:
  `makeBetterAuthClient` takes `BrowserClient`, declared in `src/internal/browserClient.ts`. Of the public files, 44
  import types from `internal/`; nobody has yet checked how many of those types reach an exported signature.
  fallow's `private-type-leaks` rule is off, with 612 warnings waiting for triage ([fallow decisions](../../explorations/fallow/DECISIONS.md)).
- **Four `./index` keys and folder barrels made of `export *`**, all in the vendored packages (`@beep/identity`,
  `@beep/schema`, `@beep/utils`, `@beep/types`). Effect denies `./index` and generates its barrels.
- **Names inside `internal/` follow no rule.** Effect uses one camelCase file per module (`internal/effect.ts`). Here
  `internal/` holds camelCase, PascalCase (`TestAccounts.ts`) and nine files with kind endings (`ApiSegment.schema.ts`,
  `People.atoms.ts`).
- **17 workspaces lack `src/internal/identity.ts`**, though the identity decision assumes every package has one.

## Objective

Every workspace package keeps a public surface over a private inside that follows Effect's pattern, except where an
answered decision adapts it. That rule is written down once, rule by rule, each with its check. A law reads every
package and names each place that breaks a rule. It starts with a ledger that only falls, and the goal closes with
the ledger empty and the law refusing any new break in `bun run check`. Nothing a person sees or has stored changes.

## Non-goals

- **Reopening an answered decision on our own account.** Our exports by pattern key (module-taxonomy decision 25b),
  kind endings outside `internal/` ("file naming", 2026-11-18), no barrels (module-taxonomy decision 33) and the UI
  packages without `internal/` ([internal/ is no exemption in a UI package](../../explorations/ideal-architecture/decisions/2026-11-29-internal-is-no-exemption-in-a-ui-package.md))
  are departures from Effect made on purpose. The audit lists each with its decision. Reopening one is
  Benjamin's call.
- **Moving the UI packages' `internal/` files.** That is [ui-grammar](../ui-grammar/PLAN.md)'s steps 11 to 13
  (`access-web`, `catalog-web`, the app's web folder). Step 11 merged on 2026-12-03 (#711), after the scout, and
  left `access-web`'s `internal/` holding `identity.ts` alone. This goal counts the rest and closes only when steps
  12 and 13 have.
- **Editing a vendored file.** `@beep/identity`, `@beep/schema`, `@beep/utils`, `@beep/types` and the kit's
  vendored components and hooks are beep-effect's; `bun run beep vendor check` pins their exports. What breaks a rule
  there goes into an upstream note, and sending it is Benjamin's.
- **Stability tags and stripped declarations.** Effect's `@stability` leak check and its `stripInternal` build
  apply to published packages. Nothing here is published or emits: every `package.json` is `private: true`,
  `tsconfig.base.json` says nothing emits, and `apiStabilityLeak` is off. The rules list says so with the evidence;
  these two rules are not adopted.
- **Any change to what the code does**, to a sentence a person reads, or to a stored row or identity string.

## Constraints

- **Answered decisions bind.** Where Effect and a decision disagree, the decision holds and the audit names it. In
  particular, a UI package's `internal/` holds `identity.ts` and nothing else, and in a UI package private means
  only "not in `exports`".
- **A rule is checked by a command or it is not a rule.** Every rule of the standard names the law, or the part of
  a law, that checks it. A rule no command can check is written as a review question in `docs/reviewing/`, never
  presented as checked.
- **Commands only.** The audit's reader is a law in `packages/tooling/tool/cli` (`laws internals`, or a new rule of
  an existing law if one already reads the same files), written schema first, then the service, then the code. No
  script is committed, and the census is that law's output.
- **One step, one family, one pull request.** A fix lane touches one family of packages and no file another open
  goal is changing. Before starting, fetch main and look for a branch, a pull request or a decision on the same files.
- **The UI packages wait for ui-grammar.** No file under `packages/catalog/web` or `apps/inventory/src/web` moves
  for this goal.
- **A new kind, a new exception or a changed rule is Benjamin's**, asked by dialog with its count and one example.
  A move that follows a rule he has answered goes ahead.
- **No identity string moves.** Moving `identity.ts`, or a file whose identity strings feed stored data or telemetry
  names, keeps every string byte for byte.
- **The messy sample still imports.** After a step that moves a file of `packages/catalog`, `packages/access`,
  `packages/client` or an app, the messy sample imported through Confirm on a fresh database stores 155 items, seen
  on screen.

## Acceptance

- [ ] The rules are written once, in `docs/standards/internals.md`, listed in `docs/index.md`. Each rule says
      Effect's form (with its path in the reference), whether we adopt, adapt or decline it (with the decision), and
      the command that checks it. The stale or contradictory sources the scout found are put right: by a new
      decision file where a frozen log is wrong, and by an edit where a document or a brief is wrong.
- [ ] `bun run beep laws internals` (or the rule that replaces it) reads every workspace, vendored ones included,
      and reports each break by rule, package, file and line. A test in `packages/tooling/tool/cli/test` gives it one
      case of each rule and expects each refusal.
- [ ] The census is a research report in `explorations/ideal-architecture/research/`, written from the law's
      output at a named commit. It covers every file of every package, classified as public, internal, test,
      vendored or generated, with every break and the type-level leaks the law cannot see. A second reader who did not
      write it re-runs it.
- [ ] Every question the census raises is answered by Benjamin and recorded, one file each, in
      `explorations/ideal-architecture/decisions/`.
- [ ] No export key opens a file under `internal/` (`laws internals`, rule for exported internals, prints none).
- [ ] No pattern key can reach a file under `internal/`, held by whichever check Benjamin chooses: a `null` entry
      for each `internal/` folder, or a refusal of a kind ending inside `internal/`. A test adds such a file and
      expects the refusal.
- [ ] Every workspace has an `exports` field. `@inventory/app/src/server/App.layer.ts` no longer resolves.
- [ ] No public file re-exports from `internal/`, and no exported signature outside `internal/` names a type
      declared inside it. The leak check is the law's, or fallow's `private-type-leaks` turned on for internal types.
- [ ] No other package imports a path its target does not export, and no package imports itself by its own name
      unless a decision allows it (the kit's 290 self-imports are counted and answered).
- [ ] Every file under `internal/` is named by the rule Benjamin answers, and every nested `internal/` sits beside
      the module it belongs to, as Effect's `FindMyWay.ts` and `FindMyWay/internal/` do.
- [ ] The vendored packages' breaks are in an upstream note in `docs/`, listed in `docs/index.md`, with what
      beep-effect would change. Sending it is Benjamin's.
- [ ] ui-grammar's steps 12 and 13 are done (step 11 is), and every UI package's `internal/` holds `identity.ts` or nothing.
- [ ] The law's ledgers are empty and deleted, and `bun run check` refuses a new break of each rule.
- [ ] The messy sample imported through Confirm on a fresh database stores 155 items, seen on screen after each step
      that moves a file of a slice, the client or an app.
- [ ] `bun run check`, `bun run beep docs check` and CI pass after each step.

## Open, Benjamin's

The scout raised these. Two were answered when the packet was written; step 4 of the plan asks each other one with the census's count and one example. They are listed here so that
no fix lane decides one by default.

1. **The yardstick.** Answered 2026-12-03: Effect, as our decisions adapt it
   ([decision](../../explorations/ideal-architecture/decisions/2026-12-03-the-internals-audit-holds-effects-pattern-as-our-decisions-adapt-it.md)).
2. **The `null` entries.** Should a package with a pattern key deny each `internal/` folder in `exports`, as
   Effect does? The alternative is a law that refuses a kind ending inside `internal/`.
3. **Names inside `internal/`.** Effect's camelCase file per module, kind endings as everywhere else, or no rule.
4. **Keys that exist for a package's own tests** (six today): drop the key and import relatively (IM-4), or keep it.
5. **`identity.ts` in every package**: required by a law, or written only by the generator.
6. **Nested `internal/`**: allowed beside its module, as in Effect, or always one `src/internal/` per package.
7. **`apps/model`'s nine keys** against "an app's src exports nothing" (`docs/standards/imports.md`).
8. **The UI packages' wildcards** make every file of an opened kind public. 98 of `@inventory/review`'s 143 such
   files are read by no other package, so "private means not in `exports`" cannot hold there.
9. **The kit's self-imports by package name** against IM-5.
10. **The vendored packages.** Answered 2026-12-03: an upstream note only
    ([decision](../../explorations/ideal-architecture/decisions/2026-12-03-the-vendored-packages-internals-breaks-go-upstream-as-a-note.md)).

## Decisions

- 2026-12-03: Benjamin asked for this goal by name (above).
- [The audit holds Effect's pattern as our decisions adapt it](../../explorations/ideal-architecture/decisions/2026-12-03-the-internals-audit-holds-effects-pattern-as-our-decisions-adapt-it.md), 2026-12-03.
- [The vendored packages' breaks go upstream as a note](../../explorations/ideal-architecture/decisions/2026-12-03-the-vendored-packages-internals-breaks-go-upstream-as-a-note.md), 2026-12-03.
- [internal/ is no exemption in a UI package](../../explorations/ideal-architecture/decisions/2026-11-29-internal-is-no-exemption-in-a-ui-package.md)
  and [identity.ts is the one file internal/ holds in a UI package](../../explorations/ideal-architecture/decisions/2026-11-29-identity-ts-is-the-one-file-internal-holds-in-a-ui-package.md), 2026-11-29.
- [A UI package exports one pattern key per kind](../../explorations/ideal-architecture/decisions/2026-11-29-a-ui-package-exports-one-pattern-key-per-kind.md), 2026-11-29.
- Module-taxonomy decisions 25b (a pattern key for each kind), 29 (a library's file is named for its module) and 33
  (no barrels): [DECISIONS](../../explorations/module-taxonomy/DECISIONS.md).
- "File naming", 2026-11-18: [DECISIONS](../../explorations/ideal-architecture/DECISIONS.md).
