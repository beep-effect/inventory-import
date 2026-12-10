---
type: History
title: What main holds of the ui-sdk migration, and the unnamed selects
description: The close lane checked steps 13, 17, 18, 19 and 20 against main, named the review filters that warned, and left the goal open.
---

- 2026-12-10. Benjamin chose to close the goal now, with issue #1606
  (`explorations/ui-sdk-migration/decisions/2026-12-10-the-migration-closes-now-with-the-unnamed-selects`, on its way
  to main in #1615). This lane did not copy that file. #1518 is on main as part of batch #1594, merge commit
  `243c19a9dc`. The plan's log stays as main left it. A branch that changes code may change a plan on main only
  in its status cells, so this file holds the note.
- Step 13 is done on the code main holds. Over `apps/inventory`, `packages/client`,
  `packages/foundation/ui-system/form` and `packages/tooling`, the lane search for
  `asChild`, `data-[state=`, `--radix-` and `data-[side=` prints nothing, and none of objective 4's libraries is
  imported. This lane did not re-run type-check, lint or tests.
- Step 17 stays doing. The integration history says steps 3 to 16 were merged with `--no-ff`, and it does not name
  the lane branches' heads. This lane found no merge commits of `ui-sdk-migration/l*` on main, so it did not invent
  the SHAs the proof asks for.
- Step 18 stays doing. Objective 4's libraries are already out of every `package.json`, the catalog and `bun.lock`,
  and the exports map already uses the contract's names (`menu`, `drawer`, `toast`, `radio`, `otp-input`). Nothing
  in `apps` or `packages` imports those libraries. The acceptance search for `asChild|data-[state=|--radix-|data-[side=`
  is not empty: a comment in `packages/catalog/web/test/Review/ReviewStepSkeleton.test.ts` still writes
  `data-[state=selected]`, and `hasChildren` / `composeAliasChild` in the yaml parser contain the letters `asChild`.
  The kit's `docs-reviewed.json` still names removed modules (`context-menu`, `dropdown-menu`, `input-otp`,
  `native-select`, `radio-group`, `sonner`). This lane did not regenerate `docs/commands.md` and did not run
  `bun install`.
- Step 19 stays doing. `docs/qa/QA.md` records a browser walk and an agent test of commit `5ccce7706f` on the
  integration branch, on a local Vite server, not the hosted preview, and not current main. The Acceptance boxes
  stay unchecked. The selector search above is one reason. This lane did not re-run the agent test or compare the
  messy sample's five outcomes with a second copy of main.
- Step 20 stays doing. #1518's merge commit is `243c19a9dc`, the merge of batch #1594, not a recorded
  `bun run beep pr merge 1518`. GitHub's `reviewDecision` on #1518 is blank.
- Step 21 stays todo. The goal is not closed.
- Issue #1606. On the review step of `items_messy.csv`, two facet filters (Category, Unit of measure) each logged
  `[ui-sdk] select: The trigger has no accessible name` twice. React strict mode accounts for the four lines. The
  triggers are `DataTableFacetedFilter` in `@inventory/ui`. A combobox is not named by its visible text. Each trigger
  now takes the catalog phrase the popup already used, `RegionControl` `FacetFilter`: "{$field} filter". Seen after
  the change: the Category trigger's accessible name is "Category filter", the Unit of measure trigger's is
  "Unit of measure filter", View columns stays "View columns", and the console has no `[ui-sdk] select` warning.
  The same load still logs WebSocket handshake 400s for `ImportActs.watch`, `ImportStatus.watch` and
  `ImportStatus.events`. The lightweight Vite server has no Model Worker; the earlier QA note calls those expected.
- The name change made `DataTableFacetedFilterContent` a new similar-code candidate against
  `@inventory/data-table`'s `DataTableFacetedFilter` and against both packages' `SelectFilterValue`. Each pair
  already had a related-but-distinct verdict under the previous review key. The new keys keep that judgment:
  the schema-driven filter takes selected values and `onChange`, the kit chip writes a TanStack column filter,
  and each `SelectFilterValue` writes one filter-menu row. Consolidating them is later table work.
