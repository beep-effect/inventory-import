---
type: Brief
title: Brief
description: "Every shadcn component moves to ui-sdk in one pull request: a contract written first fixes each component's new parts, props and slots in ui-sdk's own shapes; a foundation lane installs the pinned beta; then seven kit lanes, four consumer lanes, a laws lane and a docs lane run at once on disjoint files; a closing lane removes a dozen libraries; a QA pass proves keyboard, focus and the screens."
---

# Brief

Benjamin decided the move ([CAPTURE.md](CAPTURE.md)); this brief plans it. Each rule cites the report or the decision
that holds it.

## Problem

The design system, `@inventory/ui` (`packages/foundation/ui-system/ui`), is shadcn's new-york style vendored as source:
67 component files, the tablecn data table (24 files) and data grid (18 files), about 15,400 lines. Underneath sit
`radix-ui`, `@base-ui/react`, `cmdk`, `vaul`, `sonner`, `react-day-picker`, `embla-carousel-react`, `input-otp`,
`react-resizable-panels`, `@shadcn/react`, `@floating-ui/react-dom`, four `@dnd-kit` packages and `tw-animate-css`
([report 02](research/02-ui-sdk-api-and-component-map.md), section 3). 124 files outside the kit import it; only one of
them reaches Radix directly (`packages/review/src/Row/Overlay.component.tsx`), and 19 import `sonner`
([report 03](research/03-repository-census.md), sections 1 and 2).

ui-sdk (`@ui-sdk/react` 0.1.0-beta.24 on `@ui-sdk/core`) ships unstyled parts for almost all of it, built on one
framework-free core of behaviours (focus, keyboard, dismissal, popups, selection, drag and drop), with docs and an
agent skill inside the installed packages ([report 01](research/01-docs-strategies-and-articles.md), findings 1, 2
and 5). No shadcn-to-ui-sdk guide, codemod or compatibility layer exists. The nearest prior art is shadcn's own
`migrate-radix-to-base` skill: sort, work in an order, let both libraries live together until the last component
moves, sweep every call site, search for leftovers, remove the old packages and build last (findings 7 and 8).

## Appetite

One pull request, as fast as the work allows: Benjamin's words. The lane cut below lets about a dozen agents work at
once on files no other lane touches, so the wall clock is the longest lane (the Dice UI compounds, about 5,800 lines
with the sortable list rebuilt on `createReorder`) plus integration and QA. The estimate is about three working
days from step 0 to the pull request opening: one for the spike, contract and foundation, one for the lanes, one to
integrate and prove. It is an appetite, not a measurement; the goal's history records what it took.

## Sketch

```text
step 0  spike (button, dialog, a toast) on the integration branch
        answers: does a wrapper's data-slot survive?  layer.css order with Tailwind 4?
                 className as a function?  top layer against our portals?  jsdom stubs?
          |
step 1  CONTRACT.md: for every kit component, its file, parts, props, data-slot values and
        variants in ui-sdk's shapes; the selector map; the consumer rewrite table
          |   (everything below codes against the contract, not against a sibling lane)
step 2  L0 foundation: @ui-sdk/react and @ui-sdk/core pinned exact, layer.css above Tailwind,
        the test setup, the toast helper's signature
          |
step 3  at once, on disjoint files, each in .claude/worktrees/<lane>:
        kit       L1 overlays   L2 menus+pickers   L3 choice controls   L4 leaves+display
                  L5a Dice UI compounds   L5b frame+third-party   L6 plain files+tablecn
        consumers C1 catalog/web   C2 access/web   C3 review   C4 app, client, form, tooling
        rules     L8 laws, tooling, config          docs  L9 docs and agent kit
          |
step 4  integrate: merge the lane branches in a fixed order, fix to green
step 5  LZ close: the dozen libraries out of the catalog and six package.json, bun.lock,
        exports map, ledgers, docs/commands.md; rg finds none of them
step 6  prove: CI green, ui-sdk's agent test on each screen, the QA pass (1440 x 900 and
        390 x 844, keyboard and focus on every overlay and menu), the messy sample's outcomes
step 7  the one pull request, reviewed, merged through the gate
```

How the decisions shape it:

- **Consumers write ui-sdk's shapes.** A wrapper keeps our Tailwind classes and variants and takes ui-sdk's props
  and part names as they are; nothing Radix-shaped stays for a consumer to write, and a `data-slot` value follows the
  ui-sdk part ([decision](decisions/2026-12-09-consumers-write-ui-sdk-shapes.md)). That is why the contract comes
  first: the consumer lanes rewrite about 49 source files, 7 tests and the QA gates against it, beside the kit lanes
  rather than after them.
- **Selectors are rewritten by hand** in each lane from report 02's tables (1.3); no codemod, no sweep
  ([decision](decisions/2026-12-09-selectors-are-rewritten-by-hand.md)).
- **Everything is ported**, the 19 components nothing imports included
  ([decision](decisions/2026-12-09-unused-components-are-ported-too.md)): `chart` keeps recharts.
- **NativeSelect becomes ui-sdk's `Select`** ([decision](decisions/2026-12-09-native-select-moves-to-ui-sdk-select.md)).
- **Sheet becomes ui-sdk's `Drawer`**, with swipe and snap points; `drawer` (vaul) joins it
  ([decision](decisions/2026-12-09-sheet-becomes-ui-sdk-drawer.md)).
- **The sortable list is rebuilt on `createReorder`** with `definePrimitive` and `createParts`; dnd-kit leaves
  ([decision](decisions/2026-12-09-sortable-moves-to-create-reorder.md)).
- **Sonner is replaced** by a toast helper in `@inventory/ui` over `@ui-sdk/react/toast`
  ([decision](decisions/2026-12-09-sonner-is-replaced-by-ui-sdk-toast.md)).
- **The shadcn CLI is retired**: the five `components.json`, the `create-package` template's copy, the shadcn skill
  and MCP server go; docs and agents point at the skill and docs inside `node_modules/@ui-sdk/*`
  ([decision](decisions/2026-12-09-the-shadcn-cli-is-retired.md)).

## Rabbit holes

Each is a place the work can lose a day; the goal names the step that settles it.

- **Whether our `data-slot` survives a ui-sdk part.** ui-sdk sets `data-slot` itself; whether a wrapper's value
  overrides it is not verified (report 03, finding 3). Under the shapes decision the value follows the part, so the
  QA gates (`button[data-variant=default]`), three runtime selectors (`sticky-table-frame`, `scroll-area-viewport`,
  `data-grid-cell`) and five tests are rewritten to whatever the part writes: the spike reads it first.
- **The browser's top layer.** ui-sdk popups use the top layer; our own `createPortal` pieces (tour, action bar, the
  drag overlay) would sit under an open modal (report 02, 1.4). The tour moves onto `Popover` with `anchor`, the
  action bar onto `Toolbar`, the drag overlay onto `createReorder`'s copy.
- **Popups keep the browser's popover box** (border, padding, background) without `web.css`; Menu, Select, Combobox
  and Date Picker wrappers must reset it (report 02, 1.4).
- **Quiet breaks the type-check misses** (report 02, 5): `SelectLabel` now names the select (ours become
  `SelectGroupLabel`); Select needs `alignItemWithTrigger` to open as ours does; cmdk's `onSelect(value)` becomes
  `onSelect(event, details)`; Accordion and ToggleGroup values are arrays; Select, Tabs and Radio give `null`;
  tooltips wait 600 ms unless `delay={0}`; a toast's `onClick` becomes `onAction`.
- **Days become ISO strings.** ui-sdk's calendar holds `"2026-10-16"`, not `Date`; the data-table date filter and the
  data-grid date cell convert at one boundary (`ui/src/Dates.rules.ts`).
- **`className` may be a function of state** in ui-sdk; a wrapper that does `cn("…", className)` types it as a string
  or composes the function (report 02, 3).
- **The atoms rule in the kit.** The kit profile (`UI/.oxlintrc.kit.json`) refuses state and effect hooks; ui-sdk's
  React hooks are its own, but a wrapper must not add `useState` or `useEffect` (report 03, 6).
- **The data grid's core stays hand-rolled.** ui-sdk's `createGridFocus`, `createCellRange` and `createVirtualizer`
  match it but are `@experimental`; this pull request swaps only the primitives the grid consumes (report 02, 2.5).
- **The beta moves daily.** 24 betas in three weeks, 166 open issues, focus bugs among them (#2131 Select focus,
  #2106 Tooltip in a shadow root). Pin both packages to the exact version; re-read the open issues against the
  contract the day the pull request opens (report 01, finding 9).
- **The data-table goal is active.** `goals/data-table` builds a new table package on "today's components". If both
  run at once, its step 3 consumes wrappers this pull request rewrites; the goal's step 0 checks where it stands and
  says so in the pull request.

## No-gos

- No adapter layer that keeps Radix's props; no `asChild`, `data-state` or `--radix-*` left in our code.
- No `web.css`: our theme tokens stay the only look.
- No new visual design. What a person sees changes only where a decision says so (the select's popup on phones, the
  drawer's swipe).
- No codemod command and no sweep.
- TanStack Table and Virtual, recharts, lucide, cva and `cn` stay; the grid's core is not ported onto experimental
  behaviours.
- No second pull request for the move: follow-ups found in QA land inside it or are named in it as left.

## Map

| Goal | Part | Built on |
| --- | --- | --- |
| [ui-sdk-migration](../../goals/ui-sdk-migration/SPEC.md) | First vertical slice, step 0: `button`, `dialog` and a toast through one consumer screen on the integration branch, answering the five spike questions | `packages/foundation/ui-system/ui/src/components/button.tsx`, `dialog.tsx`, `sonner.tsx`; NET-NEW `@ui-sdk/react` |
| | The contract, one row per kit component | NET-NEW `goals/ui-sdk-migration/CONTRACT.md`, from report 02's map |
| | Foundation: pinned packages, `layer.css`, test setup | root `package.json` catalog, `ui/package.json`, `ui/src/theme.css`, `ui/vitest.config.ts` |
| | Kit lanes L1 to L6 | the 67 files in `ui/src/components/`, `data-table/`, `data-grid/`, `ui/src/hooks/` |
| | `sortable` on `createReorder`; `stepper` on Tabs; `tour` on Popover; `action-bar` on Toolbar; `message-scroller` on `createStickToBottom` | the existing files; NET-NEW primitives with `definePrimitive` and `createParts` |
| | The toast helper | `packages/client`'s toast helper, `ui/src/components/sonner.tsx`; NET-NEW over `@ui-sdk/react/toast` |
| | Consumer lanes C1 to C4 | the 124 importing files of report 03, section 2 |
| | Laws, tooling, config; docs and agent kit | report 03, sections 1.4 and 4 |
| | Close and prove | report 03, 5.2; `docs/reviewing/screen-review.md`; `docs/qa/QA.md` |

Later, when ui-sdk's grid behaviours lose `@experimental`: the data grid's own focus, range and virtualizer code onto
them, as a goal of its own.
