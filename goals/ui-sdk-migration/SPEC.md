---
type: Goal
title: "ui-sdk-migration"
description: "Every shadcn component in @inventory/ui moves to ui-sdk (@ui-sdk/react on @ui-sdk/core, pinned), consumers write ui-sdk's own shapes, a dozen libraries and the shadcn CLI leave the repository, and the whole move lands in one pull request, built by parallel lanes that each own disjoint files and proven on screen."
status: done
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

The [closeout decision](../../explorations/ui-sdk-migration/decisions/2026-12-14-record-the-migration-closeout-exceptions.md)
accepts the evidence below and the remaining gaps listed in the [closing note](PLAN.md#closing-note).

- [x] [CONTRACT.md](CONTRACT.md) records the kit's ui-sdk entries, parts, props and `data-slot` values.
      `bun run beep docs check` passes.
- [x] Searches of `apps` and `packages` find no imports of the libraries in objective 4. They are absent from
      the manifests and lockfile.
- [x] The legacy selector search finds a historical test comment and similarly named YAML parser identifiers.
- [x] The catalog pins both ui-sdk packages to `0.1.0-beta.24`. The
      [integration history](history/2026-12-09-integration.md) records a passing frozen install.
- [x] The shadcn skill and MCP server are gone. The closing note records the surviving `components.json`, lint
      and generator references.
- [x] The closing note records successful hosted CI for the accessibility follow-up and the check results on
      the migration PR.
- [x] The recorded local `createAgent` walk covered Upload, Match, Review, Result, Items, Activity and People.
      Each screen had zero unnamed visible entries and passed one agent action.
- [x] The [QA record](../../docs/qa/QA.md#2026-12-09-ui-sdk-migration-browser-walk-and-agent-test-commit-5ccce7706f-branch-ui-sdk-migrationintegration)
      records desktop and phone checks, keyboard and focus results, toast Undo and a drawer swipe. The closing note
      identifies the interactions outside that walk.
- [x] The local messy-sample walk recorded the outcome counts on screen. The hosted preview comparison remains
      unverified.
- [x] The migration PR records the opening-day review of 166 upstream issues and the 18 that touch the kit.
- [x] The migration and the fix for issue #1606 are on `main`. The closing note records how they landed.
- [x] The closing packet supplies the SPEC and PLAN state required by `bun run beep goals done ui-sdk-migration`.
      Run that command against `origin/main` after this closeout merges.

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
