---
type: Standard
title: Public surface and internals
description: A draft of the rules for what a package offers and what it keeps under internal/, each one beside Effect's form, marked adopt, adapt, decline or open, with the command that checks it or will; no rule here is answered until Benjamin's answers of goals/public-surface step 4 are in.
tags: [engineering, packages]
status: draft
---

A draft, 2026-12-03, step 1 of [goals/public-surface](../../goals/public-surface/PLAN.md). It lists every rule of
Effect's `internal/` pattern beside what our decisions say, and nothing in it is answered yet beyond the two decisions
it cites as answered. A rule marked **open** waits for Benjamin at step 4 of that plan; step 5 rewrites this file with
his answers. The yardstick is answered: Effect's pattern as our decisions adapt it
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-the-internals-audit-holds-effects-pattern-as-our-decisions-adapt-it.md)).

Effect is read at `~/YeeBois/references/effect/effect`, commit `685a5aec5a`; a path below that starts `packages/` or
`scripts/` is in that checkout. The scout's rules EI-1 to EI-13
([history](../../goals/public-surface/history/2026-12-03-scout.md)) are named `E1` to `E13` here, because
[effect-imports.md](effect-imports.md) already owns the names EI-1 to EI-5. Our rules are PS-1 to PS-14.

The check of most rules is `bun run beep laws internals`, which step 2 of the plan builds and step 13 puts into
`bun run check`. Until step 13 it reports and refuses nothing. A rule whose check is "not built" is held by nothing
today.

## The rules

### PS-1. Every workspace closes its `exports` (adopt)

Effect: every package has an `exports` field of the same template, whether or not it has an `internal/` folder
(`packages/effect/package.json:43-102`, `packages/sql/d1/package.json:33-37`). Here: every workspace's `package.json`
has an `exports` field, so a file is reachable from another package only where a key opens it. Two workspaces have
none today (`apps/inventory`, `packages/patches`). Which keys an app may have is **open** (question 7: `apps/model`
has nine, and [imports.md](imports.md) IM-4 says an app's `src` exports nothing). Check: `laws internals`, rule
`no-exports`.

### PS-2. No key opens a file under `internal/` (adopt)

Effect: no key's target is under `internal/` (E1, E8); tests reach internals through the test tsconfig's `paths`
(`tsconfig.tests.json:40`). Here: "`internal/` never exported" ("file naming", 2026-11-18, the frozen
ideal-architecture log). Whether a key that exists only for the package's own tests goes is **open** (question 4).
Check: `laws internals`, rule `exported-internal`.

### PS-3. No pattern key can reach a file under `internal/` (adapt, the check open)

Effect: one `null` entry for each `internal/` folder at any depth, because a pattern's `*` matches across `/`
(E2; `packages/effect/package.json:82-100`, 19 entries). Here: a package that has a pattern key and an `internal/`
folder must not be able to open an internal file through that key. The form of the check is **open** (question 2): a
`null` entry for each `internal/` folder, as Effect, or a refusal of a kind ending inside `internal/`. Check:
`laws internals`, rule `reachable-internal` for a file a key opens today, and rule `undenied-internal` for a package
with a pattern key and an `internal/` folder no `null` entry closes.

### PS-4. Keys are written by the family's rule (adapt)

Effect: `"."`, a key for each barrel folder and `"./*": "./src/*.ts"` (E1). Here, on purpose, three forms:

- one pattern key for each kind, in a domain and a contract (module-taxonomy decision 25b) and in a UI package
  ([decision](../../explorations/ideal-architecture/decisions/2026-11-29-a-ui-package-exports-one-pattern-key-per-kind.md);
  [imports.md](imports.md) IM-9);
- exact keys for the kit's vendored components and hooks
  ([decision](../../explorations/ideal-architecture/decisions/2026-11-29-the-kits-house-files-get-pattern-keys-the-vendored-files-stay.md));
- exact keys, each named for its module, everywhere else ("file naming", 2026-11-18; module-taxonomy decision 29).

Checks: `laws boundaries` (a domain, a contract), `laws pattern-keys` (the UI packages), `laws exports` (the kit's
vendored folders). No law reads the keys of a host, a driver, the kernel, a non-UI foundation package, infra,
ontology, the CLI or an app, nor `@beep/browser`'s two pattern keys. For those: `laws internals`, rule `dead-key`
(a key names a file that exists) and rule `stray-wildcard` (a pattern key in a family no decision gives one).

### PS-5. No `./index` key and no barrel (adapt)

Effect: `./index` and `./*/index` are denied with `null`, and barrels are generated (E9, E10;
`packages/effect/package.json:101-102`, `AGENTS.md:47-50`). Here: no barrel at all (module-taxonomy decision 33
removed the six nothing imported), so no `index.ts` under `src/` and no `./index` key. The four `./index` keys and the
`export *` folder barrels are all in vendored packages and go into the upstream note
([decision](../../explorations/ideal-architecture/decisions/2026-12-03-the-vendored-packages-internals-breaks-go-upstream-as-a-note.md)).
Check: `laws internals`, rules `index-key` and `barrel`.

### PS-6. A public file never re-exports from `internal/` (adopt)

Effect: a public module imports its internal file as a namespace and declares each export itself
(E5; `packages/effect/src/Effect.ts:47-53`). Here: no file outside `internal/` has an `export … from` whose path goes
into an `internal/` folder. Four do today, one of them vendored. Check: `laws internals`, rule `reexported-internal`.

### PS-7. No public signature names an internal type (adopt, the check open)

Effect: because each public export is declared with its own type, no exported signature names a type declared under
`internal/`. Here: the yardstick decision asks the same ("no internal type appears in a public signature"). One
break is confirmed (`makeBetterAuthClient` takes `BrowserClient` of `src/internal/browserClient.ts`). A law that
reads imports cannot see every such leak. Step 3 of the plan reads the type-only imports from `internal/` one by one
and runs fallow's `private-type-leaks`; the check is then the law's, or fallow's rule turned on for internal types.
Check: `laws internals`, rule `internal-type-import`, which lists every type a public file imports from `internal/`
for reading; the refusal is not built.

The other half of E5, that every public export states its type in an annotation, is **proposed as declined**: it is
Effect's means to this rule, not a rule of its own, and nobody has measured it across the 611 names public files
import from `internal/`. It is Benjamin's to confirm at step 4.

### PS-8. `internal/` is private to its package, and makes no cycle (adopt)

Effect: an internal file may import a public module of its own package; the one rule is no runtime cycle
(E6; `packages/effect/src/internal/core.ts:1-13`). Here the same: a file of `src/internal/` may be read by any file of
its package and by no file of another. An internal file that imports a public file which imports it back is listed.
Check: `laws internals`, rule `internal-cycle`, for the two-file case; fallow's circular dependencies for the rest.

### PS-9. No package reads what another does not export (adopt)

Effect: no package imports another package's internals, nor a barrel (E7). Here: an import of a workspace package
names a path its `exports` opens, and no relative path leaves its package ([imports.md](imports.md) IM-6). Checks:
`laws boundaries` for the relative path; the type-check for a specifier `exports` does not open; `laws internals`,
rule `unexported-import`, for a specifier a tsconfig `paths` entry lets through.

### PS-10. Inside a package, a relative path (adopt, the kit open)

[imports.md](imports.md) IM-5: a file of a package's `src` reaches another by a relative path, never by the
package's own name. The kit's files import the kit by name on about 290 lines, through its tsconfig `paths`;
whether those stay is **open** (question 9). Checks: `laws imports`; `laws internals`, rule `self-import`, counts
them.

### PS-11. A test reaches an internal file by its relative path (adopt)

Effect: tests import internals through `paths` that bypass `exports` (E8). Here: [imports.md](imports.md) IM-4, a
test imports what its package exports by the package's name and an internal file by its relative path. Check:
`laws imports`. With PS-2, no key is needed for a test.

### PS-12. Names inside `internal/` (open)

Effect: one camelCase file for each module, no `index.ts` inside `internal/` (E3). Here: no rule; `internal/` holds
camelCase files, PascalCase files and files with a kind ending. The rule is **open** (question 3): Effect's
camelCase, kind endings as everywhere else, or none. Check: `laws internals`, rule `internal-name`, which names each
file's form (camel, Pascal, kind ending, `index`) so the census can count them; what it refuses follows the answer.

### PS-13. A nested `internal/` sits beside its module (open)

Effect: a module's private parts go in `X/internal/`, next to `X.ts` (E4; `packages/effect/src/http/FindMyWay.ts:7`).
Here: four nested folders. Whether a nested `internal/` is allowed at all is **open** (question 6). Check:
`laws internals`, rule `nested-internal`, which lists each and says whether its module's file is beside it.

### PS-14. `identity.ts` (open)

Not Effect's. `bun run beep create-package` writes `src/internal/identity.ts`, and the identity decision assumes
every package has one; 17 workspaces do not. Whether a law requires it is **open** (question 5). Check:
`laws internals`, rule `no-identity`.

## A UI package

In a UI package (a slice's web package, the client, the review region, the kit, the form package, the app's web
folder) `internal/` holds `identity.ts` and nothing else, and private means only "not in `exports`"
([no exemption](../../explorations/ideal-architecture/decisions/2026-11-29-internal-is-no-exemption-in-a-ui-package.md),
[identity.ts](../../explorations/ideal-architecture/decisions/2026-11-29-identity-ts-is-the-one-file-internal-holds-in-a-ui-package.md)).
Check: `laws block-files`. The files still under a UI package's `internal/` move with
[goals/ui-grammar](../../goals/ui-grammar/PLAN.md), steps 12 and 13. A pattern key opens every file of its kind, so
in a UI package a file of an opened kind is public whether or not anything reads it; what that leaves of "private" is
**open** (question 8).

## What Effect does that we decline

| Effect's rule | Why not here |
| --- | --- |
| E11: `@since` and `@stability` on every public module, `@category` on every export | Not part of this audit. Our module headers are [idioms.md](idioms.md) ID-2, held by `laws module-headers`. |
| E12: `@internal` exports stripped from the published declarations (`scripts/set-strip-internal.mjs`) | Nothing here is published or emits: every `package.json` is `private: true` and `tsconfig.base.json:15` sets `noEmit`. |
| E13: a stable API may not expose a less stable one (`apiStabilityLeak`) | No package states a stability; `tsconfig.base.json:108` sets the diagnostic `off`. |

## Raised by this list, not in the plan's questions

Two things the scout counted that no rule above covers. Each would be a new rule, so each is Benjamin's, asked at
step 4 with the census's count:

- **A file outside `internal/` that no key opens** (the scout's "public-but-unexported", found in eight packages outside
  the UI ones). In Effect every file outside `internal/` is public. Here, outside a UI package, such a file is
  private by omission. Rule or not: what a package does not export lives under `internal/`. `laws internals` lists
  them as `unexported-public`.
- **A public file that holds the implementation** (the scout's "implementation-in-public", 11 packages). Effect's
  public modules are thin over `internal/`; nothing here asks that. No check is planned.

## Where our sources disagree, and which governs

| The two sides | Governs | Put right by |
| --- | --- | --- |
| "File naming" (2026-11-18) says "exact exports"; module-taxonomy 25b and the UI decision of 2026-11-29 write pattern keys | The later decisions, each for its families (PS-4) | A decision file at step 5; the frozen log is not edited |
| "`internal/` never exported" (2026-11-18); 15 keys open a file under `internal/` | The rule (PS-2) | Steps 6 and 12 of the plan |
| "An app's `src` exports nothing" ([imports.md](imports.md) IM-4, `docs/laws.md`); `apps/model` has nine keys | Open (question 7) | Step 4's answer, then a decision file and step 9 |
| Module-taxonomy decision 8 rejects a barrel because "the repository's import standard refuses barrels"; no standard has that rule | Decision 33: no barrels | PS-5, in this file |
| The xlsx and kernel-drivers briefs ask for `src/index.ts`; decision 33 removed them | Decision 33 | A note on each brief at step 5 |
| The identity decision assumes every package has `identity.ts`; 17 do not | Open (question 5) | Step 4's answer |
| `docs/laws.md` has no bullet for `laws exports` | The law as built | A bullet at step 5 |
