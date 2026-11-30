---
type: Plan
title: Import organization, plan
description: The order of the import-organization work, from the standard and its checks to the formatter's reformat, each step's owner and where it stands.
from: explorations/ideal-architecture
---

# Plan

[SPEC](SPEC.md) has the rules, the objective and the acceptance. A step's status is `todo`, `doing` or `done`.

## Order

| # | Step | Owner | Status |
| --- | --- | --- | --- |
| 0 | This packet, the standard `docs/standards/imports.md` (draft) and the three rounds in the decision log | agent | done |
| 1 | Decisions, rounds one to seven (2026-11-29) | Benjamin | done |
| 2 | Pull request 1, the checks, no ledger (round four): `laws effect-imports` becomes `laws imports` and adds IM-4, IM-5, IM-7 and IM-8 with tests and a `--write`; `laws boundaries` refuses a relative path out of a package (IM-6); the `sort-imports` `.oxlintrc` (IM-3). IM-2's rule in `laws module-headers` waits for step 4, where the tree is made to meet it | agent | done |
| 3 | Pull request 1, the rewrites, once #130 is on `main` (round six), in the same commits as their checks: tests by name, own-name imports, React and react-dom whole, the app's `@/`, `@inventory/review`'s `"./fixtures/*"` export and the gallery's imports | agent | done |
| 4 | Pull request 2, once #130 and #139 are merged: the 55 `//` lead comments made JSDoc headers, the blank line after every header and IM-2's rule in `laws module-headers`, oxfmt pinned exactly in the catalog, `sortImports` in `.oxfmtrc.json` (`vendor/**` ignored), `bun run format`, the names sorted with `--fix`, oxfmt in the Edit/Write hook | agent | done |
| 5 | After step 4 is on `main` (formatter options decision): `sortTailwindcss` in `.oxfmtrc.json` with the theme stylesheet and `cn` and `cva`, the nine copied registry components ignored; none of our own files is rewritten | agent | done |
| 6 | After step 5: an override setting `experimentalOperatorPosition: "start"` for `packages/**/domain/src/**/*.rules.ts` and `*.transition.ts`, and `bun run format` (16 files in the trial) | agent | done |
| 7 | After step 6, when the fewest open pull requests touch a `package.json`: `sortPackageJson.sortScripts` and `bun run format` (5 files in the trial) | agent | done |
| 8 | Close: `bun run check:full`, `/gallery/review` and the messy sample seen on screen, the standard's status `accepted`, the closing note | agent | done |

Not steps, and Benjamin's throughout: merging each pull request.

Steps 5 to 7 are each one pull request from `main` holding the one option and its reformat, nothing else (formatter
options decision, 2026-11-29). They wait for step 4 because it owns `.oxfmtrc.json` and the exact oxfmt pin.

Step 2 comes before step 3 so that no count can rise while the rewrites run. Step 4 comes last so that the rewrites'
import lines are sorted once, and a branch it conflicts with is repaired by `bun run format` alone.

## Current blocker

None. #130, #139 and #156 are merged.

## Steps 2 and 3, where they stand

Pull request 1 is #156, merged 2026-11-29 (0729900d). `laws imports` (`imports:check`) holds IM-4,
IM-5, IM-7 and IM-8 and wrote 180 files: 402 test imports by their package's name, 117 own-name imports as relative
paths, 111 React imports whole, one app `../` as `@/`. Each repair is in `test/ImportPaths.test.ts`. A React import
holding a comment is left for a person: ten kit files kept `useContext` with a reason inside the import, and the
reason moved by hand to the line above each use. `laws boundaries` holds IM-6 (round seven): the gallery's three
imports of `packages/review/test/fixtures/` now go through `@inventory/review/fixtures/*`, and catalog-web's test of
review's column sizing moved into review. IM-7 met the atoms rule, which refused a whole `react` import; the hook ban
moved to `no-restricted-properties` (round seven). `.oxlintrc.sort-imports.jsonc` and `sort-imports:check` and
`:fix` exist for IM-3; it finds 371 imports, sorted and added to `bun run check` in step 4. oxfmt's `sortImports`
leaves the names in braces alone (tried on 0.80.0), so the two do not fight. After the merge with main, `--write`
ran again over the kit's batch 4; four more kit files (action-bar, file-upload, stepper, tour) held a reason inside
their React import and were done by hand, 14 in all. Steps 2 and 3 are done.

## Step 4, where it stands

Pull request 2 is #192, branch `feat/import-format`, built on main once #156 merged. `laws module-headers` holds IM-2:
a header with no blank line after it is refused at its last line, and 1059 files gained the line. oxfmt is pinned at
`0.80.0` in the root catalog and `.oxfmtrc.json` carries the trial's `sortImports` (`vendor/**` ignored); `bun run
format` reordered 1115 files. Sorting moved 53 tests' `//` lead comments, which had sat under a first import, to the
top of the file, where they became JSDoc headers. `sort-imports:fix` sorted the names in braces; one import with a
comment inside its braces (`data-grid-features.ts`) was sorted by hand. `sort-imports:check` is in `check`,
`check:full` and `check:ci`. `laws format-hook` (a command, as docs/standards/commands-only.md asks) runs oxfmt on each file an agent edits, first among the
Edit/Write hooks.

## Step 5, where it stands

`sortTailwindcss` is in `.oxfmtrc.json` with `packages/foundation/ui-system/ui/src/theme.css` as its stylesheet and `cn` and `cva` as
functions. `bun run format:check` passes with no own file rewritten. The nine copied components it would have
rewritten (combobox, three of the data grid, faceted, file-upload, navigation-menu, sticky-table, table) are held by
an override that turns the option off for `packages/foundation/ui-system/ui/src/components/**`. Tried on a screen and on a `cn(...)` call:
with two classes swapped `format:check` named the file, and `bun run format` put them back. The stylesheet's path moves
with the kit (#205): whichever of the two merges second changes the path in `.oxfmtrc.json` and its override.

## Step 6, where it stands

An override in `.oxfmtrc.json` sets `experimentalOperatorPosition: "start"` for
`packages/**/domain/src/**/*.rules.ts` and `packages/**/domain/src/**/*.transition.ts` (36 files), and `bun run format`
rewrote 16 of them: 15 in the catalog's domain and `Allowance.transition.ts` in usage's. A wrapped `&&`, `||`, `??` or
`+` now starts its line. Each file is the same with its spaces and line ends taken out, and no mutant in either
package's `mutants.json` names one of the 16. The option is experimental: a pull request that moves oxfmt's pin runs
`bun run format:check` and reads what changed in these files.

## Step 7, where it stands

Steps 5 and 6 merged on 2026-11-29 (#217, #221). `sortPackageJson.sortScripts` is in `.oxfmtrc.json`, and
`bun run format` put the scripts of six manifests in order by name: the root's, the app's, the kit (`packages/foundation/ui-system/ui`), the
catalog's domain and web, and usage's domain. Each manifest parses to the same keys and values as before. A branch
that adds a script takes main's order with `bun run format -- <its package.json>`.
Merged 2026-11-29 as #235 (1820fb1e).

## Step 8, where it stands

Done on main at cb06b7e3. IM-3's acceptance asked for a test and none existed: `test/SortImports.test.ts` of the
repository's CLI now runs the root's profile with the installed oxlint, which refuses `{ OrganizationId, MemberId }`
at its line and passes the names in order whatever the order of the lines. Seen on screen in `bun run dev`:
`/gallery/review` opens "Review items.csv", 178 rows, Needs a decision 59 and Ready 119; "Use items_messy.csv" reads
200 rows as Needs a decision 24, Cannot import 21 and Ready 155, "Import 155 items" confirms, and the Result step
reads Imported 155, Not imported 45, Already there 0, All 200, each of the 45 with its reason.

## The trial configuration

The `sortImports` block the trial ran (step 4 starts from it):

```jsonc
"sortImports": {
  "ignoreCase": false,
  "newlinesBetween": true,
  "internalPattern": ["@/"],
  "customGroups": [
    { "groupName": "type-effect", "selector": "type", "elementNamePattern": ["effect", "effect/**", "@effect/**"] },
    { "groupName": "effect", "elementNamePattern": ["effect", "effect/**", "@effect/**"] },
    { "groupName": "type-beep", "selector": "type", "elementNamePattern": ["@beep/**"] },
    { "groupName": "beep", "elementNamePattern": ["@beep/**"] },
    { "groupName": "type-workspace", "selector": "type", "elementNamePattern": ["@inventory/**"] },
    { "groupName": "workspace", "elementNamePattern": ["@inventory/**"] },
    { "groupName": "platform", "elementNamePattern": ["cloudflare:*", "bun:*"] }
  ],
  "groups": [
    ["type-builtin", "value-builtin", "platform"],
    ["type-effect", "effect"],
    ["type-external", "value-external"],
    ["type-beep", "beep"],
    ["type-workspace", "workspace"],
    ["type-internal", "value-internal"],
    ["type-parent", "value-parent", "type-sibling", "value-sibling", "type-index", "value-index"],
    "unknown",
    ["side_effect_style", "side_effect"]
  ]
}
```

## Choices made along the way

- Step 5: the copied components are exempted by an override (`sortTailwindcss: false`), not by `ignorePatterns` as the
  decision's words had it. Ignoring them would have stopped oxfmt formatting those files at all, their import order
  with it; the override leaves only their class strings as they came.
- Step 8: the standard's status is `stable`, not `accepted` as the step's words have it. `docs/` keeps the format's
  three statuses (`draft`, `stable`, `deprecated`) and `bun run docs:check` warns of any other; `stable` is the one a
  finished standard carries here.

## Closing note

2026-11-29. Every own file meets IM-1 to IM-8 and `bun run check` holds each rule: `format:check` (IM-1, oxfmt pinned
at 0.80.0), `module-headers:check` (IM-2), `sort-imports:check` (IM-3), `imports:check` (IM-4, IM-5, IM-7, IM-8) and
`boundaries:check` (IM-6). No law of the goal has a ledger. The work landed in six pull requests: #156 (the checks and
their rewrites), #192 (the headers and the reformat), #209 (the formatter options decision), and #217, #221 and #235
(one option each).

What changed. 180 files had their paths rewritten and 1115 were reordered once; 1059 gained the blank line after
their header. Since then a file's imports are sorted when an agent writes it and refused when they are not. Beyond
import order, `.oxfmtrc.json` sorts Tailwind classes, starts a wrapped line with its operator in the domain's rules
and transition files, and sorts each manifest's scripts; `jsdoc` is unset.

What was learned. A formatter option that rewrites many files is cheapest last and alone: a conflict with main in
steps 5 to 7 was settled by taking main's side of the file and running `bun run format`. oxfmt keeps a comment with
the import under it, so a header needs its blank line before any sort, and a comment inside braces stops both `--fix`
and `imports:fix`, which leave the import for a person. An acceptance line that says "shown by its test" is checked by
opening the test: IM-3's did not exist until the close.