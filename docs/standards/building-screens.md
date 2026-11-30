---
type: Standard
title: Building screens
description: The installed components and a reference's components before anything hand-built, every table on tablecn, the product's own look, and taste checked with a tool.
tags: [ui, components]
status: draft
---

- **Reuse before building**: the installed shadcn components and [the kit](../kit.md) first, then a reference
  repository's component I named, then a registry component (`bunx shadcn@latest add`). Never hand-roll a component
  a primitive already covers; hand-build only when none fits, and say why in the write-up. Check: each new file in
  `packages/foundation/ui-system/ui/src/components` (`@inventory/ui`) came from a registry, and `bun run check` passes (its lint rejects a hand-rolled button,
  input, select, textarea, label or table).
- **Every table is tablecn's `DataTable`** (a list to read; the Records and People pages) or the `ReviewRegion` (rows to
  decide on). Check: no screen renders a table of records with anything else.
- **The look is Benjamin's brand, laid out like the product it will sit in.** Colours and type come from the tokens
  in `packages/foundation/ui-system/ui/src/theme.css` (the brand's zinc and forest-green scales; IBM Plex Sans, and JetBrains Mono for codes, so 0
  and O, and 1, l and I, cannot be confused). Layout, density and type size are measured from the product's real
  screens, not guessed. Check: `bun run check` passes (the design-system lint), and the diff adds no hex value or
  palette colour outside `packages/foundation/ui-system/ui/src/theme.css` and the two page colours in `packages/foundation/ui-system/ui/src/Theme.tsx`.
- **Taste is checked with a tool and by looking**: the inspector at 1440, 768 and 390 px (the `qa` skill, step 3),
  then open the screenshots. Check: no FAIL in its findings.

## Also

- **Look a component up before building one** ([the kit](../kit.md) "Finding and adding a component"), and choose the part
  that fits: Tooltip, DropdownMenu, AlertDialog, Badge, Field or Item, not a styled `div`. Check: the review lists
  each remaining custom part with its reason.
- **An exported component takes its props as `<Component>Props`, declared in its own file**: a type alias or an
  interface, exported or not, generics allowed (`ListTableProps<Row>`); a component with no parameter needs none. Not
  an inline type, not a type of another name (a shared type gets an alias, `type VendorsFormProps = CellFormProps`),
  not a `<Component>Props` imported from another file (Benjamin, 2026-11-29:
  `explorations/module-taxonomy/decisions/2026-11-29-four-smaller-conventions-join-the-ui-grammar.md`). A
  capitalised function that is drawn as JSX in its file, or exported from a `.component.tsx`, is a component, whether
  or not its own body draws JSX (Benjamin, 2026-11-30:
  `explorations/module-taxonomy/decisions/2026-11-30-a-capitalised-function-drawn-as-jsx-is-a-component.md`, which
  names six such functions). Three of the six fit neither of those words (`ThemeProvider` is exported from `Theme.tsx`,
  `ActiveCell` and `LotTrackedCell` are handed to a table as `cell`), so until Benjamin settles the wording the
  finder (`internal/uiComponentsCode.ts`) reads wider: every capitalised function at the top of a `.tsx` is one. Check:
  `bun run props-types:check`, whose ledgers (`ledgers/props-types.json` in each UI package) list today's files and
  only shrink.
- **A registry component's features go onto the screen's own components.** Sorting, filters, column view and search
  belong on the table the screen already uses, not in a second table. Check: one table component per screen.
