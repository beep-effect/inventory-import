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
| 13 | C4 consumers: `apps/inventory`, `packages/client`, `packages/foundation/ui-system/form`, `packages/tooling` | as LANE.md | 2 | doing |
| 14 | C5 the kit's own pieces outside `components/` (`ui/src/*.component.tsx` and the rest that import a component) | as LANE.md | 2 | done |
| 15 | L8 laws, tooling and config | as LANE.md | 2 | done |
| 16 | L9 docs and agent kit | as LANE.md | 2 | done |
| 17 | Integrate: merge steps 3 to 16 into the integration branch in table order with `git merge --no-ff`; a merge that leaves the check red says so in its message; fix to green in commits of the orchestrator's own | `bun run check` passes on a worker; the lane branches' heads named in a history file | 3–16 | doing |
| 18 | LZ close: the libraries of SPEC objective 4 out of the catalog, the six `package.json` and `bun.lock`; the exports map's keys renamed and removed as the contract says; the kit's ledgers lowered; `docs/commands.md` regenerated with `bun run beep docs commands --write` | the two `rg` lines of the acceptance print nothing; `bun install --frozen-lockfile` passes | 17 | doing |
| 19 | Prove: push the integration branch with `bun run beep push`, open the pull request with `bun run beep pr open`; CI green; ui-sdk's agent test on each screen; the QA pass by the `qa` agent on the preview into `docs/qa/QA.md`; the messy sample's five outcomes against `main`; ui-sdk's open issues re-read against the contract, each that touches us named in the body | every Acceptance box but the last two checked | 18 | todo |
| 20 | Review and merge: review comments answered or fixed until none is unresolved; merged through `bun run beep pr merge <n> --wait --head <sha>` | the merge commit on `main` | 19 | todo |
| 21 | Close: SPEC `status: done`, Acceptance checked, the closing note below, in a Markdown-only pull request; worktrees removed | `bun run beep goals done ui-sdk-migration` prints complete | 20 | todo |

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
- 2026-12-09. Benjamin chose by dialog (relayed by the portfolio orchestrator) to start the goal. Step 0 done:
  [history](history/2026-12-09-step-0-spike.md). The spike's screen look is owed to step 19, since DankStation runs no
  browser. The jsdom stubs are `test/support/TopLayer.twin.ts`, not a setup file. Step 1 done: [CONTRACT.md](CONTRACT.md),
  drafted by four Opus 5.5 children after headless Codex declined the job, with the orchestrator's rulings on top.
  Step 2: the catalog pin, `layer.css`, the `side-*` variants and `@ui-sdk/react` for client and review are at
  ae20fc7945. On beep-worker at 2c40461888, `bun install --frozen-lockfile` exited 0. The kit's type-check is red only in files the lanes rewrite (action-bar, alert-dialog, calendar, combobox, sidebar, tour) and on two points of the Button wrapper's API, which go to L4. Wave 1 (L1, L2, L3, L4, L6) started. Lanes edit on DankStation (at most
  five at once, no installs) and are checked on beep-worker (LANE.md, "Machines and worktrees").
- 2026-12-09. Steps 3 to 16 merged into the integration branch with `--no-ff` but C4 (L1–L4, L5a, L5b, L6, L8, L9,
  C1–C3, C5), each lane an Opus 5.5 child editing on DankStation. The kit type-check on beep-worker is clean outside
  files still being changed; the skeleton test's markup changed only by `data-[state=selected]` becoming
  `data-selected` (diffed against main). Benjamin chose by dialog to keep the upload's new refusal words and the match
  picker's "None" item (root `decisions/`). Step 18 begun: the replaced libraries are out of every `package.json`, the
  catalog and `bun.lock`, and `animate-caret-blink` is the theme's own.
- 2026-12-09. Benjamin chose by dialog to count the shadcn search's remaining hits as covered
  ([decision](../../explorations/ui-sdk-migration/decisions/2026-12-09-the-shadcn-search-counts-the-lint-and-the-generator-line-as-covered.md)):
  the `lint:shadcn` script, kept by [@shadcn/lint stays](../../explorations/ui-sdk-migration/decisions/2026-12-09-shadcn-lint-stays.md),
  and the create-beep-app skill's line on its template, which waits for that tool's template to move. ui-sdk's 166
  open issues re-read against the contract the same day: 18 touch a part we wrap, named with their workarounds in the
  pull request body. Not hit, as we use neither the prop, mode nor part: #2131, #2106, #2109, #2091, #1988, #1433,
  #483, #2006, #1186, #1282.
