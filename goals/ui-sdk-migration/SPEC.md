---
type: Goal
title: "ui-sdk-migration"
description: "Every shadcn component in @inventory/ui moves to ui-sdk (@ui-sdk/react on @ui-sdk/core, pinned), consumers write ui-sdk's own shapes, a dozen libraries and the shadcn CLI leave the repository, and the whole move lands in one pull request, built by parallel lanes that each own disjoint files and proven on screen."
status: active
from: explorations/ui-sdk-migration
---

# `ui-sdk-migration`

Seeded on 2026-12-09 from the [brief](../../explorations/ui-sdk-migration/BRIEF.md), which Benjamin confirmed matches
([decision](../../explorations/ui-sdk-migration/decisions/2026-12-09-the-brief-matches-and-the-goal-is-seeded.md)). He
asked for one goal packet that completes the move from shadcn to ui-sdk "as
fast as possible & in 1 single large PR" ([CAPTURE.md](../../explorations/ui-sdk-migration/CAPTURE.md)). The brief holds the sketch and the rabbit holes. The research
is [report 01](../../explorations/ui-sdk-migration/research/01-docs-strategies-and-articles.md) (the web),
[report 02](../../explorations/ui-sdk-migration/research/02-ui-sdk-api-and-component-map.md) (ui-sdk's API, the
rewrite rules and the component map) and
[report 03](../../explorations/ui-sdk-migration/research/03-repository-census.md) (the repository and the lane cut).
[PLAN.md](PLAN.md) has the steps and the lanes; [LANE.md](LANE.md) is what each lane does and how the orchestrator drives them.

## Objective

1. Every file in `packages/foundation/ui-system/ui/src/components/`, `data-table/`, `data-grid/` and `src/hooks/`
   builds on `@ui-sdk/react` parts or `@ui-sdk/core` behaviours, or is plain markup, as `CONTRACT.md` lists it; our
   Tailwind classes, theme tokens and variants stay.
2. Each component's props, part names and `data-slot` values are ui-sdk's, and every consumer writes them
   ([decision](../../explorations/ui-sdk-migration/decisions/2026-12-09-consumers-write-ui-sdk-shapes.md)).
3. The 19 components nothing imports are ported too
   ([decision](../../explorations/ui-sdk-migration/decisions/2026-12-09-unused-components-are-ported-too.md));
   `native-select` becomes ui-sdk's `Select`
   ([decision](../../explorations/ui-sdk-migration/decisions/2026-12-09-native-select-moves-to-ui-sdk-select.md));
   `sheet` and `drawer` become ui-sdk's `Drawer`
   ([decision](../../explorations/ui-sdk-migration/decisions/2026-12-09-sheet-becomes-ui-sdk-drawer.md));
   `sortable` is a primitive on `createReorder`
   ([decision](../../explorations/ui-sdk-migration/decisions/2026-12-09-sortable-moves-to-create-reorder.md));
   toasts go through a helper in `@inventory/ui` over `@ui-sdk/react/toast`
   ([decision](../../explorations/ui-sdk-migration/decisions/2026-12-09-sonner-is-replaced-by-ui-sdk-toast.md)).
4. `radix-ui`, `@base-ui/react`, `cmdk`, `vaul`, `sonner`, `react-day-picker`, `embla-carousel-react`, `input-otp`,
   `react-resizable-panels`, `@shadcn/react`, `@floating-ui/react-dom`, `@dnd-kit/*` and `tw-animate-css` leave every
   `package.json`, the catalog and `bun.lock`.
5. The shadcn CLI is retired: no `components.json`, no shadcn skill, no shadcn MCP server; docs and agents point at
   the skill and docs inside `node_modules/@ui-sdk/*`
   ([decision](../../explorations/ui-sdk-migration/decisions/2026-12-09-the-shadcn-cli-is-retired.md)).
6. All of it is one pull request naming `goals/ui-sdk-migration`, merged through the gate.

## Non-goals

- An adapter that keeps Radix's props, or a codemod sweep
  ([decision](../../explorations/ui-sdk-migration/decisions/2026-12-09-selectors-are-rewritten-by-hand.md)).
- `@ui-sdk/core/web.css`, or any new visual design beyond what a decision changes.
- Porting the data grid's focus, cell range or virtualizer onto ui-sdk's `@experimental` behaviours; replacing
  TanStack Table or Virtual, recharts, lucide, cva or `cn`.
- ui-sdk's other frameworks; WebMCP; making screens agent-ready beyond what the agent test below needs.

## Constraints

- **The contract first.** Design order is schema, then contract, then implementation (`CLAUDE.md`). `CONTRACT.md` is
  written by the orchestrator before any lane starts; a lane that needs it changed asks the
  orchestrator, never edits it.
- **Pinned beta.** `@ui-sdk/react` and `@ui-sdk/core` at one exact version (0.1.0-beta.24 unless step 0 records a
  reason for a later one), no caret.
- **Lanes own disjoint files** ([PLAN.md](PLAN.md), "Lanes"). Shared files (catalog, `bun.lock`, exports map,
  `theme.css`, ledgers, `docs/commands.md`) belong to L0 and LZ only.
- **Every repository rule holds**: atoms, not React state hooks, in the kit as on screens; colour from tokens; one
  filled primary button; `StatusPill`; effect imports; commands only; readonly and dual kit files with no new ledger
  line; class order by `bun run format`. Report 03, section 6 lists them with where each is stated.
- **Where checks run.** Lane checks and the browser look run where the operator's standing rules allow (a linked
  worker or hosted CI), never by default on the operator's workstation.
- **Look at it.** A lane that changes what a person sees names the screens it looked at, what it typed and what it
  read, or writes "not seen on screen".

## Acceptance

- [ ] `CONTRACT.md` lists every kit file with its ui-sdk entry or "plain markup", its parts, props and `data-slot`
      values; `bun run beep docs check` passes on it.
- [ ] `rg -n "from ['\"](radix-ui|@base-ui/react|cmdk|vaul|sonner|react-day-picker|embla-carousel-react|input-otp|react-resizable-panels|@shadcn/react|@floating-ui/react-dom|@dnd-kit/|tw-animate-css)" apps packages`
      prints nothing, and none of those names is in a `package.json` or `bun.lock`.
- [ ] `rg -n 'asChild|data-\[state=|--radix-|data-\[side=' apps packages -g '*.{ts,tsx,css}'` prints nothing.
- [ ] `@ui-sdk/react` and `@ui-sdk/core` appear at one exact version in the catalog; `bun install --frozen-lockfile`
      passes on CI.
- [ ] No `components.json` in the repository; `.agents/skills/shadcn/` and the shadcn MCP server are gone;
      `rg -il shadcn docs .agents .claude CLAUDE.md AGENTS.md` prints only history and decision files.
- [ ] `bun run check` passes and every CI job is green on the pull request's head.
- [ ] ui-sdk's agent test (`createAgent`, report 02, section 4) passes on the import's four steps, Items, Activity and
      People, finding every control by name.
- [ ] The QA pass is written in `docs/qa/QA.md`: each screen at 1440 by 900 and 390 by 844; on every dialog, drawer,
      popover, menu, select, combobox, tooltip and the command palette, what was pressed (Tab, Escape, arrows, Enter)
      and where focus went; a toast with an action; the drawer swiped closed on a phone viewport.
- [ ] A fresh import of the messy sample on the preview gives the same five outcome counts as `main`, read on screen.
- [ ] ui-sdk's open issues are re-read against `CONTRACT.md` the day the pull request opens; each one that touches a
      component we use is named in the pull request body with its workaround.
- [ ] One pull request naming `goals/ui-sdk-migration` is merged through `bun run beep pr merge <n> --wait --head <sha>`.
- [ ] `bun run beep goals done ui-sdk-migration` prints `goals/ui-sdk-migration: complete`.

## Decisions

All in [explorations/ui-sdk-migration/decisions/](../../explorations/ui-sdk-migration/decisions/), answered by
Benjamin on 2026-12-09 (`bun run beep docs packet goals/ui-sdk-migration` lists them):

- [NativeSelect moves to ui-sdk's Select](../../explorations/ui-sdk-migration/decisions/2026-12-09-native-select-moves-to-ui-sdk-select.md)
- [The components nothing imports are ported too](../../explorations/ui-sdk-migration/decisions/2026-12-09-unused-components-are-ported-too.md)
- [The sortable list moves to createReorder](../../explorations/ui-sdk-migration/decisions/2026-12-09-sortable-moves-to-create-reorder.md)
- [Sheet becomes ui-sdk's Drawer](../../explorations/ui-sdk-migration/decisions/2026-12-09-sheet-becomes-ui-sdk-drawer.md)
- [Consumers write ui-sdk's shapes](../../explorations/ui-sdk-migration/decisions/2026-12-09-consumers-write-ui-sdk-shapes.md)
- [Radix selectors are rewritten by hand](../../explorations/ui-sdk-migration/decisions/2026-12-09-selectors-are-rewritten-by-hand.md)
- [The shadcn CLI is retired](../../explorations/ui-sdk-migration/decisions/2026-12-09-the-shadcn-cli-is-retired.md)
- [Sonner is replaced by ui-sdk's toast](../../explorations/ui-sdk-migration/decisions/2026-12-09-sonner-is-replaced-by-ui-sdk-toast.md)
- [The kit's file and export names follow ui-sdk's](../../explorations/ui-sdk-migration/decisions/2026-12-09-kit-file-names-follow-ui-sdk.md)
- [@shadcn/lint stays](../../explorations/ui-sdk-migration/decisions/2026-12-09-shadcn-lint-stays.md)
- [The kit keeps its exemption from the UI-grammar laws for now](../../explorations/ui-sdk-migration/decisions/2026-12-09-kit-keeps-its-vendored-exemption.md)
- [The brief matches](../../explorations/ui-sdk-migration/decisions/2026-12-09-the-brief-matches-and-the-goal-is-seeded.md)
