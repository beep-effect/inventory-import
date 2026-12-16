---
type: Plan
title: "ui-sdk-migration, plan"
description: "The steps of the ui-sdk migration: a spike, the contract and the foundation in series; seven kit lanes, five consumer lanes, a laws lane and a docs lane at once on disjoint files; then integration, the closing lane, the proof and the one pull request."
---

# Plan

The [specification](SPEC.md) gives the objective and the acceptance; the
[brief](../../explorations/ui-sdk-migration/BRIEF.md) the sketch and the rabbit holes. Every step lands on one
integration branch, `ui-sdk-migration/integration`, cut from `main`; only that branch is pushed, and it becomes the one
pull request. A lane works in `.claude/worktrees/ui-sdk-<lane>` on a branch `ui-sdk-migration/<lane>` cut from the
integration branch after step 2, follows [LANE.md](LANE.md), commits and hands back; it never pushes. Status is
`todo`, `doing`, `done` or `dropped`.

| # | Step | Proof | Waits on | Status |
| --- | --- | --- | --- | --- |
| 0 | Spike on the integration branch: `@ui-sdk/react` and `@ui-sdk/core` installed at one exact version; `button`, `dialog` and a toast rewritten and used on one consumer screen. Writes down, in a history file: whether a wrapper's `data-slot` survives the part's; `layer.css` above Tailwind 4 in `theme.css`; `className` as a function; an open dialog against our `createPortal` pieces (tour, action bar, drag overlay); the jsdom stubs ui-sdk's testing page lists; where `goals/data-table` stands | the history file answers all six; the screen seen at 1440 by 900 with the dialog open, Escape pressed, focus back on its trigger | — | done |
| 1 | `CONTRACT.md` (type Reference): one row per kit file (67 components, `data-table/`, `data-grid/`, `src/hooks/`, the toast helper), each with its new file name, its ui-sdk entry or "plain markup", its exported parts, its props (ui-sdk's, plus our variants), its `data-slot` values; the selector map from report 02, 1.3; the consumer rewrite table (`asChild` to `render`, `onOpenChange(open)` to `onOpenChange(open, details)`, `DropdownMenu*` to `Menu*`, `toast()` to the helper); the QA gates' new selectors. File names follow ui-sdk's (`dropdown-menu` to `menu`, `context-menu` into `menu`, `sheet` and `drawer` to `drawer`, `sonner` to `toast`, `radio-group` to `radio`, `input-otp` to `otp-input`; [decision](../../explorations/ui-sdk-migration/decisions/2026-12-09-kit-file-names-follow-ui-sdk.md)) | `bun run beep docs check` passes; every file in `ui/src/components/` has a row (`ls` against the table) | 0 | done |
| 2 | L0 foundation on the integration branch: the pinned packages in the root catalog and `ui/package.json`, `bun.lock`; `@import "@ui-sdk/core/layer.css"` above Tailwind in `theme.css`; `tw-animate-css` kept until LZ; the test setup file with ui-sdk's jsdom stubs in `ui/vitest.config.ts`; `AGENTS.md` lines pointing lanes at `node_modules/@ui-sdk/react/docs/llms.txt` and `node_modules/@ui-sdk/core/skills/ui-sdk/SKILL.md` | `bun install --frozen-lockfile` and the kit's type-check pass on a worker or CI | 1 | done |
| 3 | L1 overlays | as [LANE.md](LANE.md), "Done" | 2 | done |
| 4 | L2 menus and pickers | as LANE.md | 2 | done |
| 5 | L3 choice controls | as LANE.md | 2 | done |
| 6 | L4 leaves and display | as LANE.md | 2 | done |
| 7 | L5a Dice UI compounds | as LANE.md | 2 | done |
| 8 | L5b frame and third-party | as LANE.md | 2 | done |
| 9 | L6 plain files and tablecn | as LANE.md | 2 | done |
| 10 | C1 consumers: `packages/catalog/web` | as LANE.md | 2 | done |
| 11 | C2 consumers: `packages/access/web` | as LANE.md | 2 | done |
| 12 | C3 consumers: `packages/review` | as LANE.md | 2 | done |
| 13 | C4 consumers: `apps/inventory`, `packages/client`, `packages/foundation/ui-system/form`, `packages/tooling` | as LANE.md | 2 | done |
| 14 | C5 the kit's own pieces outside `components/` (`ui/src/*.component.tsx` and the rest that import a component) | as LANE.md | 2 | done |
| 15 | L8 laws, tooling and config | as LANE.md | 2 | done |
| 16 | L9 docs and agent kit | as LANE.md | 2 | done |
| 17 | Integrate the kit and consumer lanes | #1518 and the integration history | 3–16 | done |
| 18 | Remove the replaced libraries and update the kit exports | The catalog, manifests, lockfile and export map on `main`; exceptions below | 17 | done |
| 19 | Review upstream issues and prove the migration | #1518's issue review, the local QA and agent walk, and the recorded CI results | 18 | done |
| 20 | Land the migration and accessibility fix | #1518 in batch #1594, and #1622 | 19 | done |
| 21 | Close the SPEC and PLAN in a Markdown-only pull request and remove safe, obsolete worktrees | `bun run beep goals done ui-sdk-migration` prints complete after merge | 20 | done |

## Lanes

Each lane owns the files in its row and no other; two lanes never touch one file. The numbers are report 03's.

| Lane | Owns | Notes from report 02 |
| --- | --- | --- |
| L1 overlays | `dialog`, `alert-dialog`, `sheet`, `drawer`, `popover`, `tooltip`, `hover-card` | Sheet and drawer become one `Drawer` wrapper; no Portal or Overlay (`DialogBackdrop`); `AlertDialogClose value="confirm"`; tooltip `delay={0}`, `TooltipProvider` gone; `PopoverAnchor` becomes the `anchor` prop |
| L2 menus and pickers | `dropdown-menu`, `context-menu`, `menubar`, `navigation-menu`, `command`, `combobox`, `faceted` | `Menu*` parts, `MenuContextTrigger`; cmdk's `onSelect(value)` becomes `onSelect(event, details)`; combobox is the smallest hop (Base UI shapes); faceted becomes Select or Combobox `multiple` |
| L3 choice controls | `checkbox`, `radio-group`, `switch`, `slider`, `select`, `native-select`, `toggle`, `toggle-group`, `input-otp`, `calendar` | `SelectGroupLabel`; `alignItemWithTrigger`; values `null` and arrays; native-select becomes Select; calendar on ISO strings |
| L4 leaves and display | `button`, `button-group`, `badge`, `breadcrumb`, `item`, `marker`, `attachment`, `bubble`, `direction`, `label`, `separator`, `accordion`, `collapsible`, `tabs`, `scroll-area`, `aspect-ratio`, `avatar`, `progress` | `Slot` becomes `renderElement`; `direction`'s provider goes, a small `useDirection` of ours stays; `button` keeps writing `data-variant` |
| L5a Dice UI compounds | `stepper`, `file-upload`, `tour`, `action-bar`, `sortable` | stepper on Tabs; file-upload on FileInput with our upload logic; tour on Popover `anchor`; action-bar on Toolbar; sortable a primitive on `createReorder` |
| L5b frame and third-party | `sidebar`, `carousel`, `resizable`, `chart`, `message-scroller`, `sonner` (becomes the toast wrapper and helper) | chart keeps recharts; message-scroller on `createStickToBottom`; the toast helper's signature is the contract's |
| L6 plain files and tablecn | `alert`, `card`, `empty`, `field`, `input`, `input-group`, `kbd`, `message`, `pagination`, `skeleton`, `spinner`, `sticky-table`, `table`, `textarea`; `data-table/*`; `data-grid/*`; `ui/src/hooks/*` | input, textarea, field and pagination take ui-sdk parts; the date filter and date cell convert ISO strings in `ui/src/Dates.rules.ts`; the grid's context menu becomes `MenuContextTrigger`, its cell editor uses `anchor`; three grid files' `sonner` calls use the helper |
| C1 to C5 consumers | the files of report 03, section 2, of their package | rewrite to the contract's consumer table; their tests with them |
| L8 laws, tooling, config | `uiPackages.ts`, `CreatePackage.data.ts` and its tests, `ConfigSync.test.ts`, the five `components.json`, `.oxlintrc.*`, `.fallowrc.jsonc`, `StackMarkers.data.ts`, `.mcp.json`, `.codex/config.toml`, `.claude/settings.json` | the shadcn MCP server and `components.json` out; `@shadcn/lint` stays ([decision](../../explorations/ui-sdk-migration/decisions/2026-12-09-shadcn-lint-stays.md)); the kit keeps its vendored exemption ([decision](../../explorations/ui-sdk-migration/decisions/2026-12-09-kit-keeps-its-vendored-exemption.md)) |
| L9 docs and agent kit | report 03, section 4, but `docs/commands.md` and `docs/qa/QA.md`; `.agents/skills/shadcn/` out; `.claude/agents/frontend.md`, `qa.md` (the gates' selectors) | `docs/ui.md` and `docs/kit.md` name ui-sdk and its in-package docs |
| L0 and LZ | the root catalog, `bun.lock`, every `package.json`'s dependencies, the exports map, `theme.css`, `utilities.css`, the ledgers, `docs/commands.md` | the only lanes that touch shared files |

## Open

- Nothing open before step 0. File names follow ui-sdk's, `@shadcn/lint` stays and the kit keeps its exemption from
  the UI-grammar laws (decisions of 2026-12-09).

## Log

- 2026-12-09. Seeded from the brief, which Benjamin confirmed matches, with twelve decisions answered by dialog.

## Closing note

- **Integration and review.** [#1518](https://github.com/beep-effect/inventory-import/pull/1518) landed through
  [batch #1594](https://github.com/beep-effect/inventory-import/pull/1594) at `243c19a9dc`. The
  [integration history](history/2026-12-09-integration.md) records the lane merges. It does not enumerate their head SHAs.
  [#1622](https://github.com/beep-effect/inventory-import/pull/1622) landed at `05fb746d4d`, fixing #1606 by
  naming the Category and Unit of measure filters. Its hosted CI run passed on `a9648e1584`. The migration PR
  records passing substantive checks on earlier heads and has failed checks in its final PR check record.
- **Retired libraries and selectors.** The named libraries are absent from imports, manifests and the lockfile.
  The broad selector search still hits a historical test comment and YAML parser identifiers such as
  `hasChildren`. The data-table package still has a
  [`components.json`](../../packages/foundation/ui-system/data-table/components.json). References to the retained
  design lint and the generator's template are [covered by the earlier decision](../../explorations/ui-sdk-migration/decisions/2026-12-09-the-shadcn-search-counts-the-lint-and-the-generator-line-as-covered.md).
- **QA evidence.** The local Chromium walk covered desktop and phone at 1440 × 900 and 390 × 844. The fresh sample
  showed 155 Ready, 24 Needs a decision and 21 Cannot import. Result showed 155 imported, 45 not imported and
  0 already there. The walk recorded focus on the tested overlays, toast Undo and a swipe that closed the drawer.
  The hosted preview comparison, Match column picker, Result take-back and re-import, command palette, tooltip
  keyboard focus and combobox popup remain unverified. The QA record also notes that a two-file drop takes the
  first file and advances to Match.
- **Worktrees.** Removed the 14 clean lane worktrees whose commits are in `main`. Kept `ui-sdk-integration`
  because it contains ignored local state, including scratch files and Wrangler data.
