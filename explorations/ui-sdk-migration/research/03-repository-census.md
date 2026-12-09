---
type: Research
title: Where shadcn lives in this repository, and how the migration splits into lanes
description: A census on 2026-12-09 (main at 08748a7ea) of every direct primitive import, components.json, law, lint, export key, Radix selector, consumer, test and document the shadcn-to-ui-sdk move touches, with a lane cut for one pull request in which no two lanes own the same file.
---

# Where shadcn lives in this repository, and how the migration splits into lanes

Read from the worktree `.claude/worktrees/ui-sdk-exploration` (branch `explorations/ui-sdk-migration`, main at
`08748a7ea`) on 2026-12-09. Every count gives the command that produced it. In those commands `K` is
`packages/foundation/ui-system/ui/src/components` and `UI` is `packages/foundation/ui-system/ui`. A count that comes from
reading rather than a command says so. "Not verified" means nobody checked it.

## Summary

- **The kit is one folder, and consumers already reach it through one door.** Outside `@inventory/ui`, no file imports
  `radix-ui`, `@base-ui/react`, `cmdk`, `vaul`, `react-day-picker`, `embla-carousel-react`, `input-otp`,
  `react-resizable-panels`, `recharts` or `@shadcn/react`. The one Radix exception is
  `packages/review/src/Row/Overlay.component.tsx` (`Slot`). The one library that leaks is **sonner**: 17 source files
  and 2 tests import `toast` from `"sonner"` directly.
- **Freezing each export path and its props makes the consumer sweep almost empty.** 124 consumer files (281
  file-and-component pairs) import `@inventory/ui/components/*`, and 13 of the kit's own house pieces import components
  by relative path. If every `@inventory/ui/components/<name>` keeps its export names and props, consumers need edits in
  **5 files** (4 that use Radix CSS variables or state variants, plus `Overlay.component.tsx`). Add 4 more if `data-slot`
  names change, and 19 more if sonner goes. If props follow ui-sdk's shapes instead, at least **42 consumer source files
  and 7 tests** use Radix-shaped props (`asChild`, `onOpenChange`, `onValueChange`, `side`/`align`, `TooltipProvider`,
  focus-outside handlers) and must change, and so may all 124.
- **The Radix-specific styling is almost all inside the kit.** The kit holds 192 `data-[state=…]`, 120
  `group-data-[…]`, 57 `data-[side=…]`, 27 `--radix-*` and 49 `animate-in/out` occurrences. Outside it there are 7
  occurrences in 4 files. Of the 67 top-level component files, 15 import no primitive library, and of the 42 data-table
  and data-grid files, only 7 hold a Radix selector.
- **The checks key on `data-slot` and `data-variant`, not on Radix.** The QA agent's one-line gates, the review-screen
  standard, three runtime selectors, the grid keyboard journey and five test files read `data-slot="…"` names
  (`skeleton`, `separator`, `field-error`, `alert-title`, `sticky-table-frame`, `table-container`,
  `scroll-area-viewport`, `data-grid-cell`) or `data-variant="default"`. No test asserts on `data-state` or on any
  Radix attribute.
- **19 of the 67 components have no importer at all** (accordion, action-bar, aspect-ratio, attachment, bubble,
  carousel, chart, combobox, context-menu, input-otp, marker, menubar, message, message-scroller, navigation-menu,
  pagination, resizable, tabs, tour). Only ledgers, the exports map and tooling fixtures name them. Whether to port or
  drop them is Benjamin's decision. `docs/ui.md` says "shadcn, all installed".
- **The contention files are few and known**: the root `package.json` catalog, `bun.lock`, six workspace
  `package.json` files, the kit's exports map, `theme.css`, five ledger files (128 lines naming kit files), four root
  lint configs, five `components.json` files with their `create-package` template, and the generated
  `docs/commands.md`. Lane 0 owns them all, and a closing lane takes everything that must change last.

## 1. The surface

### 1.1 Direct imports of the underlying libraries

Command: `rg -n -g '!**/node_modules/**' -g '!**/*.md' -g '!**/package.json' -e "(from|import) ['\"](radix-ui|@radix-ui/[a-z-]+|@base-ui/react[a-z/-]*|cmdk|vaul|sonner|react-day-picker|embla-carousel-react|input-otp|react-resizable-panels|@shadcn/react[a-z/-]*|recharts|@floating-ui/react-dom|@dnd-kit/[a-z]+|tw-animate-css|class-variance-authority)['\"]" apps packages scratchpad`

| Library | Import lines | Inside `K` (files) | Outside `K` (non-comment lines) |
| --- | --- | --- | --- |
| `radix-ui` | 43 | 42 files | 1, `packages/review/src/Row/Overlay.component.tsx` (`Slot`) |
| `class-variance-authority` | 30 | 17 files | 0 |
| `sonner` | 29 | `sonner.tsx`, `data-grid/data-grid-cell-variants.tsx`, `data-grid/data-grid-context-menu.tsx`, `data-grid/use-data-grid.ts` | 19 files (below). 4 more lines are doc-comment examples in `Toast.browser.ts` |
| `react-day-picker` | 4 | `calendar.tsx`, `data-table/data-table-date-filter.tsx` | 1, `scratchpad/experiments/data-table/primitives/DataTableDateFilter.component.tsx` (type) |
| `cmdk` | 2 | `command.tsx`, `faceted.tsx` | 0 |
| `@dnd-kit/*` | 7 | `sortable.tsx` | 0 (one string in a tooling test fixture) |
| `embla-carousel-react` | 2 | `carousel.tsx` | 0 |
| `recharts` | 2 | `chart.tsx` | 0 |
| `@floating-ui/react-dom` | 2 | `tour.tsx` | 0 |
| `vaul` | 1 | `drawer.tsx` | 0 |
| `@base-ui/react` | 1 | `combobox.tsx` | 0 |
| `input-otp` | 1 | `input-otp.tsx` | 0 |
| `react-resizable-panels` | 1 | `resizable.tsx` | 0 |
| `@shadcn/react/message-scroller` | 1 | `message-scroller.tsx` | 0 |
| `tw-animate-css` | 1 | 0 | `UI/src/theme.css` (`@import "tw-animate-css"`) |

The 19 files outside the kit that import `toast` from `"sonner"` (17 source, 2 tests):

| Package | Files |
| --- | --- |
| `packages/client` | `src/Toast.browser.ts` |
| `packages/access/web` | `src/People/AddPerson.form.ts` |
| `packages/catalog/web` | `src/Import/Imports.atoms.ts`, `src/Items/ItemEditor.atoms.ts`, `src/Match/MatchStep.screen.tsx`, `src/Result/ResultStep.runtime.ts`, `src/Review/LiveReview.atoms.ts`, `src/Review/ReviewBody.component.tsx`, `src/Review/ReviewConfirm.atoms.ts`, `src/Upload/Upload.atoms.ts`; test `test/Review/reviewHonesty.test.ts` |
| `packages/review` | `src/Region/HeldDownload.browser.ts`, `src/Region/RegionTable.runtime.ts`, `src/Region/ReviewRegion.runtime.ts`; test `test/Region/HeldDownload.test.ts` |
| `apps/inventory` | `src/web/Shell/Shell.atoms.ts`, `src/web/Gallery/JobsReview.component.tsx`, `src/web/Gallery/ReviewGallery.atoms.ts`, `src/web/Gallery/ReviewGallery.screen.tsx` |

`Toaster` is mounted once, from the kit: `apps/inventory/src/web/Shell/Root.component.tsx:32`
(`<Toaster position="top-center" offset={64} richColors closeButton />`).

What each kit file imports from `radix-ui` (command: `rg -U 'import \{[^}]*\} from "radix-ui"' K`):

| Radix import | Kit files |
| --- | --- |
| A real primitive (26) | accordion, alert-dialog, aspect-ratio, avatar, checkbox, collapsible, context-menu, dialog, dropdown-menu, hover-card, label, menubar, navigation-menu, popover, progress, radio-group, scroll-area, select, separator, sheet (Dialog), slider, switch, tabs, toggle, toggle-group, tooltip |
| `Slot` only (11) | attachment, badge, breadcrumb, bubble, button, button-group, faceted, item, marker, sidebar, sortable |
| `Direction` (+ `Slot`) (5) | direction, action-bar, file-upload, stepper, tour |
| No primitive library at all (15) | alert, card, empty, field, input, input-group, kbd, message, native-select, pagination, skeleton, spinner, sticky-table, table, textarea |

The kit holds **67** top-level component files, not 69 (`ls K/*.tsx | wc -l`), plus 24 in `K/data-table/`, 18 in
`K/data-grid/` and 3 hooks in `UI/src/hooks/`. Of the 42 data-table and data-grid files, 38 import no primitive library directly (`data-table-date-filter` imports `react-day-picker` types; `data-grid-cell-variants`, `data-grid-context-menu` and `use-data-grid` import sonner). Their links to Radix go through other kit components and through 7 files with Radix selectors (§1.6).

### 1.2 Where each library is declared

Command: `grep -n '"<lib>"' <pkg>/package.json` for each workspace. All versions come from the root `package.json`
`"catalog"` block (bun catalog). There is no `pnpm-workspace.yaml` and no `package-lock.json`.

| Workspace | UI libraries declared |
| --- | --- |
| root `package.json` (catalog, from line 95) | `@base-ui/react ^1.9.0`, `@dnd-kit/* (4)`, `@floating-ui/react-dom`, `@shadcn/react ^0.3.1`, `class-variance-authority`, `cmdk`, `cn`, `embla-carousel-react`, `input-otp`, `lucide-react`, `radix-ui ^1.8.4`, `react-day-picker ^10.0.2`, `react-resizable-panels`, `recharts`, `sonner ^2.0.8`, `tailwindcss ^4.3.5`, `tw-animate-css`, `vaul`; `react`/`react-dom ^19.3.1`, `@types/react ^19.3.3` |
| `UI/package.json` | all of the above but `cn`'s peers, plus `@tanstack/react-table`, `@tanstack/react-virtual`, the two fonts |
| `apps/inventory/package.json` | `@base-ui/react`, `@floating-ui/react-dom`, `@shadcn/react`, `class-variance-authority`, `cmdk`, `embla-carousel-react`, `input-otp`, `radix-ui`, `react-day-picker`, `react-resizable-panels`, `recharts`, `sonner`, `tw-animate-css`, `vaul`; devDependency `@shadcn/lint 0.2.5`. Why the app declares the kit's libraries is not verified. |
| `packages/review` | `radix-ui`, `sonner`, `@inventory/ui` |
| `packages/access/web`, `packages/catalog/web` | `sonner`, `@inventory/ui` |
| `packages/client` | `sonner` |
| `packages/foundation/ui-system/form`, `apps/docs`, `apps/taxonomy` | `@inventory/ui` (docs and taxonomy only for `theme.css`) |

React 19.3 and `@types/react` 19.3.3 already meet ui-sdk's peer range (`react >=19`, `@types/react >=19.2.10`, per
research 01, finding 4), so the migration needs no React upgrade.

### 1.3 The `components.json` files

`find apps packages -name components.json`: five files, all `"style": "new-york"`, `iconLibrary: lucide`, the
same `@diceui` and `@tablecn` (`radix-vega`) registries, `utils: "cn"`.

| File | `tailwind.css` | `aliases.components` | Used for |
| --- | --- | --- | --- |
| `UI/components.json` | `src/theme.css` | `@inventory/ui/components` | Where `bunx shadcn add … --cwd UI` writes (`docs/kit.md`, "Add it") |
| `packages/review/components.json` | `../foundation/ui-system/ui/src/theme.css` | `@inventory/ui/components` | The shadcn CLI and MCP aliases for that package |
| `packages/access/web/components.json` | `../../foundation/ui-system/ui/src/theme.css` | `@inventory/ui/components` | same |
| `packages/catalog/web/components.json` | `../../foundation/ui-system/ui/src/theme.css` | `@inventory/ui/components` | same |
| `apps/inventory/components.json` | `src/web/index.css` | `@/Shell` (`lib: @/Runtime`) | The app's `@/` alias, which IM-9 cites (`docs/standards/imports.md:130`) |

Code that writes or reads them:

| File | What it does with `components.json` |
| --- | --- |
| `packages/tooling/tool/cli/src/commands/CreatePackage/CreatePackage.data.ts:325-353` | `screenFiles` writes a `components.json` into every new web package, with `"$schema": "https://ui.shadcn.com/schema.json"` and the `@tablecn … radix-vega` registry, and the lint script `-c …/.oxlintrc.shadcn.jsonc` (line 81) |
| `packages/tooling/tool/cli/test/CreatePackage.test.ts:396,872`, `CreatePackage.slow.test.ts:171` | Assert that the file is written, or left out |
| `packages/tooling/tool/cli/src/commands/Laws/EffectImports.check.ts:73` and `Laws/internal/importPathsCode.ts:87,279` | IM-5: the vendored folders "keep the aliases `components.json` writes" (they import siblings as `@inventory/ui/components/x`, not relatively) |

### 1.4 Laws, lints and configs that name the kit

| Rule or config | File | What it holds | Effect on the migration |
| --- | --- | --- | --- |
| Design-system lint (`@shadcn/lint 0.2.5`, 6 rules, all errors) | `.oxlintrc.shadcn.jsonc` | `settings.shadcn.ui = "@inventory/ui/components"`. `no-restyle` reads the import path to know which elements are kit components. Inside `**/ui/src/components/**`, 4 of the 6 rules are off | It keys on the import path, not on Radix, so it keeps working if paths stay. It is shadcn's package: keeping it after shadcn is gone is a decision |
| Lint scripts running it | `UI`, `packages/review`, `packages/access/web`, `packages/catalog/web`, `packages/foundation/ui-system/form`, `apps/inventory` (`lint` and `lint:shadcn`) | `-c …/.oxlintrc.shadcn.jsonc` | A rename touches 6 `package.json` files, `CreatePackage.data.ts`, `ConfigSync.test.ts:325-384`, `CommandsPage.data.ts:164` and the generated `docs/commands.md:855-874` |
| Hand-rolled elements (`react/forbid-elements`) | `.oxlintrc.web.jsonc:33-113` | 18 native elements are refused outside the kit. Each message names `@inventory/ui/components/<x>` | Unchanged if paths stay |
| Atoms rule | `.oxlintrc.atoms.jsonc:12-60` | Refuses `radix-ui/internal`, `@radix-ui/react-use-*` and `@radix-ui/react-compose-refs`, and every effect or state hook | Needs an equivalent entry for any ui-sdk export that is state or an effect by another name (not verified that any exists) |
| The kit's own atoms profile | `UI/.oxlintrc.kit.json` | Reads all of `src/components` and `src/hooks` against the atoms rule | New ui-sdk wrappers may not use `useState` or `useEffect` (§6) |
| The kit's web profile | `UI/.oxlintrc.json` | Ignores `src/components/**` and `src/hooks/**` | Unchanged |
| Assertions | `.oxlintrc.assertions.jsonc` | 29 lines name kit files (for example `K/sonner.tsx:81`) | Each rewritten file's line has to be re-checked. Contention point |
| fallow | `.fallowrc.jsonc:58-60,234,288` | `@shadcn/lint` in `ignoreDependencies`. `K/**` left out of duplication and health | Unchanged unless the lint goes |
| Traits | `traits.ts:24-25` | `K/**` and `UI/src/hooks/**` left out of trait checks | Unchanged |
| Vendored-folder exemptions | `packages/tooling/tool/cli/src/commands/Laws/internal/uiPackages.ts:103-146` (`kitVendored`, `vendoredFolders`, `isVendoredUi`) | Read by `EffectImports`, `Throw`, `LoopLaws`, `Locale`, `PropsTypes`, `Defaults`, `Exports`, `Internals`, `LiteralCase`, `ModuleFolders`, `SchemaOperations`, `Unions`, the idiom hook and `Silenced.check.ts:60` | While the wrappers stay in `K`, the UI-grammar laws keep leaving them out. Moved anywhere else, they must pass component-names, props-types, atom-builds and fast-refresh |
| `laws exports` | `docs/laws.md:978-981`, `Exports.check.ts` | Exactly one key for every file under `src/components` and `src/hooks`, and no wildcard | Adding, removing or renaming a kit file edits the exports map. Contention point |
| Kit ledgers | `UI/ledgers/{readonly,assertions,literal-aliases,locale-format,plural-helpers}.json` | 128 lines name kit files (`rg -c 'ui-system/ui/src/(components\|hooks)/' -g '**/ledgers/*.json'`: 78 + 29 + 8 + 7 + 6) | They only fall. A fresh file has no line and must be clean (`docs/kit.md`: "Never add it to a ledger"). The readonly ledger is due to go ([codemods decision of 2026-12-05](../../codemods/decisions/2026-12-05-readonly-leaves-the-vendored-components.md)); whether that has landed is not verified |
| Turbo inputs | `packages/tooling/tool/cli/turbo.json:1215` | `!$TURBO_ROOT$/K/**` | Unchanged |
| App map | `packages/tooling/tool/app-map/src/StackMarkers.data.ts:14-45` | Detects "Radix UI" in a mapped app by `Symbol.for("radix…")` | The marker disappears from our own app's map. `Stack.test.ts` uses fixtures (not verified) |
| App map components | `packages/tooling/tool/app-map/src/Components.rules.ts` and `targets/inventory*.json` (2-3 `data-slot` lines each) | Names our app's components by `[data-slot]` and `data-variant` | Map output changes if slot names change |
| `docs:check` and other doc laws | `docs/laws.md:1-50` | The kit passes the full Effect profile (Stage D ended 2026-11-30) | New wrapper code must pass it from the first commit |

No law mentions `data-state` (`rg -l 'data-state' packages/tooling` returns nothing). `data-slot` appears in the
tooling only in the app map and in `componentNamesCode.ts:24` ("no `data-slot` is read").

### 1.5 `@inventory/ui` exports that consumers depend on

`node -e` over `UI/package.json` finds **123 keys**:

| Kind | Keys | Used outside the kit (non-scratchpad) |
| --- | --- | --- |
| `./components/<name>` (top level) | 67 | 38 |
| `./components/data-table/*` | 24 | 13 |
| `./components/data-grid/*` | 18 | 5 |
| `./hooks/*` | 3 | 3 (`use-data-table` 13 imports, `use-debounced-callback` 4, `use-mobile` 4) |
| Pattern keys (`./*.component`, `./*.atoms`, `./*.rules`, `./*.browser`, `./*.data`, `./*.hook`, `./internal/*: null`) | 7 | the house pieces |
| `./theme.css`, `./utilities.css`, `./StorageTwin`, `./package.json` | 4 | `theme.css` in `apps/inventory/src/web/index.css:5`, `apps/docs/src/site.css:1`, `apps/taxonomy/app.css:1` |

Command for the used keys: the import census in §2, deduplicated by key.

### 1.6 The theme, and Radix state selectors

`UI/src/theme.css` (305 lines): `@import "tailwindcss" source(none)`, `@import "tw-animate-css"`,
`@import "./utilities.css"`, two `@font-face`, `@custom-variant dark`, `:root` and `.dark` tokens, `@theme inline`
(colour, radius, font, chart and sidebar tokens), `@theme` (chip radius, label-value grids, the `progress-slide`
animation), `@utility cv-auto`, `@layer base`, and a reduced-motion block. It has 136 custom-property lines and no Radix
selector or variable. `UI/src/utilities.css` (197 lines) holds the `scroll-fade-*` and `shimmer` utilities for the chat
components, also with no Radix reference. So the theme needs no rewrite: it gains ui-sdk's `layer.css`, imported above
Tailwind (research 01, finding 3). The exact import order is not verified against Tailwind 4's `source(none)` entry.

Selector census. Command: `rg -o -e '<pattern>' K UI/src/hooks | wc -l` for the kit, and the same over `apps packages`
minus the kit for the rest. Patterns overlap: a `group-data-[state=open]` counts under both `data-[state=` and
`group-data-[`.

| Pattern | Kit occurrences (files) | Outside the kit |
| --- | --- | --- |
| `data-[state=…]` | 192 (28) | 2 (2) |
| `group-data-[…]` | 120 (16) | 2 (2) |
| `data-[slot=…]` (child-slot selectors) | 81 (16) | 0 |
| `data-[side=…]` | 57 (10) | 0 |
| `data-[variant=…]` | 44 (10) | 0 |
| `data-[size=…]` | 42 (7) | 0 |
| `data-[orientation=…]` | 35 (5) | 1 (1) |
| `has-data-[…]` | 35 (11) | 0 |
| `data-[disabled…]` | 32 (11) | 0 |
| `data-[active…]` | 29 (4) | 0 |
| `--radix-*` CSS variables | 27 (13) | 3 (2) |
| `data-[vaul…]` | 25 (1, `drawer.tsx`) | 0 |
| `data-[collapsible=…]` | 21 (1, `sidebar.tsx`) | 0 |
| `**:data-[…]` | 20 (4) | 0 |
| `peer-data-[…]` | 14 (1) | 0 |
| `origin-(--…)` | 12 (9) | 0 |
| `data-[inset…]` | 9 (3) | 0 |
| `data-[motion…]` | 8 (1) | 0 |
| `--anchor-*`, `--available-*`, `--transform-origin` (Base UI's) | 5 (1, `combobox.tsx`) | 0 |
| `data-open:`-style shorthands | 28 (8: combobox 3, data-grid-cell-preview 3, data-grid-cell-variants 2, file-upload, the date, faceted and slider filters, the column header) | 0 |
| `animate-in` / `animate-out` (tw-animate) | 49 (17) | 0 |
| `data-slot="…"` attributes written | 495 (78 files hold `data-slot=` lines) | house pieces: `PageHeader` (7), `Views` (2) |

Not every `data-[slot=]`, `data-[variant=]` or `data-[size=]` selector is Radix: shadcn writes those attributes itself,
and the wrappers can keep them. The Radix-only rewrites are `data-[state=]`, `data-[side=]`, `data-[orientation=]`,
`data-[disabled]`, `data-[highlighted]`, `data-[placeholder]`, `data-[motion]`, `data-[vaul…]`, the `--radix-*`
variables and tw-animate's enter and exit classes, which key on `data-state`.

Lines with a Radix-specific selector, per kit file (`grep -c` of the Radix-only patterns, so lines, not occurrences):
menubar 8, attachment 7, context-menu 7, dropdown-menu 7, sheet 7, sidebar 7, navigation-menu 6, tabs 6, select 5,
dialog 3, slider 3, data-table-sort-menu 3, data-grid-cell-variants 3, alert-dialog 2, combobox 2, stepper 2, switch 2,
data-table-column-header 2, data-table-filter-menu 2, and 1 each in accordion, action-bar, button-group, checkbox, drawer,
faceted, field, file-upload, hover-card, popover, separator, table, toggle, tooltip, tour, data-table.tsx,
data-grid-column-header, data-grid-select-column.

The 7 occurrences outside the kit (the only consumer CSS the migration must touch if paths and props stay):

| File | Line | Dependency |
| --- | --- | --- |
| `apps/inventory/src/web/Shell/AppSidebar.component.tsx` | 104, 293 | `w-(--radix-dropdown-menu-trigger-width)` |
| `packages/catalog/web/src/Assistant/TableAssistant.component.tsx` | 324 | `max-h-(--radix-popover-content-available-height)` |
| `packages/catalog/web/src/Assistant/TableAssistant.component.tsx` | 385 | `group-data-[state=open]:rotate-90` |
| `UI/src/AgentRun.component.tsx` (a house piece) | 104 | `group-data-[state=open]:rotate-90` |
| `apps/inventory/src/web/Shell/AppShell.component.tsx` | 73 | `data-[orientation=vertical]:h-4` on `Separator` |

### 1.7 `data-slot` names that code outside the kit relies on

Command: `rg -n -e 'data-slot' -e 'data-variant' <non-kit source, tests, docs, agents>`.

| Name | Who reads it |
| --- | --- |
| `sticky-table-frame` | `packages/review/src/Grid/ReviewGrid.runtime.ts:581`, `packages/review/src/Region/RegionTable.runtime.ts:379`, `.claude/agents/qa.md:62` |
| `table-container` | `.claude/agents/qa.md:62`, `docs/patterns.md:255` |
| `scroll-area-viewport` (Radix ScrollArea) | `packages/foundation/browser/browser/src/Dom.browser.ts:61` |
| `data-grid-cell` | `apps/inventory/cli/src/commands/Journey/GridKeys.command.ts:102,143` (`bun run grid:keys`) |
| `button` with `data-variant="default"` | `docs/standards/review-screen.md:18` (one filled button), `.claude/agents/qa.md:56` |
| `skeleton`, `separator` | `packages/review/test/Region/ReviewToolbar.test.ts:33-42`, `ReviewRegion.render.test.ts:81,92`, `UI/test/PageHeader.test.ts`, `packages/catalog/web/test/Upload/UploadStepSkeleton.test.ts:9` |
| `field-error`, `alert-title` | `packages/foundation/ui-system/form/test/FormHook.test.ts:417,421` |
| `[data-slot]` (any) | the app map's component rules and targets (§1.4) |

The wrappers write these attributes themselves (shadcn's convention), so a wrapper that keeps writing the same
`data-slot` keeps every one of these readers working. ui-sdk parts also write `data-slot` (research 01, finding 3).
Whether ui-sdk's own value overrides or merges with a wrapper's is not verified, and it must be checked on the first
component of each lane.

## 2. Consumers

Command (alias imports): `rg -n --no-heading -g '!**/node_modules/**' -g '!**/*.md' -e "^\s*(import|export)\b.*from\s+[\"']@inventory/ui/components/[a-z0-9/-]+[\"']" -e "^\s*\}\s*from\s+[\"']@inventory/ui/components/" apps packages scratchpad`
(615 lines, 599 distinct file-and-component pairs). The house pieces in `UI/src` import components by relative path
(IM-5), counted separately with `rg "from ['\"](\./|\.\./)+(src/)?components/…" UI/src UI/test` (13 files, 29 pairs).

### 2.1 Files and pairs by package

| Package | Files | Pairs | Compared with the brief |
| --- | --- | --- | --- |
| `packages/catalog/web/src` | 44 | 85 | brief 47 = 44 + 3 tests |
| `packages/catalog/web/test` | 3 | 3 | |
| `packages/access/web/src` | 26 | 75 | brief 28 = 26 + 2 tests |
| `packages/access/web/test` | 2 | 5 | |
| `packages/review/src` | 24 | 61 | matches |
| `packages/review/test` | 7 | 8 | matches |
| `apps/inventory/src` | 14 | 30 | matches |
| `apps/inventory/test` | 2 | 2 | |
| `packages/foundation/ui-system/form/src` / `test` | 1 / 1 | 8 / 4 | |
| `UI/src` house pieces (relative) | 13 | 29 | |
| `UI/test` | 8 | 14 | |
| Kit-internal (`K/**`, `UI/src/hooks`) | 60 + 2 | 220 + 7 | brief "foundation/ui-system 76" ≈ 60 + 2 + 8 + 2 + a few comment lines |
| `scratchpad/experiments/data-table` | 22 | 77 | not run by hosted CI |
| `packages/tooling` | 0 import lines | | brief's 2 are strings in `CreatePackage.data.ts` and `ScratchTemplates.data.ts` |
| **Consumers outside the kit and scratchpad** | **124** | **281** | |

### 2.2 Components each package imports (distinct importing files)

| Package | Components (files) |
| --- | --- |
| catalog/web src | button 29, alert 17, data-table-features 5, field 3, data-table-records 3, stepper 2, spinner 2, skeleton 2, popover 2, native-select 2, item 2, alert-dialog 2, radio-group, progress, label, input, file-upload, dialog, data-table-toolbar, data-table-pagination, data-table-faceted-filter, data-table-config, data-table-column-header, data-table-cards, data-table, collapsible (1 each) |
| access/web src | button 21, input 12, field 12, dialog 8, card 6, spinner 2, skeleton 2, native-select 2, label 2, checkbox 2, alert-dialog 2, separator, item, collapsible, alert (1 each) |
| review src | button 12, tooltip 5, data-table-features 5, skeleton 4, sticky-table 3, scroll-area 3, button-group 3, toggle-group 2, sheet 2, checkbox 2, and 1 each: spinner, separator, progress, popover, native-select, label, item, input-group, input, hover-card, field, empty, dropdown-menu, drawer, data-table-view-options, data-table-faceted-filter, data-table-column-header, badge, alert-dialog, alert |
| apps/inventory src | button 7, alert 4, skeleton 2, sidebar 2, dropdown-menu 2, data-table-records 2, and 1 each: tooltip, toggle-group, sonner, separator, item, use-data-grid, data-grid-types, data-grid-features, data-grid, breadcrumb, avatar |
| form src | textarea, switch, spinner, native-select, input, field, button, alert (1 each, all in `Form.component.tsx`) |
| UI house pieces (relative) | data-table-features 6, skeleton 4, tooltip 2, button 2, and 1 each: sticky-table, spinner, kbd, input-group, collapsible, and 9 data-table modules |
| Tests (all packages) | tooltip 5, data-table-features 6, data-grid-utils 4, native-select 2, input 2, textarea, switch, dialog, card, button, file-upload, data-table-faceted-filter, data-table-types 2, data-table-config 2, data-grid-types 2, data-grid-features 2, and others once |

Across all consumers outside the kit and scratchpad (files): button 71, alert 24, input 17, field 17,
data-table-features 16, tooltip 11, skeleton 10, dialog 10, native-select 8, card 7, spinner 6, item 5,
data-table-records 5, alert-dialog 5, label 4, checkbox 4, data-grid-utils 4, then 3 or fewer each.

**No importer anywhere** (apps, packages, house pieces, kit internals, scratchpad), checked one by one with
`rg -l -e "(components/|\./)<name>(\.tsx)?[\"']" apps packages scratchpad`, where the only hits are ledgers, tooling test
fixtures and a ts-morph probe: accordion, action-bar, aspect-ratio, attachment, bubble, carousel, chart, combobox,
context-menu, input-otp, marker, menubar, message, message-scroller, navigation-menu, pagination, resizable, tabs, tour
(**19**). Used only by other kit files or the scratchpad: calendar, command, direction, faceted, select, slider,
sortable, table, toggle.

### 2.3 Hot spots (files importing more than five components)

| File | Components |
| --- | --- |
| `packages/foundation/ui-system/form/src/Form.component.tsx` | 8 |
| `UI/src/ListTable.component.tsx` (relative) | 7 |
| `packages/review/src/Queue/ReviewQueue.component.tsx` | 7 |
| `packages/review/src/Grid/GridRow.component.tsx` | 6 |
| `packages/catalog/web/src/Items/ItemsPageBody.component.tsx` | 6 |
| `packages/access/web/src/Session/Authenticator.component.tsx` | 6 |
| Kit-internal: `data-grid/data-grid-cell-variants.tsx` 15, `data-table/data-table-filter-menu.tsx` 14, `data-table-slider-filter.tsx` 10, `data-grid/data-grid.tsx` 10, `data-table-toolbar.tsx` 9, `data-table-sort-menu.tsx` 9, `sidebar.tsx` 7, `data-table-records.tsx` 7, `data-table-date-filter.tsx` 7, `data-grid-data-cell.tsx` 7, `hooks/use-data-table.ts` 6, `data-table-faceted-filter.tsx` 6, `data-grid-cell-preview.tsx` 6 | |
| Scratchpad: `DataTableFilterMenu.component.tsx` 11, five more with 6-7 | |

How the kit's components import each other (who imports whom inside `K`): button ← 11+ files (action-bar,
alert-dialog, attachment, calendar, carousel, combobox, data-grid and data-table files); separator ← button-group,
field, item, sidebar and three data-table filters; popover ← faceted, data-grid-cell-variants and four data-table
filters; direction ← use-data-grid and seven data-table files; input ← input-group, sidebar, data-grid-search and three
data-table files; dialog ← command, data-grid-paste-dialog; sheet, skeleton, tooltip, input ← sidebar; toggle ←
toggle-group; label ← field, the slider filter; textarea ← input-group, cell variants; select ← three data-table files;
command ← faceted, cell variants; calendar ← cell variants and two data-table filters. With frozen APIs, this graph does
not order the lanes, because every file keeps compiling against its siblings' unchanged exports. Without frozen APIs it
does: leaves (button, separator, label, input, popover, direction) must go first.

### 2.4 Consumer edits: props stable or not

Command for Radix-shaped props: `rg -o -g '*.{ts,tsx}' -e '<prop>' apps packages | grep -v -E '^UI/src/(components|hooks)/|^packages/tooling/'`.

| Prop or part | Hits | Files |
| --- | --- | --- |
| `asChild` | 28 | 21 |
| `onOpenChange` | 39 | 20 |
| `onValueChange` | 16 | 9 |
| `onCheckedChange` | 6 | 6 |
| `onSelect=` | 14 | 2 |
| `side="` / `align="` | 15 | 10 |
| `sideOffset` / `alignOffset` | 3 | 2 |
| `TooltipProvider` | 13 | 6 |
| `delayDuration` | 1 | 1 |
| `onOpenAutoFocus`, `onCloseAutoFocus`, `onEscapeKeyDown`, `onPointerDownOutside`, `onInteractOutside`, `onFocusOutside` | 10 | 5 |
| `collisionPadding` | 1 | 1 |
| `defaultOpen` | 3 | 2 (one is a false positive, `defaultOpenAllTags` in `App.layer.ts`) |

Union: 53 files outside the kit = 42 consumer source files + 4 UI house pieces (`ThemeToggle`, `TableSearch`,
`ProposedValue`, `ListTable`) + 7 tests. By package: review 15 (+4 tests), access/web 11 (+1), catalog/web 9 (+1),
apps/inventory 6, form 1 (+1). The heaviest: `AppSidebar.component.tsx` 21, `review/src/Row/Overlay.component.tsx` 9,
`ActivityPanel`, `GridRow`, `TableAssistant` 7 each, `PhoneDrawer` 6, `WorkList` and `ReviewTableOptions` 5.

| Strategy | Consumer files to edit |
| --- | --- |
| **Adapter: every `@inventory/ui/components/<name>` keeps its export names and prop types** (Radix-shaped props mapped to ui-sdk inside the wrapper) | **5**: the 4 class files in §1.6 plus `Overlay.component.tsx` (Radix `Slot`). **+4** if `data-slot` names change (`ReviewGrid.runtime.ts`, `RegionTable.runtime.ts`, `Dom.browser.ts`, `GridKeys.command.ts`). **+19** if sonner is replaced (§1.1; `Root.component.tsx` mounts `Toaster` through the kit path and stays). **+5 tests** if `data-slot` names or the checkbox/switch `aria-checked` markup change (§3) |
| **Native: wrappers expose ui-sdk's own props and parts** | at least the 49 non-kit files above (42 + 7 tests) plus the 4 house pieces, and up to all 124 consumers + 13 house pieces + 60 kit-internal importers wherever a part name changes |

## 3. Tests and visual checks

Command for rendering tests: `rg -l -e 'renderToString|renderToStaticMarkup|createRoot|react-dom/client|react-dom/server' apps packages --glob '**/test/**'`
finds 28 files. One is a tooling fixture (`ImportPaths.test.ts`) and 3 are support files. There is no `*.test.tsx`, no
Testing Library, no Storybook and no snapshot file (`rg 'toMatchSnapshot|toMatchInlineSnapshot|__snapshots__'`
returns nothing).

| Test file | Renders | Asserts on | Breaks if |
| --- | --- | --- | --- |
| `UI/test/PageHeader.test.ts` | `PageHeader`, `Views` with the kit `Skeleton` | 18 exact-markup strings with Skeleton's `data-slot="skeleton" class="animate-pulse rounded-md bg-accent …"`, `role="group"` | Skeleton's markup or classes change |
| `packages/catalog/web/test/Upload/UploadStepSkeleton.test.ts` | the upload step's skeleton | one exact-markup string with 4 `data-slot="skeleton"` and `aria-busy` | the same |
| `packages/review/test/Region/ReviewToolbar.test.ts` | the review toolbar | counts of `data-slot="separator"` (2, 1) and `data-slot="skeleton"` (2) | Separator stops writing `data-slot="separator"` |
| `packages/review/test/Region/ReviewRegion.render.test.ts` | `ReviewRegion` | `data-slot="skeleton"`, 11 `aria-label`s, `role="status"`, `aria-labelledby` | slot or ARIA output changes |
| `packages/foundation/ui-system/form/test/FormHook.test.ts` | the form's bound fields (Input, Switch, NativeSelect, Textarea, Field, Alert) | `aria-invalid="true"` on `<input>`, `aria-checked="true"/"false"` (Radix Switch/Checkbox render a `button role=switch`), `role="alert"`, `role="status"`, `data-slot="field-error"`, `data-slot="alert-title"` | Switch/Checkbox markup or ARIA changes, or the field/alert slot names do |
| `UI/test/ListTable.test.ts` | `ListTable` | exact `<span class=…>` cells, roles | the house table's markup changes |
| `packages/access/web/test/People/People.test.ts`, `SignIn/SignIn.form.test.ts` | People page, sign-in form | roles, `aria-*` (People's 27 `role` hits are mostly the person's role, `admin`/`viewer`) | low risk |
| `packages/review/test/{Grid/GridRow,Region/FacetFilter,Region/ReviewImport,Row/CellValue}.test.ts` | review rows and filters | `aria-*`, `onOpenChange`-style props passed through | prop shapes change |
| `packages/catalog/web/test/{Activity/ImportDecisions,Activity/PastImports,Result/ChangedList,Result/ResultTable,Review/ReviewLines,Review/ReviewPopovers,Review/ReviewStepSkeleton,Upload/SheetChooser,Import/ImportPage}.test.ts` | catalog screens | the screens' own markup (`font-mono` spans, step boxes) | low risk: no kit-specific attribute |
| `UI/test/TableSkeleton.test.ts`, `apps/inventory/test/web/Shell/session.test.ts`, `access/web/test/AuditEvents/AuditEvents.test.ts` | | | low risk |
| `UI/test/support/renderButton.ts`, `Table.twin.ts` | helpers that the kit's own doc-comment examples import (`K/*.tsx` → `../../test/support/…`, 16 lines) | | the helpers' imports change |

No test asserts on `data-state`, `data-side`, `aria-expanded`, `aria-pressed`, `data-variant` or any `radix` string
(`rg -l -e '<attr>' apps packages --glob '**/test/**'` returns nothing for each).

Visual checks that are not Vitest:

| Check | Where | Key it reads |
| --- | --- | --- |
| The QA agent's one-line gates (filled-button count, words outside the table, sticky header, no sideways scroll) | `.claude/agents/qa.md:56-62` | `button[data-variant=default]`, `[role=dialog]`, `[role=alertdialog]`, `[role=tooltip]`, `[role=region]`, `[data-slot=sticky-table-frame]`, `[data-slot=table-container]` |
| One filled button | `docs/standards/review-screen.md:18` | `[data-slot="button"][data-variant="default"]` |
| Grid keyboard journey (`bun run grid:keys`) | `apps/inventory/cli/src/commands/Journey/GridKeys.command.ts` on the dev-only `/gallery/grid` | `[data-slot="data-grid-cell"][data-row-id][data-column-id]` |
| Review gallery (dev only) | `/gallery/review` (`apps/inventory/src/web/Gallery/ReviewGallery.screen.tsx`) | a page of review-region states to look at: the closest thing to a component gallery |
| App-map Playwright specs | `packages/tooling/tool/app-map/targets/specs/{seed,refused-sign-in}.spec.ts`, targets `inventory*.json` | `[data-slot]` component naming |
| Lighthouse | `apps/inventory/cli/test/Lighthouse.test.ts` | not checked in detail |
| First-load chunk budget | `apps/inventory/vite.config.ts:265-286` (`chunkSizeWarningLimit: 1150`) | a warning, not a failure, while two primitive libraries coexist |
| QA evidence log | `docs/qa/QA.md` (appended by the `qa` agent) | |

## 4. Docs and agent kit that name shadcn

Command: `rg -c -i 'shadcn' docs .agents .claude .codex .cursor .junie .gemini .grok CLAUDE.md AGENTS.md README.md .mcp.json opencode.jsonc lefthook.yml .github turbo.json .fallowrc.jsonc package.json`
(line counts). The root `CLAUDE.md` does not name shadcn. Its UI section says "Compose the installed components
(`@inventory/ui`)".

| File | Lines | What changes |
| --- | --- | --- |
| `docs/kit.md` | 19 | "Data grid (tablecn)" (`shadcn add …`), "Added from the registry by hand", "Finding and adding a component" (the shadcn MCP server, the `@shadcn`/`@diceui`/`@tablecn` registry table, `bunx shadcn@latest add`, `yes n \|`, "Never `--overwrite`", the server setup TOML), "The two design lints" (`@shadcn/lint`, `lint:shadcn`), and the starter patches (`data-sticky`, `aria-pressed`). One stale line is noted in §6 |
| `docs/ui.md` | 2 | Line 16, "(shadcn, all installed) … Do not add another UI library"; line 65, "shadcn's `TableCell` does not wrap" |
| `docs/standards/building-screens.md` | 2 | Lines 10-14, "the installed shadcn components … then a registry component (`bunx shadcn@latest add`)". Its check says each new file in `K` "came from a registry" |
| `docs/standards/imports.md` | 3 | Lines 95-96, 120, 130-131 (IM-5 and IM-9 cite `components.json`) |
| `docs/standards/internals.md:152`, `docs/standards/new-packages.md:56` | 1 each | `components.json` in the vendored-alias rule and in what `create-package` writes |
| `docs/standards/review-screen.md:18`, `docs/patterns.md:255` | 1 each | `data-slot` selectors (keep or rename) |
| `docs/agents.md:48` | 1 | Skill table: "`shadcn`, with the `shadcn` MCP server" |
| `docs/architecture.md:370` | 1 | "the vendored shadcn, Dice UI and tablecn components" |
| `docs/laws.md:980` | 1 | "a component the shadcn CLI adds cannot be forgotten" |
| `docs/commands.md:855-874` | 3 | Generated by `bun run beep docs commands --write`, never hand-edited. Follows any `lint:shadcn` rename and `CommandsPage.data.ts:164` |
| `docs/upstream-internals-of-the-vendored-packages.md:151` | 1 | "the shadcn registry components" |
| `README.md:162,190` | 2 | "every shadcn/ui component …", "shadcn/ui" in the layout tree |
| `AGENTS.md:13` | 1 | Where the shadcn MCP server is set up |
| `.mcp.json:25-27` | 2 | The `shadcn@4.23.0 mcp` server |
| `.codex/config.toml:26-29,207` | 4 | The `[mcp_servers.shadcn]` block and the `shadcn` skill enable |
| `.claude/settings.json:24,64` | 2 | `mcp__shadcn` allowed, `shadcn` in `enabledMcpjsonServers` |
| `.claude/agents/frontend.md:62,135` (and its component inventory, lines ~30-40) | 2 | "ask the shadcn tools (`mcp__shadcn`) or the `shadcn` skill", `lint:shadcn` |
| `.claude/agents/qa.md:56-62` | 0 (selectors) | `data-slot` and `data-variant` gates (§3) |
| `.agents/skills/shadcn/` (22 files: `SKILL.md` 67 lines naming shadcn, `cli.md` 37, `registry.md` 21, `mcp.md` 15, `customization.md` 12, `design-system.md` 10, `evals/evals.json` 9, `rules/*.md`, `agents/openai.yml`, `scripts/`, `assets/`, `LICENSE`), linked as `.claude/skills/shadcn` | | Remove. Replace it with ui-sdk's version-matched skill at `node_modules/@ui-sdk/core/skills/ui-sdk/SKILL.md` (research 01, finding 5) |
| `.agents/skills/README.md:87` | 1 | Provenance row for the shadcn skill |
| `.agents/skills/create-beep-app/SKILL.md:19` | 1 | "shadcn/ui" in the `base` capability (describes the starter, so possibly kept) |
| `.agents/traits/compose-installed-ui-primitives.md:5` | 0 | "Registry implementations" in its applicability |
| `.fallowrc.jsonc:58-60` | 2 | `@shadcn/lint` |
| `package.json:126` (root catalog) | 1 | `@shadcn/react` |
| `UI/package.json` `description` | | "the vendored shadcn, Dice UI and tablecn components" |

History is not rewritten. 12 goal files and 26 exploration files name shadcn
(`rg -l -i shadcn goals explorations`: ideal-architecture 5, module-taxonomy 5, data-table 5, documentation 3, fallow 2,
check-selection 2, codemods 1, i18n 1, and this packet 2). Frozen `DECISIONS.md` files and answered decisions cannot
be edited (`bun run check` refuses it).

## 5. Lane cut for one pull request

### 5.1 The premise: freeze the public API first

Lanes can run in parallel only if each `@inventory/ui/components/<name>` keeps its export names and prop types (the
adapter strategy in §2.4). Then:

- each lane owns a set of kit files and nothing else, and a sibling's half-done rewrite cannot break its compile;
- the kit's internal import graph (§2.3) puts no order on the lanes;
- consumers stay untouched apart from the 5 files in §2.4, which one small lane owns;
- the exports map, the 123 keys and `laws exports` stay unchanged unless a file is added or removed.

The dependency-order method of research 01 (finding 8: leaves first, then the wrappers that import them) applies only
if the API is not frozen. Freezing it removes the ordering and keeps lanes independent. Any prop that cannot be kept
(Radix's `asChild` has no ui-sdk equivalent that this census verified) becomes a named exception, decided before
lanes start.

### 5.2 Contention files and who owns them

| File | Touched by | Owner and serialization |
| --- | --- | --- |
| root `package.json` (`catalog`) | install @ui-sdk/*, remove radix-ui and the rest | **L0** adds, **LZ** removes. No other lane |
| `bun.lock` | every dependency change | Rewritten only by L0 and LZ (the pre-commit hook runs `beep deps lockfile --staged`; CI's `lockfile:check` holds it). Lanes never commit it |
| `UI/package.json` (deps, exports, description) | deps, plus any added or removed kit file | **L0** for deps. Exports by **LZ** only (an add or delete is decided in L0's plan and done in LZ) |
| `apps/inventory`, `packages/review`, `packages/access/web`, `packages/catalog/web`, `packages/client`, `packages/foundation/ui-system/form` `package.json` | dependency removal, lint-script rename | **LZ** |
| `UI/src/theme.css`, `UI/src/utilities.css` | the `layer.css` import, tw-animate removal, any new token | **L0**. A lane that needs a token asks L0 or records it for LZ |
| `UI/ledgers/*.json` (5 files, 128 lines) | every rewritten kit file | **LZ** lowers them once at the end. Lanes do not touch ledgers. Whether a count that drops must be written down before the check passes is not verified |
| `.oxlintrc.atoms.jsonc`, `.oxlintrc.assertions.jsonc`, `.oxlintrc.shadcn.jsonc`, `.oxlintrc.web.jsonc`, `.fallowrc.jsonc` | bans, kit path lines, lint plugin | **L8** (laws and config) |
| five `components.json` + `CreatePackage.data.ts` + its two tests + `ConfigSync.test.ts` | remove or replace | **L8** |
| `docs/commands.md` (generated) | after any script rename | **LZ** regenerates it last with `bun run beep docs commands --write`. A merge of main can bring old rows back, so diff it against main after each merge |
| `docs/qa/QA.md` | QA evidence | **LQ** only |

### 5.3 The lanes

Every component lane runs in its own worktree under `.claude/worktrees/<lane>`, commits only its owned files, and hands
back without pushing. The orchestrator merges the lane branches into one integration branch and opens the single PR
(CLAUDE.md: "A sub-agent given a lane of a split commits and hands back; the agent that owns the branch pushes and
opens the pull request").

| Lane | Owns (files) | Size | Depends on | Proves it with |
| --- | --- | --- | --- | --- |
| **L0 Foundation** | root catalog, `bun.lock`, `UI/package.json` deps, `theme.css`/`utilities.css` (`@ui-sdk/core/layer.css` above Tailwind), a selector map (Radix → ui-sdk attribute, written in the goal packet, not in code), the frozen-API list, a decision on each of the 19 unused components | ~4 files + packet notes | nothing; lands first on the integration branch | `bun install --frozen-lockfile` and the kit's `check` (`tsrs -p tsconfig.json && beep-cli laws exports`) on CI, the app builds, one component spike (button) shows the `data-slot` behaviour |
| **L1 Overlays** | `dialog`, `alert-dialog`, `sheet`, `drawer` (vaul), `popover`, `tooltip`, `hover-card` | 7 files, 955 lines; 15 Radix-selector lines | L0 | kit type-check, design lint (`lint` in `UI`), atoms lint (`.oxlintrc.kit.json`), the exports law. A screen look: a dialog, the review's phone drawer (`PhoneDrawer`), a reason popover, tooltips |
| **L2 Menus and pickers** | `dropdown-menu`, `context-menu`, `menubar`, `navigation-menu`, `command` (cmdk), `combobox` (Base UI), `faceted` | 7 files, 2,239 lines; 31 lines | L0 | the same, plus the sidebar's account menu (`AppSidebar`), the data table's faceted filter |
| **L3 Choice controls** | `checkbox`, `radio-group`, `switch`, `slider`, `select`, `toggle`, `toggle-group`, `input-otp`, `calendar` (react-day-picker) | 9 files, 840 lines; 14 lines | L0 | the same, plus `FormHook.test.ts` (`aria-checked`) on CI; the saved-views toggle group; the date filter |
| **L4 Leaves and display primitives** | the `Slot`-only and `Direction` files (`button`, `button-group`, `badge`, `breadcrumb`, `item`, `marker`, `attachment`, `bubble`, `direction`), `label`, `separator`, `accordion`, `collapsible`, `tabs`, `scroll-area`, `aspect-ratio`, `avatar`, `progress` | 18 files; 18 lines | L0 | the same, plus `ReviewToolbar.test.ts` (separator slot), `Dom.browser.ts`'s `scroll-area-viewport`; the one-filled-button gate |
| **L5a Dice UI compounds** | `stepper`, `file-upload`, `tour`, `action-bar`, `sortable` (Direction, Slot, floating-ui, dnd-kit) | 5 files, 5,756 lines; the largest lane | L0 | the same, plus the import's step bar and the upload box (drop, Enter, Cancel) |
| **L5b Frame and third-party** | `sidebar`, `carousel`, `resizable`, `chart`, `message-scroller` (`@shadcn/react`), `sonner` | 6 files | L0 and the sonner decision | the frame at 1440, 768 and 390; a toast |
| **L6 Plain files and tablecn** | the 15 primitive-free files (`alert`, `card`, `empty`, `field`, `input`, `input-group`, `kbd`, `message`, `native-select`, `pagination`, `skeleton`, `spinner`, `sticky-table`, `table`, `textarea`), `K/data-table/*` (24), `K/data-grid/*` (18), `UI/src/hooks/*` (3) | 60 files, but only 9 hold a Radix selector (`field`, `table`, 4 data-table, 3 data-grid); 3 data-grid files import sonner (L5b's decision) | L0 | `UI/test` (grid and table tests), `bun run grid:keys` on a worker, the Items page and the review table: sort, filter, view-options menus |
| **L7 Consumers** | `AppSidebar.component.tsx`, `AppShell.component.tsx`, `TableAssistant.component.tsx`, `UI/src/AgentRun.component.tsx`, `packages/review/src/Row/Overlay.component.tsx`; plus the 4 slot readers if a slot is renamed; plus the 19 sonner importers if sonner goes; plus the 13 house pieces as an audit | 5 to 30 files | the lanes whose variables it replaces (L2 dropdown, L1 popover, L4 collapsible/separator) | consumer package checks on CI; a look at the sidebar menu width and the assistant's popover height |
| **L8 Laws, tooling and config** | `uiPackages.ts` (comments, possibly `kitVendored`), `CreatePackage.data.ts` and its tests, `ConfigSync.test.ts`, the five `components.json`, `.oxlintrc.*` (§5.2), `.fallowrc.jsonc`, `StackMarkers.data.ts` (add a ui-sdk marker), `EffectImports.check.ts:73`/`importPathsCode.ts` comments, `.mcp.json`, `.codex/config.toml`, `.claude/settings.json` (shadcn MCP out) | ~20 files | L0's decisions (keep `@shadcn/lint`? keep `components.json`?) | `packages/tooling/tool/cli` tests and the laws on CI |
| **L9 Docs and agent kit** | every file in §4 except the generated `docs/commands.md`, plus `.agents/skills/shadcn/` out and the ui-sdk skill in, `.claude/agents/frontend.md`, `qa.md`, `README.md`, `AGENTS.md` | ~25 files | L0 and L8 decisions | `docs:check` (frontmatter, links), the documentation laws on CI |
| **LZ Close** | dependency removal (`radix-ui`, `@base-ui/react`, `cmdk`, `vaul`, and whichever of `react-day-picker`, `embla-carousel-react`, `input-otp`, `react-resizable-panels`, `recharts`, `@shadcn/react`, `sonner`, `tw-animate-css` the decisions drop) from the catalog and 6 `package.json`; `bun.lock`; exports-map edits; ledgers; `docs/commands.md` | ~15 files | all component lanes merged | `rg` finds zero imports of the removed packages; `bun install --frozen-lockfile`; full CI green on the PR |
| **LQ QA** | `docs/qa/QA.md`, screenshots in `.scratch/shots/` (git-ignored) | | LZ | the `qa` agent's pass and the review-screen procedure (`docs/reviewing/screen-review.md`): fixed shots at 1440 × 900 and 390 × 844, the gates, the first-screen and phone standards, keyboard and focus on each overlay and menu. Run in a browser on a linked worker, not the workstation (§6) |

Lanes L1 to L6 own disjoint files inside `K` and `UI/src/hooks`, so they cannot conflict with each other. L7, L8 and L9
own disjoint files outside the kit. L0 and LZ hold every shared file, so the merge order is L0 → (L1…L9 in any order)
→ LZ → LQ.

### 5.4 What decides the size of the consumer sweep

| Question (Benjamin's) | If yes | If no |
| --- | --- | --- |
| Keep every export path and prop type (adapter)? | L7 is 5 files | L7 splits per package: catalog/web 44+3, access/web 26+2, review 24+7, apps/inventory 14+2, form 1+1, house pieces 13; at least 49 files change |
| Keep the `data-slot` names? | 0 runtime readers and 0 test edits | 4 runtime readers, 5 tests, the QA gates and 2 docs |
| Keep sonner? | 0 | 19 files, and `Toaster` in `Root.component.tsx` |
| Port the 19 unused components? | about 7,000 more lines in L2, L3, L4 and L5 (tour alone is 1,859) | delete them in LZ, removing 19 export keys, their ledger lines and the tooling fixtures that name them (`Throw.test.ts`, `Defaults.test.ts` read kit paths; whether they read the real files is not verified) |
| Keep `@shadcn/lint` (a shadcn package that checks Tailwind usage and import paths, not shadcn itself)? | L8 renames nothing | L8 needs a replacement lint, and 6 scripts, `ConfigSync.test.ts` and the docs change |
| Keep the wrappers in `K` (vendored exemptions)? | no law change | the wrappers must pass the UI-grammar laws (component-names, props-types, atom-builds, fast-refresh, throw, silenced) |

## 6. Repo rules that constrain the work

| Rule | Where stated | What it means here |
| --- | --- | --- |
| Design order: schema, then `Context.Service`, then the implementation. For anything larger than a small fix, say what you build, what you leave out and how you check it | `CLAUDE.md` "How we work" | The goal packet's lane briefs say this per lane |
| Use what exists before building. Building a second one is Benjamin's decision | `CLAUDE.md`, `docs/kit.md` | A ui-sdk component replaces a wrapper's insides. It is not a second Button |
| State is atoms. `bun run check` refuses `useState`, `useReducer`, `useMemo`, `useCallback`, `useContext` and every effect hook in our own code; `useRef` is for DOM nodes only (`refs:check`) | `docs/ui.md` "State is atoms", `.oxlintrc.atoms.jsonc` | Screens. The **kit** is held to the atoms rule too (`UI/.oxlintrc.kit.json` reads all of `K` and `UI/src/hooks`: no effect hook, no state hook). Today the kit uses `React.useContext` (19 calls in 13 files), `React.useId` (52), `React.useRef` (16) and `React.useDeferredValue` (1), which the kit profile allows (`rg -o 'React\.use[A-Z][A-Za-z]+' K UI/src/hooks`). A wrapper over ui-sdk may not add `useState` or `useEffect` |
| Kit files are held to the repository's bans: `readonly` props, `dual` helpers, no type assertion, no Promise, no `@effect-diagnostics` comment; a fresh file gets no ledger line | `docs/kit.md` "Make it readonly and dual as it comes in", `docs/laws.md:30-50` (Stage D over) | Each rewritten file must be clean from its first commit |
| Colour from theme tokens only; no hex and no palette colours; both themes | `docs/ui.md`, the design lint | ui-sdk is unstyled, so the wrappers keep their token classes |
| Status is `StatusPill` words plus colour; one filled primary button per surface, last in the top-right group | `docs/ui.md`, `docs/standards/review-screen.md` | The gates read `data-variant="default"`, which `Button` must keep writing |
| Compose `@inventory/ui`; no raw `button`, `input`, `select`, `textarea`, `label`, table, `hr`, `progress`, `dialog`, `details`, `fieldset` or `kbd` outside the kit | `.oxlintrc.web.jsonc`, `docs/kit.md` "Hand-rolled elements" | Unchanged |
| Class names in Tailwind's order; `bun run beep laws format` refuses, `bun run format -- <files>` repairs | `docs/ui.md` | The kit's copied files "keep the order they came with". A rewritten wrapper is formatted |
| Every Effect module imported whole from its own path; only `pipe`, `flow`, `identity` and `dual` by name | `CLAUDE.md`, `docs/standards/effect-imports.md` | Applies to any Effect in wrappers |
| React imported whole, `import * as React from "react"` (IM-7); the vendored folders import siblings through `@inventory/ui/components/*` aliases (IM-5) | `docs/standards/imports.md` | 32 kit files do `import * as React` and none import React by name. `docs/kit.md` still says "every other kit file imports React's values by name (no `import * as React`)": that line is stale |
| Commands only: no `.mjs`, `.sh` or `.py`, no `scripts/` folder, no `.ts` run directly; anything run is an `effect/cli` command | `CLAUDE.md`, `docs/standards/commands-only.md` | A selector codemod (`data-[state=open]` → `data-open`) must be a `*.command.ts` on a CLI |
| One sweep at a time: a codemod command lands first in its own PR; the sweep is its output alone, labelled `sweep`, merged the same hour | `docs/standards/sweeps.md` | **Conflicts with "one large PR"** if the selector rewrite is run as a codemod across the kit. Either the rewrite is written by hand per lane (not a sweep), or Benjamin grants an exception. Needs his call |
| A new dependency is a decision, written down with its cost | `docs/kit.md` | ui-sdk is decided (CAPTURE.md). Each kept or dropped third-party library (sonner, react-day-picker, embla, recharts, input-otp, resizable panels, vaul, cmdk) is a decision |
| Commit at each working step with a conventional message; `bun run check:changed` before every commit; `bun run format -- <files>` if format fails | `CLAUDE.md`, `docs/publication.md` | Lanes commit per component |
| Look at it: a change a person sees is done only when seen on screen in the headless browser (`mcp__playwright__*`), with what was typed and read; screenshots in `.scratch/shots/` | `CLAUDE.md` "Look at it", `docs/kit.md` "The browser for QA" | Every lane's hand-back names the screens it looked at, or says "not seen on screen" |
| Prove it, then say it; "Not verified" is acceptable | `CLAUDE.md`, `docs/standards/honest-reporting.md` | |
| Screen review: fixed shots, measured gates, a newcomer question, screenshot-only reviewers | `docs/reviewing/screen-review.md`, `recurring-defects.md` | LQ's procedure |
| Keyboard works, focus is visible, inputs have labels; read `docs/patterns.md` §8 before a screen with controls | `docs/ui.md` | The highest risk with a beta library (research 01, finding 9: open focus issues). LQ checks focus on every overlay and menu |
| Finished work becomes a PR from a branch (`bun run beep push`, `bun run beep pr open`), merged only through the gate (`bun run beep pr merge <n> --wait --head <sha>`); never push to `main`; a goal is done only when `bun run beep goals done <slug>` prints complete | `CLAUDE.md` | One integration branch, one PR |
| Worktrees under `.claude/worktrees/<lane>` | `CLAUDE.md` | One per lane |
| Decisions by dialog, written as dated files in the packet's `decisions/` | `CLAUDE.md` | The questions in §5.4 |
| **No local tests on this machine** | **Not stated in `docs/`.** `docs/publication.md` asks for `bun run check:changed` before a commit and allows `bun run beep push --no-verify` "when hosted CI is the authorized check" | The workstation-only rule (hosted CI or a linked worker runs checks; no local Vitest, type-checks, laws, dev servers or Playwright on the workstation) is a standing operator instruction, not a repository document. The goal packet should say where each lane's checks and its browser look run |

## Commands used

All run from the worktree root on 2026-12-09.

```sh
ls packages/foundation/ui-system/ui/src/components/*.tsx | wc -l                 # 67
rg -n --no-heading -g '!**/node_modules/**' -g '!**/*.md' -g '!**/package.json' \
  -e "(from|import) ['\"](radix-ui|@base-ui/react[a-z/-]*|cmdk|vaul|sonner|react-day-picker|embla-carousel-react|input-otp|react-resizable-panels|@shadcn/react[a-z/-]*|recharts|@floating-ui/react-dom|@dnd-kit/[a-z]+|tw-animate-css|class-variance-authority)['\"]" apps packages scratchpad
rg -n --no-heading -g '!**/node_modules/**' -g '!**/*.md' \
  -e "^\s*(import|export)\b.*from\s+[\"']@inventory/ui/components/[a-z0-9/-]+[\"']" \
  -e "^\s*\}\s*from\s+[\"']@inventory/ui/components/" apps packages scratchpad   # 615 lines
rg -n "from ['\"](\./|\.\./)+(src/)?components/[a-z0-9/-]+(\.tsx?)?['\"]" packages/foundation/ui-system/ui/src packages/foundation/ui-system/ui/test
rg -o -e 'data-\[state=' packages/foundation/ui-system/ui/src/components packages/foundation/ui-system/ui/src/hooks | wc -l   # and each pattern in §1.6
rg -o -g '*.{ts,tsx}' -e '\basChild\b' apps packages | grep -v -E '^packages/foundation/ui-system/ui/src/(components|hooks)/|^packages/tooling/'   # and each prop in §2.4
rg -l -e 'renderToString|renderToStaticMarkup|createRoot|react-dom/client|react-dom/server' apps packages --glob '**/test/**'
rg -c 'ui-system/ui/src/(components|hooks)/' -g '**/ledgers/*.json' -g '!**/node_modules/**' .
rg -c -i 'shadcn' docs .agents .claude .codex CLAUDE.md AGENTS.md README.md .mcp.json .fallowrc.jsonc package.json
node -e 'const p=require("./packages/foundation/ui-system/ui/package.json");console.log(Object.keys(p.exports).length)'   # 123
```
