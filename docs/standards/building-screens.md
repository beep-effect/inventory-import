---
type: Standard
title: Building screens
description: The installed components and a reference's components before anything hand-built, every table on tablecn, the product's own look, and taste checked with a tool.
tags: [ui, components]
status: draft
reach: kit
---

- **Reuse before building**: the installed components (the kit's wrappers on ui-sdk) and [the kit](../kit.md) first,
  then a reference repository's component I named, then a new wrapper on a ui-sdk part (the kit, "Finding and adding
  a component"). Never hand-roll a component a primitive already covers; hand-build only when none fits, and say why
  in the write-up. Check: each new file in `packages/foundation/ui-system/ui/src/components` (`@inventory/ui`) wraps a
  ui-sdk part or is built from ui-sdk's behaviours, and `bun run check` passes (its lint rejects a hand-rolled button,
  input, select, textarea, label or table). When feature markup passes lint but recreates a kit component, review it
  against [compose-installed-ui-primitives](../../.agents/traits/compose-installed-ui-primitives.md).
- **Every table is tablecn's `DataTable`** (a list to read; the Records and People pages) or the `ReviewRegion` (rows to
  decide on). Check: no screen renders a table of records with anything else.
- **The look is Benjamin's brand, laid out like the product it will sit in.** Colours and type come from the tokens
  in `packages/foundation/ui-system/ui/src/theme.css` (the brand's zinc and forest-green scales; IBM Plex Sans, and JetBrains Mono for codes, so 0
  and O, and 1, l and I, cannot be confused). Layout, density and type size are measured from the product's real
  screens, not guessed. Check: `bun run check` passes (the design-system lint), and the diff adds no hex value or
  palette colour outside `packages/foundation/ui-system/ui/src/theme.css` and the two page colours in `packages/foundation/ui-system/ui/src/Theme.atoms.ts`.
- **Taste is checked with a tool and by looking**: the inspector at 1440, 768 and 390 px (the `qa` skill, step 3),
  then open the screenshots. Check: no FAIL in its findings.

## Also

- **Look a component up before building one** ([the kit](../kit.md) "Finding and adding a component"), and choose the part
  that fits: Tooltip, Menu, AlertDialog, Badge, Field or Item, not a styled `div`. Check: the review lists
  each remaining custom part with its reason.
- **An exported component takes its props as `<Component>Props`, declared in its own file**: a type alias or an
  interface, exported or not, generics allowed (`ListTableProps<Row>`); a component with no parameter needs none. Not
  an inline type, not a type of another name (a shared type gets an alias, `type VendorsFormProps = CellFormProps`),
  not a `<Component>Props` imported from another file (Benjamin, 2026-11-29:
  `explorations/module-taxonomy/decisions/2026-11-29-four-smaller-conventions-join-the-ui-grammar.md`). Every
  capitalised function at the top of a UI `.tsx` is a component, whatever its body draws, so a helper that is no
  component is named in lower case (Benjamin, 2026-11-30:
  `explorations/module-taxonomy/decisions/2026-11-30-every-capitalised-function-at-the-top-of-a-ui-tsx-is-a-component.md`; the
  finder is `internal/uiComponentsCode.ts`). Check:
  `bun run beep laws props-types`, whose ledgers (`ledgers/props-types.json` in each UI package) list today's files and
  only shrink.
- **A screen declares one component, named for its file; a component file's exports start with its stem.**
  `ItemsPage.screen.tsx` declares `ItemsPage` and nothing else: its pieces are components in `.component.tsx` files of
  its module, a constant it draws (`React.lazy(…)`, a factory's result, or an alias of another component) and a capitalised function that
  returns text included, and so is a function component declared inside its component, which is made anew on every
  draw and loses its state (a local constant of another value, `const Icon = open ? A : B`, is not one). Every component a `<Stem>.component.tsx` exports is `<Stem>` or starts with it, a compound
  spelled flat (`PageHeader`, `PageHeaderContent`, `PageHeaderTitle`); a part it does not export is free. A
  component's skeleton is `<Stem>Skeleton` in that component's file, held by that name and by no `data-slot`; a
  screen's skeleton is its own component file in the screen's module, named for the screen
  (`ReviewStepSkeleton.component.tsx` exports `ReviewStepSkeleton`), since its `.screen.tsx` declares one component.
  The kit's `TablePageSkeleton.component.tsx` and `StepsSkeleton.component.tsx` stand in for their screens until those
  screens' steps move them (goals/ui-grammar, step 12) (Benjamin, 2026-11-29 and 2026-11-30, explorations/module-taxonomy/decisions: "a screen file holds one
  component", "a house compound component is spelled flat", "a lazyScreen constant is a second component", "every
  capitalised function at the top of a UI .tsx is a component", "a skeleton is held by its name, not a slot", "a
  component declared inside a screen's component is a second component", "a screen's skeleton is a component file
  named for the screen").
  Check: `bun run beep laws component-names`, whose ledgers (`ledgers/component-names.json` in each UI
  package) list today's files and only shrink.
- **A borrowed component's features go onto the screen's own components.** Sorting, filters, column view and search
  belong on the table the screen already uses, not in a second table. Check: one table component per screen.
- **A prop named `on<X>` is a function**, one the component calls when something happens (`onSave`, `onRetry`); a prop
  that takes an atom is named for the atom, never `on<X>` (my rule, 2026-11-29, explorations/module-taxonomy, "four
  smaller conventions join the ui-grammar goal"). Check: `bun run beep laws event-props`
  refuses, in the UI packages' source, a prop named `on<X>` whose declared type is an atom or anything else that is not
  a function. No file is set aside: step 10 of goals/ui-grammar renamed the review region's `onState` and `onAct` to
  `keepState` and `keepAct` (2026-12-01).
