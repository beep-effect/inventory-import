---
type: Goal
title: Import organization
description: "Every file's imports in the layers Benjamin chose on 2026-11-29 (IM-1 to IM-8 in docs/standards/imports.md): sorted by oxfmt with a blank line between layers, the names in braces sorted, tests importing their package by name, a package reaching its own files by relative path and never climbing out of itself, React imported whole and the app's @/ for an import that leaves its folder; each rule held by a check, with no change to what the code does."
status: done
from: explorations/ideal-architecture
---

# Import organization

The rules are [IM-1 to IM-8](../../docs/standards/imports.md); Benjamin's answers are in the decision log (see
Decisions below). [PLAN.md](PLAN.md) has the order of the work and where it stands.

## What is there today

Measured on `main` at 1cf3bb4d over the repository's own 1,379 `.ts` and `.tsx` files (vendored kit packages and
shadcn components left out):

- Nothing sorts imports. A trial of IM-1's `sortImports` reformatted 1,377 files once the headers had their blank
  line; `imports:check`, `type-imports:check`, `turbo run lint` and `turbo run check test` passed on it (one
  `@beep/repo-cli` test failed under the parallel run and passed alone, 1,089 of 1,089).
- oxfmt carries a module's header down with its first import: 332 files failed `module-headers:check` in the trial
  before the blank line (IM-2) was added to 1,055 files. 55 more, mostly `*.slow.test.ts`, have an import above a
  `//` lead comment, which becomes a `//` header once sorted. They pass today, so goal idiom-rules never names them;
  pull request 2 turns each into a JSDoc header (round four).
- Tests import the code under test by a relative `../src/` path 881 times (61 of them into `internal/`) and by
  package name about 150 times.
- A package's `src` imports itself by its own name: `@inventory/review` 23 files, `@inventory/client` 8,
  `@inventory/kernel` 6, `@inventory/access-model` and `@inventory/access-contract` 1 each, besides the shadcn
  components of `@inventory/ui` and the vendored kit.
- Three imports of the dev-only gallery climb into `packages/review/test/fixtures/`.
- React is imported whole 58 times and by name 45; its types by name 48 times and whole 4. react-dom is imported by
  name 6 times.
- The app's `@/` is used 13 times in 6 files, beside 13 relative `../` imports.

## Objective

Every own file meets IM-1 to IM-8, and `bun run check` fails on a file that does not, with the line to write or a
`--fix`/`--write` that repairs it.

Since 2026-11-29 the goal also carries the three formatter options Benjamin adopted beyond import order, because
it owns `.oxfmtrc.json` and the oxfmt pin: Tailwind classes sorted, wrapped operators leading in the domain's rules
and transition files, and each `package.json`'s scripts sorted.

## Non-goals

- The vendored kit packages (each with a `vendor.json`) and the shadcn components keep their upstream's imports,
  apart from IM-1's order where the formatter already reads them.
- `export … from` lines are not reordered (oxfmt sorts imports only; round five).
- No module moves, no export is renamed, no behaviour changes. The one new export is the gallery's fixtures (IM-6).

## Constraints

- Two pull requests (decision, round three): the rules, checks and rewrites first; the formatter's reformat last,
  after #130 and #139 are merged.
- A check counts down: a rule's law may start with a ledger that only falls, as the idiom-rules laws do, and the goal
  ends when every ledger is empty and deleted.

## Acceptance

- [x] `docs/standards/imports.md` names a built check for each of IM-1 to IM-8 and no "to build" is left.
- [x] `bun run format:check` passes with `sortImports` in `.oxfmtrc.json` and oxfmt pinned exactly (IM-1); an
      agent's Edit or Write of a `.ts` file leaves its imports sorted.
- [x] `bun run module-headers:check` refuses a header with no blank line after it (IM-2), shown by its test.
- [x] The `sort-imports` check passes and refuses `{ OrganizationId, MemberId }` (IM-3), shown by its test.
- [x] The import law refuses a test's `../src/` import of an exported file, a package's import of its own name, a
      named React import and an app `../` import (IM-4, IM-5, IM-7, IM-8), each shown by a test, in `laws imports`.
- [x] `laws boundaries` refuses a relative path out of its package (IM-6), shown by a test; the gallery imports its
      fixtures from `@inventory/review` and `/gallery/review` is seen on screen in `bun run dev`.
- [x] `.oxfmtrc.json` holds `sortTailwindcss`, the operator override for the domain's `*.rules.ts` and
      `*.transition.ts`, and `sortPackageJson.sortScripts`, each landed in its own pull request, and `jsdoc` is unset;
      `bun run format:check` passes.
- [x] `bun run check` passes on each pull request; the messy sample imported and seen on screen after the reformat.

## Decisions

- [Round one: the order, the header, tests and a package's own name](../../explorations/ideal-architecture/DECISIONS.md#2026-11-29--import-organization-round-one-the-order-the-header-tests-and-a-packages-own-name)
- [Round two: paths out of a package, React, `@/`, the names in braces](../../explorations/ideal-architecture/DECISIONS.md#2026-11-29--import-organization-round-two-paths-out-of-a-package-react--the-names-in-braces)
- [Round three: how it lands and where the rules live](../../explorations/ideal-architecture/DECISIONS.md#2026-11-29--import-organization-round-three-how-it-lands-and-where-the-rules-live)
- [Round four: one law, the 55 lead comments, the fixtures, no ledger](../../explorations/ideal-architecture/DECISIONS.md#2026-11-29--import-organization-round-four-one-law-the-55-lead-comments-the-fixtures-no-ledger)
- [Round five: `@alchemy.run`, react-dom, re-exports, merging the rules](../../explorations/ideal-architecture/DECISIONS.md#2026-11-29--import-organization-round-five-alchemyrun-react-dom-re-exports-merging-the-rules)
- [Round six: after #130, the edit hook, `@/` paths, oxfmt pinned](../../explorations/ideal-architecture/DECISIONS.md#2026-11-29--import-organization-round-six-after-130-the-edit-hook--paths-oxfmt-pinned)
- [Round seven: React whole against the atoms rule, and IM-6's reach](../../explorations/ideal-architecture/DECISIONS.md#2026-11-29--import-organization-round-seven-react-whole-against-the-atoms-rule-and-im-6s-reach)
- [Formatter options: what oxfmt does beyond import order](../../explorations/ideal-architecture/decisions/2026-11-29-formatter-options-what-oxfmt-does-beyond-import-order.md)

Opened from his rules of 2026-11-29, IM-1 to IM-8. [Opening record](../../explorations/ideal-architecture/DECISIONS.md).
