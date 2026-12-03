---
type: Standard
title: Public surface and internals
description: What a package offers and what it keeps under internal/, as Benjamin answered it on 2026-12-03; each rule beside Effect's form, with the command that checks it and whether that command refuses yet.
tags: [engineering, packages]
status: stable
reach: offered to beep-effect
---

My rules, 2026-12-03 (the work is [goals/public-surface](../../goals/public-surface/PLAN.md); the answers are the
files of `explorations/ideal-architecture/decisions/` dated 2026-12-03, each linked at its rule). A package's
`exports` say what it offers; `internal/` holds what it keeps; a reader can tell which is which from the path alone.
The yardstick is Effect's pattern as our decisions adapt it
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-the-internals-audit-holds-effects-pattern-as-our-decisions-adapt-it.md)).

Effect is read at `~/YeeBois/references/effect/effect`, commit `685a5aec5a`; a path below that starts `packages/` or
`scripts/` is in that checkout. Effect's rules are named `E1` to `E13` here (the scout's EI-1 to EI-13,
[history](../../goals/public-surface/history/2026-12-03-scout.md)), because [effect-imports.md](effect-imports.md)
owns the names EI-1 to EI-5. Ours are PS-1 to PS-14. The counts behind each answer are in
[the census](../../explorations/ideal-architecture/research/06-public-surface-census.md).

The check of most rules is `bun run beep laws internals`. Today it reports and refuses nothing; step 13 of the plan
puts it into `bun run check`, once steps 6 to 12 have fixed what it lists. Until then a rule checked only by it is
held by review.

## The words

- **A key** is an entry of a package's `exports`. An **exact key** names one file; a **pattern key** has a `*` and
  opens every file its pattern fits; a **null key** has the target `null` and closes what it names.
- **A public file** is a file under `src/` that a key opens. **An internal file** is a file under a folder named
  `internal/`, at any depth.
- **A program** is a workspace that is run and not imported: the CLI, ontology and the apps.
- **A UI package** is a slice's web package, the client, the review region, the kit, the form package and the app's
  web folder.

## The rules

### PS-1. Every workspace has an `exports` field

Effect: every package has one, of the same template (E1; `packages/effect/package.json:43-102`). Here: every
workspace's `package.json` has an `exports` field, so a file is reachable from another package only where a key
opens it. An app's is empty, with one exception: `apps/model` is a served model that `apps/inventory` and infra
consume, and it keeps `./package.json` and the keys another workspace reads
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-apps-model-keeps-the-keys-another-workspace-reads.md)).
`laws internals` reads it as rule `no-exports`.

Check: `bun run beep laws internals`

### PS-2. No key opens a file under `internal/`

Effect: no key's target is under `internal/` (E1, E8). Here the same ("`internal/` never exported", 2026-11-18). A
module another package reads is a public file of its kind, outside `internal/`. A key that exists only for the
package's own tests goes, and the tests import the file by its relative path
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-a-key-kept-for-a-packages-own-tests-goes.md);
PS-11). `laws internals` reads it as rule `exported-internal`.

Check: `bun run beep laws internals`

### PS-3. A null key closes each `internal/` folder to a pattern key

Effect: one `null` entry for each `internal/` folder at any depth, because a pattern's `*` matches across `/`
(E2; `packages/effect/package.json:82-100`). Here the same, in every package that has a pattern key
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-a-null-key-closes-each-internal-folder.md)):

```json
"./*.value": "./src/*.value.ts",
"./internal/*": null,
"./Review/internal/*": null
```

Node then refuses the path whatever the file is named. A package whose keys are all exact needs no null key.
`laws internals` reads it as rule `undenied-internal` (a pattern-key package with an `internal/` folder no null key
closes) and rule `reachable-internal` (a file a key opens today).

Check: `bun run beep laws internals`

### PS-4. Keys are written by the family's rule

Effect: `"."`, a key for each barrel folder and `"./*": "./src/*.ts"` (E1). Here, on purpose, three forms:

- one pattern key for each kind, in a domain and a contract (module-taxonomy decision 25b) and in a UI package
  ([decision](../../explorations/ideal-architecture/decisions/2026-11-29-a-ui-package-exports-one-pattern-key-per-kind.md);
  [imports.md](imports.md) IM-9);
- exact keys for the kit's vendored components and hooks
  ([decision](../../explorations/ideal-architecture/decisions/2026-11-29-the-kits-house-files-get-pattern-keys-the-vendored-files-stay.md));
- exact keys, each named for its module, everywhere else ("file naming", 2026-11-18; module-taxonomy decision 29).

The 2026-11-18 entry says "exact exports" for every package; the later decisions govern their families
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-exact-exports-holds-where-no-later-decision-gives-pattern-keys.md)).
`laws boundaries` reads a domain and a contract, `laws pattern-keys` the UI packages, `laws exports` the kit's
vendored folders (run from its folder); for every other family `laws internals`, rule `dead-key` (a key names a file
that exists) and rule `stray-wildcard` (a pattern key in a family no decision gives one).

Check: `bun run beep laws boundaries`, `bun run beep laws pattern-keys`, `bun run beep laws exports`, `bun run beep laws internals`

### PS-5. No `./index` key and no barrel

Effect: `./index` and `./*/index` are denied with `null`, and most barrels are generated (E9, E10). Here: no barrel
at all (module-taxonomy decision 33), so no `index.ts` under `src/`, no `./index` key, and no key whose target is an
index file. The ones that exist are in the vendored packages and are in the
[upstream note](../upstream-internals-of-the-vendored-packages.md)
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-the-vendored-packages-internals-breaks-go-upstream-as-a-note.md)).
`laws internals` reads it as rules `index-key` and `barrel`.

Check: `bun run beep laws internals`

### PS-6. A public file never re-exports from `internal/`

Effect: a public module imports its internal file as a namespace and declares each export itself
(E5; `packages/effect/src/Effect.ts:47-53`). Here: no file outside `internal/` has an `export … from` whose path goes
into an `internal/` folder. What a package offers is declared in a public file; an internal file that needs it
imports it from there. `laws internals` reads it as rule `reexported-internal`.

Check: `bun run beep laws internals`

### PS-7. No public signature names a type declared under `internal/`

Effect: each public export is declared with its own type, so none names an internal one. Here: an exported
declaration of a public file never names, in its written signature, a type declared under `internal/`, whether the
type arrives by a type import, an ordinary import or a namespace. The type is declared in the public file, or in
another public file both import
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-the-law-reads-exported-signatures-for-internal-types.md)).
A type that is inferred and never written is not seen by the law; a reviewer asks it of a new export: does its
inferred type name something under `internal/`? `laws internals` reads it as rule `internal-signature`. It reads what
an exported declaration of a file a key opens states: a stated type, a function's parameters and result, the whole of
a type, an interface and a namespace, and for a class what it extends, the values that expression is given and its
members' stated types. A name taken from `identity.ts` is not counted.

Check: `bun run beep laws internals`

### PS-8. `internal/` is private to its package, and makes no cycle

Effect: an internal file may import a public module of its own package; the one rule is no runtime cycle
(E6; `packages/effect/src/internal/core.ts:1-13`). Here the same: an internal file may be read by any file of its
package and by no file of another, and no internal file imports, for a value, a public file that imports it back.
A pair joined by `import type` alone loads nothing and is allowed. `laws internals` reads the two-file case as rule
`internal-cycle`; fallow's circular dependencies hold the rest.

Check: `bun run beep laws internals`

### PS-9. No package reads what another does not export

Effect: no package imports another package's internals, nor a barrel (E7). Here: an import of a workspace package
names a path its `exports` opens, and no relative path leaves its package ([imports.md](imports.md) IM-6).
`laws boundaries` holds the relative path; the type-check a specifier `exports` does not open; `laws internals`, rule
`unexported-import`, a specifier a tsconfig `paths` entry lets through.

Check: `bun run beep laws boundaries`, `bun run beep check types`, `bun run beep laws internals`

### PS-10. Inside a package, a relative path

[imports.md](imports.md) IM-5: a file of a package's `src` reaches another by a relative path, never by the
package's own name. The kit's vendored components and hooks keep the aliases `components.json` writes, which IM-5
already exempts; nothing else imports its own package by name. `laws internals`, rule `self-import`, counts the
exempted ones.

Check: `bun run beep laws imports`

### PS-11. A test reaches an internal file by its relative path

Effect: tests import internals through `paths` that bypass `exports` (E8). Here: [imports.md](imports.md) IM-4, a
test imports what its package exports by the package's name and an internal file by its relative path. No key
exists for a test (PS-2).

Check: `bun run beep laws imports`

### PS-12. A file inside `internal/` is named in camelCase

Effect: one camelCase file for each module, no `index.ts` inside `internal/` (E3). Here the same
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-a-file-inside-internal-is-named-in-camel-case.md)):
`importRows.ts`, never `ImportRows.ts`, `importRows.schema.ts` or `index.ts`. The kind endings are the mark of a
public module; an internal file has none. A rename keeps every identity string as it was. A generated file keeps
its generator's name. `laws internals` reads it as rule `internal-name`.

Check: `bun run beep laws internals`

### PS-13. A nested `internal/` sits inside its module folder

Effect: a module's private parts go in `X/internal/`, next to `X.ts` (E4). Here: a folder of a package's `src`
(`Review/`, `Laws/`) may hold its own `internal/`, for the files of that folder. No `X.ts` is needed beside it:
there are no barrels, and a folder's modules are its kind files
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-a-nested-internal-folder-is-allowed-inside-its-module-folder.md)).
In a pattern-key package the nested folder has its own null key (PS-3). It has no rule of its own in the law; PS-3's
covers the key.

Check: `bun run beep laws internals`

### PS-14. What an exact-key library does not export lives under `internal/`

Not Effect's, where every file outside `internal/` is public. Here: in a library whose keys are all exact, a file
under `src/` that no key opens is under `internal/`
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-what-an-exact-key-library-does-not-export-lives-under-internal.md)).
A file something outside the package uses gets a key instead, and so does a metrics file, which is public
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-a-metrics-file-is-public-and-has-a-key.md)). The rule does not bind a program, where nothing is
imported, nor a pattern-key package, where the surface is decided by kind (below). `laws internals` reads it as
rule `unexported-public`, for an exact-key library.

Check: `bun run beep laws internals`

## A pattern-key package

A pattern key opens every file of its kind, read or not. So in a domain, a contract and a UI package, private means
a kind the package does not open or, outside a UI package, a file under `internal/`
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-in-a-pattern-key-package-private-is-a-kind-not-opened.md)).
No law reads "opened but unread".

## A UI package

In a UI package `internal/` holds `identity.ts` and nothing else, and private means only "not in `exports`"
([no exemption](../../explorations/ideal-architecture/decisions/2026-11-29-internal-is-no-exemption-in-a-ui-package.md),
[identity.ts](../../explorations/ideal-architecture/decisions/2026-11-29-identity-ts-is-the-one-file-internal-holds-in-a-ui-package.md)).
Check: `laws block-files`. The files still under a UI package's `internal/` move with
[goals/ui-grammar](../../goals/ui-grammar/PLAN.md), steps 12 and 13; step 12 of goals/public-surface reads the UI
packages against this standard once those close.

## `identity.ts`

`bun run beep create-package` writes `src/internal/identity.ts` for a new package, and it is the one file a UI
package's `internal/` may hold. A package that takes its composer from `@beep/identity/packages` needs none, and no
law requires the file
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-identity-ts-is-the-generators-and-no-law-requires-it.md)).
The draft of this standard, and the census, call this question PS-14; the number now names the rule above.

## The vendored packages

`@beep/identity`, `@beep/schema`, `@beep/utils`, `@beep/types` and the kit's vendored components and hooks are read
by the law and never edited here. A break in one is listed with `(vendored)` and belongs to the
[upstream note](../upstream-internals-of-the-vendored-packages.md); it does not fail the check.

## What Effect does that we decline

| Effect's rule | Why not here |
| --- | --- |
| Every public export states its type in an annotation (the other half of E5) | It is Effect's means to PS-7, which has its own check. Declined 2026-12-03 ([decision](../../explorations/ideal-architecture/decisions/2026-12-03-two-of-effects-habits-are-declined-as-rules.md)). |
| Public files are thin over `internal/`, with the implementation inside | Where a package puts its implementation is its own design. Declined in the same decision. |
| E11: `@since` and `@stability` on every public module, `@category` on every export | Not part of this audit. Our module headers are [idioms.md](idioms.md) ID-2, held by `laws module-headers`. |
| E12: `@internal` exports stripped from the published declarations (`scripts/set-strip-internal.mjs`) | Nothing here is published or emits: every `package.json` is `private: true` and `tsconfig.base.json` sets `noEmit`. |
| E13: a stable API may not expose a less stable one (`apiStabilityLeak`) | No package states a stability; `tsconfig.base.json` sets the diagnostic `off`. |

## Where our sources disagreed, and which governs

| The two sides | Governs |
| --- | --- |
| "File naming" (2026-11-18) says "exact exports"; module-taxonomy 25b and the UI decision of 2026-11-29 write pattern keys | The later decisions, each for its families (PS-4) |
| "`internal/` never exported" (2026-11-18); 15 keys opened a file under `internal/` | The rule (PS-2) |
| "An app's `src` exports nothing" ([imports.md](imports.md) IM-4); `apps/model` has keys | The rule, with `apps/model` its one named exception (PS-1) |
| Module-taxonomy decision 8 rejects a barrel because "the repository's import standard refuses barrels"; no standard had that rule | Decision 33, and now PS-5 |
| The first brief and the xlsx and kernel-drivers briefs list `src/index.ts` barrels; decision 33 removed them | Decision 33; each brief carries a note |
| The identity decision assumes every package has `identity.ts`; 16 workspaces have none | No law requires it (above) |
