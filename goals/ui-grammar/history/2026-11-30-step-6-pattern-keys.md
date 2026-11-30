---
type: History
title: "Step 6, pattern-keys: a UI package exports one pattern key for each kind it opens"
description: The law laws pattern-keys, the .tsx target the registry's maker now writes for a screen and a component, what the law reads and leaves out, its 83-line ledger by package with examples, how laws exports and laws boundaries fit beside it, what was proven by breaking it and what was not checked.
from: goals/ui-grammar
---

# Pattern keys, 2026-11-30

One of step 6's pull requests ([PLAN.md](../PLAN.md), "Step 6, the laws in order"). It builds the rule of
[a UI package exports one pattern key per kind](../../../explorations/ideal-architecture/decisions/2026-11-29-a-ui-package-exports-one-pattern-key-per-kind.md),
with the kinds a slice's web package opens from
[the slice decision](../../../explorations/ideal-architecture/decisions/2026-11-30-a-slices-web-package-opens-the-kinds-the-app-reads.md)
and the exceptions of [the kit's decision](../../../explorations/ideal-architecture/decisions/2026-11-29-the-kits-house-files-get-pattern-keys-the-vendored-files-stay.md).
No source file of a UI package changed; what a person sees does not change.

## The maker's `.tsx` target first

`Kind` in `Kinds.schema.ts` has an `extension` field, `ts` by default and `tsx` on `screen` and `component`, and
`patternKey(kind)` writes it: `patternKey("component")` is `["./*.component", "./src/*.component.tsx"]`, which is the
pilot's key in `packages/catalog/web/package.json` exactly. No kind a domain or a contract opens is `tsx`, so
`laws boundaries` printed the same before and after (`check-boundaries OK  34 workspaces`, the whole output compared
line for line). Its pattern check and the new law's are now one function, `readPatternKey` in
`Laws/internal/patternKeysCode.ts`.

## What the law reads, and leaves out

`bun run beep laws pattern-keys` reads the `exports` of each package `internal/uiPackages.ts` calls UI, but the app,
which has no `exports` and is imported by path (IM-4): `packages/access/web`, `packages/catalog/web`,
`packages/client`, `packages/foundation/ui-system/form`, `packages/foundation/ui-system/ui` and `packages/review`.
Each key is one of:

- kept: `./package.json`; the pattern key the maker writes for a kind whose `exportedBy` names the package's layer;
  a named exception (`patternKeysExceptions`: the kit's `./theme.css`, `./utilities.css` and `./StorageTwin`,
  catalog-web's `./CsvCorpus` and `./XlsxParityCases`, the client's `./TestWorld`, review's `./fixtures/*`, each by key and target, so a
  re-pointed one is no longer excepted); a key into the kit's vendored folders (`isVendoredUi`), which `laws exports`
  holds;
- an exact key: refused at its line of `package.json` with what to write instead, unless the ledger lists its file;
- refused always: a pattern of a kind the layer does not open (`"./*.value"` in a web package, any pattern in the
  client today), an opened kind's key with another target (`"./*.component": "./src/*.component.ts"`), a target that
  is not one path (a conditional export).

Left out: every package that is not UI (the domains and contracts stay `laws boundaries`'; hosts, drivers, the kernel,
the foundation packages outside `ui-system`, tooling); the app; the files a key opens (no source file is read).
`exportedBy` is unchanged: the client, the review region, the kit and the form package open no kind until each one's
step counts what other packages read of it (Benjamin, 2026-11-30, in explorations/ideal-architecture/decisions), so
all their keys are ledger lines and any pattern key there is refused.

## How the ledger is kept

Per package, `ledgers/pattern-keys.json`, through `internal/ledger.ts` as the other ledgered laws: each line is the
file an exact key names, from the root, with the number of exact keys naming it (1 everywhere today). Keyed by the
file and not by `package.json`, a `git mv` of the file with its key re-pointed carries the line (tested), a second
key for a listed file raises its number and is refused, and an exact key for any other file is refused, so one exact
key cannot be swapped for another key to a different file. What it does not catch: an exact key renamed while it
still names the same file (`"./Keys"` written `"./Constants"`); the line stays right, since the count of exact keys
does not rise. A line comes off when its key goes ("breaks the rule no more: take its line off") and the ledger is
compared with main's, so a line added or a number raised is refused.

The ledger lists 82 files, the design's count. The lane's first run listed 83, with the client's `./TestWorld`;
Benjamin then ruled it a named exception (2026-11-30, "The client's TestWorld is a named exception"), so it left
the ledger for `patternKeysExceptions`:

| Package | Lines | Two of them |
| --- | --- | --- |
| `packages/catalog/web` | 29 | `"./UploadMachine": "./src/Upload.state.ts"` (line 38); `"./ImportWords": "./src/internal/format.tsx"` (line 20, one of 9 into `internal/`) |
| `packages/foundation/ui-system/ui` | 21 | `"./Theme": "./src/Theme.tsx"` (line 145, no ending); `"./Route": "./src/Route.atoms.ts"` (line 139) |
| `packages/client` | 15 | `"./MemberAtoms": "./src/Member.atoms.ts"` (line 18) |
| `packages/review` | 8 | `"./ReviewTypes": "./src/ReviewRegion.schema.ts"` (line 12); `"./SavedProgressHook": "./src/SavedProgress.hook.ts"` (line 17) |
| `packages/access/web` | 7 | `"./Session": "./src/Session.atoms.ts"` (line 12); `"./SignInForm": "./src/SignIn.form.ts"` (line 14, a kind a web package keeps closed) |
| `packages/foundation/ui-system/form` | 2 | `"./Form": "./src/Form.ts"` (line 11); `"./FormHook": "./src/FormHook.component.tsx"` (line 12) |

The pilot's `"./*.component"` in catalog-web passes; nothing of `Notices/`, `PageHeader.component.tsx` or
`Views.component.tsx` is read beyond their keys (`./PageHeader` and `./Views` are kit lines, as every kit key is).

## `laws exports` beside it

`laws exports` (run from the kit's folder by its `check`) refused every wildcard in the kit, which would have refused
the house files' pattern keys at step 8. It now refuses a wildcard only when its target is in the vendored folders
(or is not one path) and leaves any other wildcard to `laws pattern-keys`; its exact-entry and unlisted-file checks are
unchanged. Today it prints what it printed: `check-exports OK  @inventory/ui: 137 exact entries`. The vendored keys
are kept by `laws pattern-keys` and held by `laws exports`, the house keys the other way round, so no key has two
owners.

## What was proven

Each by breaking it once, seeing the test fail, and restoring it:

- `patternKey` ignoring the extension: `Kinds.test.ts` and five `PatternKeys.test.ts` cases fail (the pilot's key).
- the exceptions emptied; the vendored check removed; `exportedBy` not read; the target not compared; the app read;
  the cleared lines not said; the files handed to the ledger's comparison left out (the `git mv` case among three);
  `laws exports` refusing every wildcard again (its new case). `Boundaries.test.ts` fails too when the shared
  `readPatternKey` stops reading `exportedBy`.

`bun run beep laws boundaries` and `laws exports` printed the same before and after; `laws pattern-keys` prints
`OK ... 6 UI packages ... 83 lines` (82 once `TestWorld` became an exception); `registry-order:check` passes with the new script and task.

## After review

- A listed file that gains a second key is refused with each key that names it, at its `package.json` line, beside
  the ledger's sentence (as `laws waits` does), so the new key is found among them.
- A target that climbs out with `..` is never read as into the vendored folders: `"./src/components/../Theme.tsx"` is
  an exact key. A test also holds a named exception to its own package.
- The ledger is keyed by the file an exact key names, so renaming a listed key that still names the same file passes
  unseen; the number of exact keys still cannot rise.
- `CLAUDE.md` now points to IM-1 to IM-9, and `docs/laws.md` no longer counts the laws over the registry, so the
  next law of step 6 does not edit that line.

## What was not checked

- `bun run check` in full (the push's CI runs it); `bun run check:changed` passed before the commit.
- The law in CI's ledger step against `LEDGER_BASE`: it is not added to that step's list in `ci.yml`, as fn-return,
  opaque-structs and other ledgered laws are not.
- `RefCallbacks.check.ts` `hookModulesOf` reads only exact keys whose target is `*.hook.ts`; once review's
  `./SavedProgressHook` becomes a `./*.hook` key (step 10) it must resolve patterns as `importPathsCode`'s
  `exportedAs` does. Not changed here.
- A pattern key opens every file of its kind, `internal/` included: when the kit opens `atoms`, `./*.atoms` opens
  `internal/TableSearch.atoms`. This law does not look; step 8 empties `internal/` first.
