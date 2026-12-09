---
type: Reference
title: "ui-sdk migration, the contract"
description: "The one API every lane of the ui-sdk migration codes against: the rules for every kit file, each file's ui-sdk part, exports, props and data-slot values after the move, the selector map, the consumer rewrite table, the selectors tests and QA read, and the ui-sdk gaps with their workarounds."
---

# The contract

Step 1 of the [plan](PLAN.md). Every lane reads this file and nothing else for the API; a sibling lane's half-done
file is not the API. A lane that finds a row wrong or silent asks the orchestrator, who changes this file on
`ui-sdk-migration/integration` and tells every lane it touches. Written on 2026-12-09 from four drafts (rules and
selectors; lanes L1 to L3; L4 and L5; L6 with `data-table/`, `data-grid/` and `hooks/`), each read from the installed
`@ui-sdk/react` 0.1.0-beta.24 docs and `.d.ts` against the integration branch after the spike
([history](history/2026-12-09-step-0-spike.md)). "(unconfirmed)" marks a name the docs did not state; "(rule, confirm in
DOM)" a `data-slot` written from ui-sdk's naming rule. A lane uses the name given and says in its hand-back what the DOM
or the `.d.ts` showed instead.

## The orchestrator's rulings

These settle what the drafts left open, and win over any row below that says otherwise.

1. **A popup's side.** ui-sdk writes `data-side` on popup content. Tailwind's `data-[side=bottom]:` spelling is refused
   by the acceptance search, so the kit writes the custom variants `theme.css` now defines: `side-top:`,
   `side-right:`, `side-bottom:`, `side-left:` on the element itself, and `group-[[data-side=left]]:` (or a named group,
   `group-[[data-side=left]]/sidebar:`) for an ancestor. No `data-[side=` anywhere.
2. **The drawer's side is on the root.** `Drawer side="right"` (our wrapper's default, so former sheets keep their
   edge; ui-sdk's own default is `"bottom"`); `DrawerContent`'s edge look keys on `side-*` variants of the
   `data-side` the content carries.
3. **Tooltip delay is 0 by default.** The sidebar's `TooltipProvider delayDuration={0}` wraps every workspace screen
   today, so 0 is what people see; our `Tooltip` defaults `delay={0}` and the app root's 300 ms provider goes. A
   tooltip that wants a delay passes `delay`.
4. **Faceted is on Select `multiple`** with `SelectInput` for its search, keeping today's button trigger with badges.
5. **The grid's context menu** is a `Menu` with `open` and `MenuContent anchor={{ x, y }}` and no trigger, opened by the
   grid after it selects the cell, from the pointer and from the keyboard alike (part D's row).
6. **Menu and Command items' `onSelect` take one argument**, `(event: Event) => unknown` (the `.d.ts`); report 02's
   `(event, details)` is wrong. A value-level handler is `onAction(value, details)` on `Menu` or `Command`.
7. **Who may import `@ui-sdk/*` outside the kit**: `packages/client/src/Toast.browser.ts` (`toast` from
   `@ui-sdk/react/toast`) and `packages/review/src/Row/Overlay.component.tsx` (`renderElement` from
   `@ui-sdk/react/primitive`, in place of Radix `Slot`). L0 adds `@ui-sdk/react` to both packages' `package.json`. No
   other consumer imports `@ui-sdk/*`.
8. **SortableOverlay goes**: `createReorder`'s dragged copy (`preview: true`) replaces it, so no `createPortal` is left
   in the sortable list.
9. **The stepper** keeps `string` values (Tabs' `null` is dropped in the wrapper) and its import screen uses
   `activation="manual"`, so arrow keys move focus without changing step.
10. **`Theme.hook.ts`** fed only sonner's theme; C5 deletes it if nothing else imports it, and the tooling test that names
    it (`packages/tooling/tool/cli/test/BlockFiles.test.ts`) moves with it in L8.
11. **Markers on ui-sdk parts** that our wrappers used to write as `data-slot` move to `data-name="<old slot>"`
    (rule 4 below), and every selector that read them reads `[data-name=…]`.
12. **Unknowns in the DOM.** Where a row says "(unconfirmed)" or "(rule, confirm in DOM)", code against the name
    given, prefer role and accessible name in tests over a slot, and report the truth in the hand-back.

## Rules for every row

Read from the integration branch at `60e3cdedf8` (the spike) and `node_modules/@ui-sdk/react` 0.1.0-beta.24 (docs and
`.d.ts`). "(unconfirmed)" marks a name not found in the installed docs or `.d.ts`; "(rule, confirm in DOM)" marks a
`data-slot` written from `core.md`'s naming rule (`<component>-<part>` in kebab case) because no page states it.

1. **File names follow ui-sdk's entries.** `dropdown-menu.tsx` and `context-menu.tsx` become `menu.tsx`; `sheet.tsx`
   and `drawer.tsx` become `drawer.tsx`; `sonner.tsx` became `toast.tsx` (done by the spike); `radio-group.tsx` becomes
   `radio.tsx`; `input-otp.tsx` becomes `otp-input.tsx`; `native-select.tsx` is deleted and its consumers use
   `select.tsx`; `toggle-group.tsx` is merged into `toggle.tsx` (ui-sdk exports `ToggleGroup` from
   `@ui-sdk/react/toggle`). Every other file keeps its name.
2. **The exports map key follows the file** (`./components/menu`, `./components/radio`, `./components/otp-input`), and
   only LZ changes it. The spike already swapped `./components/sonner` for `./components/toast`.
3. **Export names follow ui-sdk's part names**: `MenuItem` (not `DropdownMenuItem`), `TabsTab`, `TabsPanel`,
   `AccordionPanel`, `CollapsiblePanel`, `Radio`, `DrawerContent` (not `SheetContent`), `SelectGroupLabel` for a group
   label, `ScrollAreaScrollbar`, `AlertDialogClose`, `DialogBackdrop`. There are no alias exports of old names. Our own
   markup parts that ui-sdk has no part for keep their names (`DialogHeader`, `DialogFooter`, `DrawerHeader`,
   `DrawerFooter`, `PopoverHeader`, `AlertDialogHeader`, `AlertDialogFooter`, `AlertDialogMedia`, `FieldContent`,
   `FieldTitle`, `FieldSeparator`, `InputGroupAddon`, `InputGroupText`, `InputGroupButton`, `MenuShortcut` is ui-sdk's).
   Our variant props stay: `variant`, `size`, `inset`, `showCloseButton`, `closeLabel`, `spacing`.
4. **A wrapper re-exports ui-sdk's part with our Tailwind classes.** The part writes its own `data-slot` and keeps it
   over one you pass (`styling-and-animation.md`, "Style a Part"), so a wrapper never passes `data-slot` to a ui-sdk part,
   and the contract lists the slot ui-sdk writes. Our own markup parts (a `div` of ours) keep their current
   `data-slot`. A marker our wrapper used to put on a ui-sdk part (`input-group-control` on `Input`/`Textarea`,
   `sidebar-input`, `sidebar-separator`, `item-separator`, `button-group-separator`, `field-label` on `Label`,
   `faceted-trigger`, `faceted-content`, `sidebar` on `SheetContent`) moves to `data-name="<old slot>"`, the attribute the
   docs name for "an element of your own", and every selector that read it reads `[data-name=…]`.
5. **Wrapper props.** A styled part's props are
   `Omit<React.ComponentProps<typeof XPart>, "className"> & { readonly className?: string }` (and `style` likewise
   narrowed to `React.CSSProperties` where the wrapper merges it), so `cn("…", className)` keeps working; `render` passes
   through untouched. A pass-through part with no classes may keep `React.ComponentProps<typeof XPart>` as is. The three
   files the spike rewrote are the reference style:
   - `button.tsx`: `Button` is `@ui-sdk/react/button`'s `Button` with our cva `buttonVariants` (variants `default`,
     `destructive`, `outline`, `secondary`, `ghost`, `link`, `quiet`, `hint`, `attention`; sizes `default`, `xs`, `sm`,
     `lg`, `icon`, `icon-xs`, `icon-sm`, `icon-lg`, `touch`, `icon-touch`). It writes `data-variant` and `data-size`
     itself; `data-slot="button"` is the part's. Exports `Button`, `buttonVariants`. No `asChild`; a link is
     `<Button render={<a href="…" />}>`.
   - `dialog.tsx`: exports `Dialog`, `DialogTrigger`, `DialogClose` (pass-through), `DialogBackdrop` (styled, fades on
     `data-starting-style`/`data-ending-style`), `DialogContent` (renders `DialogBackdrop`, the styled content with no
     fixed/translate centring, and, when `showCloseButton` (default `true`), a `DialogClose` with `aria-label="Close"` and
     an X icon), `DialogHeader` (`data-slot="dialog-header"`), `DialogFooter` (`data-slot="dialog-footer"`,
     `showCloseButton` default `false` renders `<DialogClose render={<Button variant="outline" />}>Close</DialogClose>`),
     `DialogTitle`, `DialogDescription`. `DialogOverlay` and `DialogPortal` are gone.
   - `toast.tsx`: see rule 8.
6. **`asChild` is gone everywhere; `render` replaces it** (an element, or `(props, state) => element`). Markup-only
   components that had `asChild` (`badge`, `breadcrumb`, `item`, `marker`, `attachment`, `bubble`, `button-group`,
   `sidebar`, …) use `renderElement(tag, props, render)` from `@ui-sdk/react/primitive`.
7. **Consumers outside the kit import ui components only from `@inventory/ui/components/*`**, never `@ui-sdk/*`. The
   one exception is `packages/client/src/Toast.browser.ts`, which imports `toast` from `@ui-sdk/react/toast` (L0 adds
   `@ui-sdk/react` to `packages/client/package.json`); its action shape is `{ label, onAction }`.
8. **Toasts.** `toast.tsx` exports `Toaster` and re-exports `toast` from `@ui-sdk/react/toast`. As the spike wrote it,
   `Toaster` is a `ToastRegion side="top" align="center"` placed 64px down (`top-16`), 356px wide, rendering our toast
   markup: one icon per type (success, info, warning, error, loading; the others hidden with
   `not-group-data-[type=…]/toast:hidden`), `ToastTitle`, `ToastDescription`, `ToastAction`, and a `ToastClose` with
   `aria-label="Close"`; stacking from `--toast-index`/`--toast-offset`/`--toast-height`/`--toast-front-height`/
   `--toast-stack-height`/`--toast-count`, swipe from `--toast-swipe-x`/`-y` and `data-swiping`, colour per
   `data-type` from our tokens (`border-destructive/50`, `border-success`, `border-warning`). `Toaster` takes no props.
   `sonner` calls keep their names (`toast()`, `toast.success`, `.info`, `.warning`, `.error`, `.loading`, `.promise`,
   `.dismiss(id)`, plus `.update(id, options)`), with `action: { label, onAction }` and `cancel: { label, onCancel }`.
   Ids are strings. Tests that `vi.mock("sonner")` mock `@inventory/ui/components/toast` (consumer packages) or
   `@ui-sdk/react/toast` (`packages/client` only); `toast.md` has no testing note, so the mock follows the module the
   code under test imports (the consumer table gives the factory).
9. **Tooltip.** No `TooltipProvider` export. Our `Tooltip` defaults `delay={0}` (ruling 3; the earlier draft said 300 ms;
   this supersedes report 02's `delay={0}`). Every `TooltipProvider` use is deleted by its owner; a place that had its
   own `TooltipProvider delayDuration={n}` passes `delay={n}` on each `Tooltip` inside instead. Tooltips group with no
   provider (the next one within 400 ms opens at once with `data-instant`).
10. **Direction.** `direction.tsx` keeps only our own `useDirection()`: a plain function that reads
    `document.documentElement.dir` and returns `"rtl"` or `"ltr"` (default `"ltr"`), no React state hook, no provider.
    `DirectionProvider` is gone.
11. **Sheet becomes Drawer.** `side` and the edge look stay as `DrawerContent` variants; the drawer adds swipe and snap
    points. (ui-sdk reads `side` on the `Drawer` root, not on the content: see "Known ui-sdk gaps", item 15.)
12. **Sortable** is a primitive on `createReorder` from `@ui-sdk/core`, built with `definePrimitive` (`@ui-sdk/core`)
    and `createParts` (`@ui-sdk/react/primitive`) per `node_modules/@ui-sdk/core/skills/ui-sdk/references/create-component.md`.
    Exported parts: `Sortable`, `SortableItem`, `SortableItemHandle`, `SortableOverlay` (only if the dragged copy needs
    its own part). Props on `Sortable`: `value`, `onValueChange`, `getItemValue`, `orientation`. `SortableContent` goes.
13. **Where each custom piece lands.** `message-scroller` on `createStickToBottom`; `stepper` on `@ui-sdk/react/tabs`;
    `tour` on `@ui-sdk/react/popover` with `anchor`; `action-bar` on `@ui-sdk/react/toolbar`; `file-upload` on
    `@ui-sdk/react/file-input`, keeping our upload logic; `faceted` on **`@ui-sdk/react/select` with `multiple`**,
    `SelectInput` for the search, `SelectSelectAll`, `SelectClear`, `SelectEmpty` and `SelectStatus` (chosen over
    Combobox because today's faceted filter is a button trigger showing the chosen values as badges with the search
    inside the popup; Select `multiple` keeps that trigger and that layout, where Combobox makes the text input the
    trigger and changes how all four data-table filters look); `calendar` on `@ui-sdk/react/calendar` with ISO date
    strings, the conversion helpers `isoDayOf(date: Date): string` and `dateOfIsoDay(iso: string): Date` added to
    `ui/src/Dates.rules.ts` by L6 (local calendar day both ways, as react-day-picker's `Date`s were local midnight
    (unconfirmed)). `carousel`, `resizable`, `otp-input`, `pagination`, `navigation-menu`, `menubar`, `command`,
    `combobox`, `scroll-area`, `avatar`, `progress`, `separator`, `label`, `switch`, `checkbox`, `slider`, `tabs`,
    `accordion`, `collapsible`, `hover-card`, `popover`, `dialog`, `alert-dialog`, `select`, `toggle`, `input`,
    `textarea`, `field` sit on their ui-sdk entries; the rest is plain markup (`chart` keeps recharts).
14. **Animation.** tw-animate-css `animate-in`/`animate-out` (and `fade-*`, `zoom-*`, `slide-in-from-*`) become
    transitions on `data-starting-style` / `data-ending-style`; accordion and collapsible heights use
    `--accordion-panel-height` / `--collapsible-panel-height`. Exit styles go on `data-ending-style`, never
    `data-closed` (the selector map has every pattern).
15. **The repository's laws hold in every wrapper**: readonly props, no type assertion, atoms rather than React state
    or effect hooks (translate the docs' `useState`/`useEffect` examples to atoms, module scope or ref callbacks),
    effect imports, `import * as React`, class order by `bun run format`, no new ledger line. The kit keeps its
    vendored exemption from the UI-grammar laws (decision of 2026-12-09).

## Selector map

Report 02, 1.3, checked against each component page's "Styling" and "Data Attributes" sections. "Corrected" marks a
row that differs from report 02.

### State attributes

| Find (Radix / vaul / Base UI) | Write | Parts that write it, from the docs | Note |
| --- | --- | --- | --- |
| `data-[state=open]:`, `group-data-[state=open]:` | `data-open:`, `group-data-open:` | `*-trigger` of dialog, alert-dialog, drawer, popover, menu, select, combobox, hover-card, collapsible, accordion, navigation-menu; popup contents; `accordion-item`, `accordion-header`, `collapsible`, `navigation-menu-item`, `menubar` | **Corrected:** `TooltipTrigger` writes no state attribute ("often another component's trigger too", `tooltip.md`), so a tooltip trigger's `data-[state=delayed-open]` has no replacement; style the trigger from its own parent part |
| `data-[state=closed]:` (a static closed look) | `data-closed:` | same parts | for an exit use `data-ending-style` (below) |
| `data-[state=checked]:` / `data-[state=unchecked]:` on checkbox, radio, switch, menu checkbox/radio items | `data-checked:` / `data-unchecked:` | `checkbox`, `checkbox-indicator`, `radio`, `radio-indicator`, `switch`, `switch-thumb`, `menu-checkbox-item`, `menu-radio-item`, `menu-item-indicator` | `data-indeterminate` on checkbox parts |
| `data-[state=checked]:` on a **select item** | `data-selected:` | `select-item`, `select-item-indicator`, `combobox-item`, `combobox-item-indicator` | **Corrected:** report 02 had no select row; Select uses `data-selected`, not `data-checked` |
| `data-[state=active]:` (tabs) | `data-selected:` | `tabs-tab`, `tabs-panel` | **Confirmed** in `tabs.md`, Data Attributes (report 02 said "confirm in the DOM") |
| `data-[state=on]:` (toggle) | `data-pressed:` | `toggle` | |
| `data-[state=visible]:` / `data-[state=hidden]:` (Radix scroll-area scrollbar, navigation-menu indicator) | `data-visible:` / `not-data-visible:` | `scroll-area-scrollbar`, `scroll-area-scroll-to-end`, `navigation-menu-indicator`, `tabs-indicator` | **Corrected:** missing from report 02 |
| `data-[highlighted]:`, `data-highlighted:` | `data-highlighted:` | `menu-item`, `menu-checkbox-item`, `menu-radio-item`, `select-item`, `command-item`, `combobox-item` | |
| `data-[disabled]:` | `data-disabled:` | every interactive part | |
| `data-[placeholder]:` | `data-placeholder:` | `select-trigger`, `select-value` | |
| `data-[orientation=…]:` | unchanged | `separator`, `slider*`, `tabs*`, `toggle`, `toggle-group`, `toolbar*`, `scroll-area-scrollbar`, `resizable*`, `carousel*`, `navigation-menu*`, `menubar` | |
| `data-[motion=from-start]` etc. (navigation menu) | unchanged values: `from-start`, `from-end`, `to-start`, `to-end` | `navigation-menu-content` | pair with `data-starting-style`/`data-ending-style` (animation table) |
| `data-[side=top]:` … `data-[side=left]:` on a ui-sdk part | `side-top:`, `side-right:`, `side-bottom:`, `side-left:` (custom variants L0 adds to `theme.css`: `@custom-variant side-top (&[data-side="top"]);` and the three others) (unconfirmed) | popup contents and arrows, `drawer-content`, `drawer-viewport`, `toast-region` | **Corrected:** the acceptance's `rg 'data-\[side='` must print nothing. `data-side` values are physical (`top`, `right`, `bottom`, `left`, `menu.md`). The 44 `data-[side=X]:slide-in-from-Y-N` classes are deleted, not rewritten: the popup grows from `--transform-origin` |
| `group-data-[vaul-drawer-direction=bottom]/drawer-content:` | `group-[[data-side=bottom]]/drawer-content:` (unconfirmed Tailwind spelling) | ancestor `drawer-content` | vaul's attribute is gone; the drawer writes `data-side` |
| `data-[vaul-drawer-direction=X]:` on drawer content | `side-X:` for the look only (border, radius, max size); delete position and translate classes | `drawer-content` | "Leave the content's `translate` and the backdrop's opacity to the drawer" (`drawer.md`) |
| Base UI `data-pressed:` on the combobox trigger | `data-open:` | `combobox-trigger` | ui-sdk's combobox trigger has no `data-pressed` |
| Base UI `data-empty:` | `data-empty:` | `combobox-empty`, `select-empty`, `command-empty` | |
| (new) | `data-instant:transition-none` | `tooltip-content` | **Confirmed** in `tooltip.md` prose ("Styling", "Delay and Grouping"), though its Data Attributes list omits it |
| (new) | `data-swiping`, `data-swipe-direction`, `data-front`, `data-expanded`, `data-type` | `toast`; `data-expanded`, `data-side`, `data-align` on `toast-region` | as the spike's `toast.tsx` uses them |
| (new) | `data-loading-status` | `avatar`, `avatar-image`, `avatar-fallback` | |
| (new) | `data-dragging`, `data-index` | `slider-thumb`, `slider*`, `resizable*`, `drawer-content` | |

### Our own state and side attributes

The acceptance forbids `data-[state=` and `data-[side=` in classes, including on attributes our markup writes itself.

| Ours today | Write | Files |
| --- | --- | --- |
| our markup writes `data-state="<value>"` where the value is ui-sdk's word for the same state | ui-sdk's presence attribute: table row `data-state="selected"` → `data-selected` (`data-[state=selected]:bg-muted` → `data-selected:bg-muted`); tour `open`/`closed` → the popover's own `data-open`/`data-closed` | `data-table/data-table.tsx`, `table.tsx`, `tour.tsx` |
| our markup writes any other `data-state` value | `data-status="<same value>"`; classes `data-[state=completed]:` → `data-[status=completed]:` | `stepper.tsx` (`active`/`completed`/`inactive`), `attachment.tsx` (`idle`/`uploading`/`processing`/`error`/`done`), `file-upload.tsx` (`active`/`inactive`), `sidebar.tsx` (`expanded`/`collapsed`) |
| our markup writes `data-side` | `data-edge="<same value>"`; `group-data-[side=left]:` → `group-data-[edge=left]:`, `[[data-side=left]…_&]:` → `[[data-edge=left]…_&]:` | `sidebar.tsx`, `action-bar.tsx` |

### CSS variables

| Find | Write | Where ui-sdk sets it | Note |
| --- | --- | --- | --- |
| `origin-(--radix-*-content-transform-origin)` (popover, dropdown-menu, context-menu, menubar, select, tooltip, hover-card) | `origin-(--transform-origin)` | popup content of popover, menu, select, combobox, hover-card, tooltip, navigation-menu | |
| `--radix-*-trigger-width` (popover, dropdown-menu, select) | `--anchor-width` | same contents | |
| `--radix-select-trigger-height` | `--anchor-height` | same | |
| `--radix-*-content-available-height` (popover, dropdown-menu, context-menu, select) | `--available-height` | same | **Corrected:** not inherited; the first popup registers it with `CSS.registerProperty`. Read it on the content part itself, or copy it there to an inheriting name (`[--list-height:var(--available-height)]` then `max-h-(--list-height)`) |
| `--radix-popover-content-available-width` | `--available-width` | same | not inherited, as above |
| `--radix-navigation-menu-viewport-width` / `-height` | `--viewport-width` / `--viewport-height` | `navigation-menu-viewport` | **Confirmed** in `navigation-menu.md`, "Contents in the Viewport" (report 02 had core source only). Copy `--available-height` to `--panel-height` on the viewport to cap long panels |
| `--radix-accordion-content-height` (`animate-accordion-down`/`-up`) | `--accordion-panel-height` (and `--accordion-panel-width`) | `accordion-panel` | pixels while animating, `auto` once open, `0px` closed |
| `--radix-collapsible-content-height` | `--collapsible-panel-height` (and `-width`) | `collapsible-panel` | same |
| Progress `style={{ transform: translateX(-${100 - value}%) }}` on the indicator | delete; `ProgressIndicator` sets its own inline width as a percentage of `ProgressTrack` | `progress-indicator` | **Corrected:** `--progress-value` exists, but on the `Progress` root, for placing other content beside the reading; unset while indeterminate. Style `data-indeterminate` (no width then) and `data-complete` |
| (new) | `--arrow-offset` | popup arrows | position a `::before` arrow |
| (new) | `--active-tab-left`/`-top`/`-width`/`-height`/`-right`/`-bottom` | `tabs-indicator` | |
| (new) | `--drawer-progress`, `--drawer-dim`, `--drawer-expand`, `--drawer-stack`; `--keyboard-inset`, `--visual-viewport-*` on the viewport | `drawer-content`, `drawer-outlet`, `drawer-viewport` | |
| (new) | `--dialog-stack` | `dialog-content`, `alert-dialog-content` | nested dialogs |
| (new) | `--scroll-area-overflow-*`, `--scroll-area-thumb-*`, `--scroll-area-corner-*`, `--scroll-area-progress-*` | scroll-area parts | |
| (new) | `--slider-thumb-position`, `--slider-indicator-start`, `--slider-indicator-size` | slider parts | |
| (new) | `--resizable-panel-size` | `resizable-panel` | |

### Animation

| Find (tw-animate-css on Radix) | Write |
| --- | --- |
| `data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95` | `transition-[opacity,scale] duration-150 data-starting-style:opacity-0 data-starting-style:scale-95 motion-reduce:transition-none` |
| `data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95` | `data-ending-style:opacity-0 data-ending-style:scale-95` |
| `data-[side=X]:slide-in-from-Y-2` | delete (the popup scales from `origin-(--transform-origin)`) |
| `animate-accordion-down` / `animate-accordion-up` | `h-(--accordion-panel-height) overflow-hidden transition-[height] data-starting-style:h-0 data-ending-style:h-0` (Collapsible the same with `--collapsible-panel-height`) |
| navigation menu `data-[motion^=from-]:animate-in data-[motion=from-end]:slide-in-from-right-52` … | `transition-[opacity,translate] data-[motion=from-end]:data-starting-style:translate-x-12 data-[motion=from-start]:data-starting-style:-translate-x-12 data-[motion=to-end]:data-ending-style:translate-x-12 data-[motion=to-start]:data-ending-style:-translate-x-12` (mirror under `rtl:`) |
| navigation menu indicator `data-[state=visible]:animate-in data-[state=hidden]:animate-out` | `transition-opacity not-data-visible:opacity-0` |
| overlay/backdrop `data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0` | `transition-opacity data-starting-style:opacity-0 data-ending-style:opacity-0` (on `*-backdrop`; drawer: leave the backdrop's opacity to the drawer) |
| tooltip open animation | as the popover row, plus `data-instant:transition-none` |
| `z-50` on popup content | delete (the top layer ignores `z-index`) |
| `fixed top-[50%] left-[50%] translate-x-[-50%] translate-y-[-50%]` on dialog / alert-dialog content | delete; the popover box centres itself (as the spike's `dialog.tsx`) |

### Slot names consumers or selectors may read

| Old `data-slot` (shadcn wrapper) | New `data-slot` |
| --- | --- |
| `dropdown-menu-trigger`, `-content`, `-item`, `-checkbox-item`, `-radio-item`, `-separator`, `-shortcut` | `menu-trigger`, `menu-content`, `menu-item`, `menu-checkbox-item`, `menu-radio-item`, `menu-separator`, `menu-shortcut` |
| `dropdown-menu-label` | `menu-group-label` |
| `dropdown-menu-group`, `-radio-group`, `-sub-trigger`, `-sub-content` | `menu-group`, `menu-radio-group`, `menu-sub-trigger`, `menu-sub-content` (rule, confirm in DOM) |
| `context-menu-trigger` | `menu-context-trigger` |
| `sheet-content`, `sheet-title`, `sheet-description`, `sheet-close`, `sheet-trigger` | `drawer-content`, `drawer-title`, `drawer-description`, `drawer-close`, `drawer-trigger` |
| `sheet-overlay`, `drawer-overlay`, `dialog-overlay`, `alert-dialog-overlay` | `drawer-backdrop`, `drawer-backdrop`, `dialog-backdrop`, `alert-dialog-backdrop` |
| `alert-dialog-action`, `alert-dialog-cancel` | `alert-dialog-close` |
| `tabs-trigger`, `tabs-content` | `tabs-tab`, `tabs-panel` |
| `accordion-content`, `collapsible-content` | `accordion-panel`, `collapsible-panel` |
| `radio-group-item` | `radio` (`radio-group` unchanged) |
| `toggle-group-item` | `toggle` |
| `input-otp`, `input-otp-group`, `input-otp-slot`, `input-otp-separator` | `otp-input`, `otp-input-group`, `otp-input-slot`, `otp-input-separator` |
| `select-label` (a group label), `select-group`, `select-separator`, `select-scroll-up-button`, `select-scroll-down-button` | `select-group-label`, `select-group`, `select-separator`, `select-scroll-up-arrow`, `select-scroll-down-arrow` (rule, confirm in DOM) |
| `scroll-area-scrollbar`, `scroll-area-thumb`, `scroll-area-viewport` | unchanged (confirmed) |
| `popover`, `dialog`, `tooltip`, `hover-card`, `dropdown-menu`, `select`, `tooltip-provider`, `popover-anchor`, `*-portal` | none: those roots render no element, and Provider, Anchor and Portal parts are gone |
| unchanged and confirmed: `button`, `separator`, `label`, `switch`, `checkbox`, `checkbox-group`, `avatar`, `avatar-image`, `avatar-fallback`, `popover-content`, `popover-title`, `popover-description`, `popover-close`, `popover-arrow`, `tooltip-content`, `hover-card-content`, `select-trigger`, `select-value`, `select-content`, `select-item`, `field`, `field-label`, `field-error`, `field-description`, `field-group`, `field-set`, `field-legend`, `input`, `input-group`, `textarea`, `progress`, `slider`, `tabs`, `tabs-list`, `command-*`, `combobox-*`, `navigation-menu-*`, `toast*` | |
| ours, unchanged while the markup stays ours: `skeleton`, `alert-title`, `alert-description`, `sticky-table-frame`, `table-container`, `data-grid-*`, `bubble-*`, `attachment-*`, `field-content`, `item-*`, `card-*`, `badge`, `spinner`, `button-group`, `alert-dialog-media`, `dialog-header`, `dialog-footer`, `message-footer`, `file-upload-trigger`, `action-bar-selection`, `faceted-value`, `faceted-badge-list`, `command-input-wrapper` (kept only if `CommandInput` keeps its wrapper `div`), `page-header*`, `views*` | |

Child-slot selectors in the kit that must change with the table above: `has-[>[data-slot=dropdown-menu-trigger]]:p-0`
in `data-table/data-table.tsx:169` → `has-[>[data-slot=menu-trigger]]:p-0`; `has-[[data-slot=input-group-control]…]`
in `input-group.tsx:27` → `has-[[data-name=input-group-control]…]` (rule 4).

## Consumer rewrite table

"Files" counts files outside `packages/foundation/ui-system/ui/src/components` (apps and packages, `package.json`,
ledgers and Markdown left out; `rg -l` on 2026-12-09). "Kit" names the kit-internal files of the same change, owned by
the kit lanes.

| # | Find | Write | Files | Kit |
| --- | --- | --- | --- | --- |
| 1 | `from "@inventory/ui/components/dropdown-menu"` | `from "@inventory/ui/components/menu"` | 3 | data-grid-context-menu, data-grid-column-header, data-table-column-header |
| 2 | `DropdownMenu`, `DropdownMenuTrigger`, `DropdownMenuContent`, `DropdownMenuGroup`, `DropdownMenuItem`, `DropdownMenuCheckboxItem`, `DropdownMenuRadioGroup`, `DropdownMenuRadioItem`, `DropdownMenuSeparator`, `DropdownMenuShortcut`, `DropdownMenuSub`, `DropdownMenuSubTrigger`, `DropdownMenuSubContent` | `Menu`, `MenuTrigger`, `MenuContent`, `MenuGroup`, `MenuItem`, `MenuCheckboxItem`, `MenuRadioGroup`, `MenuRadioItem`, `MenuSeparator`, `MenuShortcut`, `MenuSub`, `MenuSubTrigger`, `MenuSubContent` | 3 | same 3 |
| 3 | `DropdownMenuLabel` | `MenuGroupLabel`, inside the `MenuGroup` it heads; a label heading no group (AppSidebar's account name) gets a `MenuGroup` around the items under it | 1 | |
| 4 | `DropdownMenuPortal` | delete (top layer, rendered in place) | 0 | |
| 5 | `<DropdownMenuItem onSelect={(event) => event.preventDefault()}>` (stay open) | `<MenuItem closeOnSelect={false}>` (also `MenuCheckboxItem`, `MenuRadioItem`) | 1 | data-table-view-options, data-table-filter-menu |
| 6 | `<DropdownMenuItem onSelect={() => f()}>` | unchanged name: `onSelect(event)` takes one argument, the event; or one `onAction(value, details)` on `Menu` with `value` on each item | 1 | data-grid-context-menu, data-grid-column-header, data-grid-cell-variants, data-table-date-filter |
| 7 | `DropdownMenuRadioGroup onValueChange={(v: string) => …}` | `MenuRadioGroup onValueChange={(v, details) => …}` with `v: T \| null` | 3 | |
| 8 | `from "@inventory/ui/components/context-menu"`, `ContextMenu*` | `from "@inventory/ui/components/menu"`; `ContextMenu` → `Menu`, `ContextMenuTrigger` → `MenuContextTrigger` (give the area `tabIndex={0}` for Shift+F10), the other parts as row 2 | 0 | data-grid-context-menu (its hidden positioned trigger becomes `MenuContextTrigger` on the grid body) |
| 9 | `from "@inventory/ui/components/sheet"` | `from "@inventory/ui/components/drawer"` | 2 | sidebar |
| 10 | `Sheet`, `SheetTrigger`, `SheetClose`, `SheetContent`, `SheetHeader`, `SheetFooter`, `SheetTitle`, `SheetDescription` | `Drawer`, `DrawerTrigger`, `DrawerClose`, `DrawerContent`, `DrawerHeader`, `DrawerFooter`, `DrawerTitle`, `DrawerDescription`; a Sheet that relied on the default right edge passes `side="right"` (ui-sdk's default is `"bottom"`; where `side` goes: gaps item 15); `closeLabel` and `showCloseButton` stay on `DrawerContent` | 2 | sidebar |
| 11 | `DrawerOverlay`, `DrawerPortal`, `SheetOverlay`, `SheetPortal` | `DrawerBackdrop`; Portal deleted | 0 | |
| 12 | vaul `<Drawer autoFocus>` | delete `autoFocus`: the drawer moves focus into its content on open (`initialFocus` on `DrawerContent` picks where) | 1 | |
| 13 | `from "@inventory/ui/components/native-select"`, `NativeSelect`, `NativeSelectOption`, `NativeSelectOptGroup` | `from "@inventory/ui/components/select"`: `<Select items={…} value={v === "" ? null : v} onValueChange={(next, details) => …} placeholder="…" disabled name>` around `<SelectTrigger aria-label="…" id size="sm" ref><SelectValue /></SelectTrigger>` and `<SelectContent>{… <SelectItem value="a">A</SelectItem>}</SelectContent>`; an option group is `SelectGroup` + `SelectGroupLabel`. `onChange={(event) => f(event.target.value)}` → `onValueChange={(value) => …}` with `value: T \| null` (`null` when empty); the empty placeholder option (`value=""`, "Add someone") becomes `placeholder` on `Select` and `value={null}`; `defaultValue=""` → `defaultValue={null}`; `aria-label`, `id` and `ref` move to `SelectTrigger`. Pass the choices as `items` (`{ value, label }[]`) on `Select` so the trigger shows the label before the list ever opens, server rendering included | 8 (6 source, 2 tests) | |
| 14 | `from "@inventory/ui/components/toggle-group"`, `ToggleGroupItem` | `from "@inventory/ui/components/toggle"`; `ToggleGroupItem value="x"` → `Toggle value="x"` inside `ToggleGroup` (`variant`, `size`, `spacing` stay our props on `ToggleGroup`) | 3 | |
| 15 | `ToggleGroup type="single" value={v} onValueChange={(next: string) => f(next)}` | `ToggleGroup value={v === "" ? [] : [v]} onValueChange={(next, details) => …}` reading `A.head(next)` (an `Option`); `type="multiple"` → `multiple`; a required single choice adds `deselectable={false}` | 3 | |
| 16 | `from "@inventory/ui/components/radio-group"`, `RadioGroupItem` | `from "@inventory/ui/components/radio"`, `Radio` (inside `RadioGroup`) | 1 | |
| 17 | `RadioGroup value="" onValueChange={(v: string) => …}` | `value={null}` for none; `onValueChange={(v, details) => …}` with `v: string \| null` | 1 | |
| 18 | `from "@inventory/ui/components/input-otp"`, `InputOTP`, `InputOTPGroup`, `InputOTPSlot`, `InputOTPSeparator` | `from "@inventory/ui/components/otp-input"`, `OTPInput`, `OTPInputGroup`, `OTPInputSlot`, `OTPInputSeparator` | 0 | |
| 19 | `TabsTrigger`, `TabsContent`; `Tabs onValueChange(v: string)` | `TabsTab`, `TabsPanel`; `onValueChange(v, details)` with `v: T \| null`; `activation="manual"` for click-to-select | 0 | stepper |
| 20 | `AccordionContent`; `Accordion type="single" collapsible value="a"` | `AccordionPanel` (with `AccordionTrigger` inside `AccordionHeader`); `Accordion defaultValue={["a"]}`, `multiple` for several, `collapsible={false}` to forbid closing | 0 | |
| 21 | `CollapsibleContent` | `CollapsiblePanel` | 3 | |
| 22 | `ScrollBar` | `ScrollAreaScrollbar` | 1 | |
| 23 | `SelectLabel` (a group label) / `SelectScrollUpButton` / `SelectScrollDownButton` | `SelectGroupLabel` / `SelectScrollUpArrow` / `SelectScrollDownArrow` | 0 | data-table filters |
| 24 | `SelectContent position="item-aligned"` / `position="popper"` | `alignItemWithTrigger` / no prop | 0 | data-table filters |
| 25 | `AlertDialogAction onClick={f}` | `AlertDialogClose value="confirm" variant="default" action={f}` (a returned Promise keeps the dialog open and the button pending); a destructive one also gets `data-agent-confirm` | 5 | |
| 26 | `AlertDialogCancel` | `AlertDialogClose` (our wrapper's default `variant="outline"` (unconfirmed default)) | 5 | |
| 27 | `AlertDialogOverlay`, `AlertDialogPortal`, `DialogOverlay`, `DialogPortal` | `AlertDialogBackdrop`, `DialogBackdrop`; Portal deleted (`DialogContent` and `AlertDialogContent` already draw their backdrop) | 0 | data-grid-paste-dialog, command |
| 28 | `PopoverAnchor asChild>{el}</PopoverAnchor>` | `anchor={el ref, selector, { x, y } or a getBoundingClientRect() object}` on `PopoverContent`; it closes with reason `anchor-hidden` if the anchor unmounts | 0 | data-grid-cell-variants |
| 29 | `HoverCard openDelay={a} closeDelay={b}` | `HoverCard delay={a} closeDelay={b}` (ui-sdk defaults 600 / 300) | 1 | |
| 30 | `<XTrigger asChild><Button …>label</Button></XTrigger>` (also `PopoverClose`, `BreadcrumbLink`, `AlertDialogDescription`, `Button asChild`) | `<XTrigger render={<Button … />}>label</XTrigger>`; `<Button asChild><a href /></Button>` → `<Button render={<a href />}>`; `AlertDialogDescription asChild><div>` → `render={<div />}` | 21 (28 uses) | 8 data-table and data-grid files |
| 31 | `onOpenChange={(open) => …}` | unchanged; the callback now also gets `details` (`reason`, `source`, `event`, `cancel()`, and `returnValue` on dialogs). A one-argument handler or an atom setter needs no edit | 20 (no edit unless the handler reads `details`) | 6 |
| 32 | `onOpenAutoFocus={(e) => e.preventDefault()}`; `onOpenAutoFocus={(e) => { e.preventDefault(); field.current?.focus() }}` | `initialFocus="none"`; `initialFocus={() => field.current}` (also `"content"`, a selector or an element), on `PopoverContent`/`DialogContent`/`DrawerContent`/`AlertDialogContent` | 2 | data-grid-cell-variants |
| 33 | `onCloseAutoFocus={(e) => { e.preventDefault(); trigger.current?.focus() }}`; `onCloseAutoFocus={giveBack}` | `finalFocus={() => trigger.current}`; `finalFocus="none"`, `"trigger"`, a selector, an element or a function returning one, on the content part; a prop that forwarded `onCloseAutoFocus: (event: Event) => void` (PhoneDrawer) becomes `finalFocus: PopupFocusTarget`-shaped (`() => HTMLElement \| null`) | 4 | data-grid-context-menu, data-grid-cell-variants |
| 34 | `onEscapeKeyDown={(e) => e.preventDefault()}` | `onOpenChange={(open, d) => { if (!open && d.reason === "escape-key") d.cancel() }}` on the root | 0 | data-table, data-grid-cell-variants, use-data-grid |
| 35 | `onPointerDownOutside` / `onInteractOutside` / `onFocusOutside` | the same pattern with `d.reason === "outside-press"` (`"focus-out"` for focus), or `dismissible={false}` + `onDismissAttempt` | 0 | data-grid-cell-variants |
| 36 | `forceMount` | `keepMounted` | 0 | |
| 37 | `avoidCollisions`, `sticky`, `hideWhenDetached` | delete (the popup always flips and shifts, and closes with `anchor-hidden`); `side`, `align`, `sideOffset`, `alignOffset`, `collisionPadding`, `arrowPadding` keep their names | 0 | |
| 38 | `w-(--radix-dropdown-menu-trigger-width)` | `w-(--anchor-width)` | 1 | |
| 39 | `max-h-(--radix-popover-content-available-height)` on `PopoverContent` | `max-h-(--available-height)` (on the content part itself; it does not inherit) | 1 | |
| 40 | `group-data-[state=open]:rotate-90` (a collapsible's chevron) | `group-data-open:rotate-90` | 2 | |
| 41 | `data-[orientation=vertical]:h-4` on `Separator` | unchanged | 1 | |
| 42 | `<TooltipProvider>` / `<TooltipProvider delayDuration={300}>` around a tree, `import { TooltipProvider }` | delete the provider and its import; `delayDuration={n}` other than 0 becomes `delay={n}` on each `Tooltip` inside | 6 (Root and 5 tests) | |
| 43 | `DirectionProvider` | delete; `useDirection()` stays (our plain function) | 0 | the 8 kit files that call `useDirection` keep the import |
| 44 | `import { toast } from "sonner"` (consumer source and tests) | `import { toast } from "@inventory/ui/components/toast"` | 18 (16 source, 2 tests) | `data-grid/use-data-grid.ts`, `data-grid-context-menu.tsx`, `data-grid-cell-variants.tsx` |
| 45 | `import { toast } from "sonner"` in `packages/client/src/Toast.browser.ts` | `import { toast } from "@ui-sdk/react/toast"` | 1 | |
| 46 | `action: { label, onClick }`; `{ readonly label: string; readonly onClick: () => void }` types (`reloadAction`, `ToastOptions.action`, Optimistic's undo action) | `action: { label, onAction }`; `{ readonly label: string; readonly onAction: () => void }` | 11 (6 source, 5 tests) | |
| 47 | `cancel: { label, onClick }` | `cancel: { label, onCancel }` | 0 | |
| 48 | sonner `ExternalToast` type | `ToastOptions` from `@inventory/ui/components/toast` (kit: from `@ui-sdk/react/toast`) | 0 | data-grid-cell-variants |
| 49 | toast option `style: { whiteSpace: "pre-line" }` | delete; `toast.tsx`'s `ToastDescription` keeps line breaks (gaps item 20) | 1 (+ `Reference.test.ts`) | |
| 50 | `toast.getHistory()` (doc examples) | `toast.toasts()`: newest first, only toasts still showing (`toast.toasts()[0]` replaces `.at(-1)`) | 1 | |
| 51 | toast id typed `number \| string`, mocks returning `0` | `string`; mocks return `"1"` | 1 source (`ReviewRegion.runtime.ts`'s `toasts` atom) + the mocks | |
| 52 | `<Toaster position="top-center" offset={64} richColors closeButton />` from `components/sonner` | `<Toaster />` from `components/toast` (done by the spike in `Root.component.tsx`) | 1 (done) | |
| 53 | `vi.mock("sonner", () => ({ toast: … }))` | consumer packages: `vi.mock("@inventory/ui/components/toast", () => ({ toast: Object.assign(vi.fn(() => "1"), { success: vi.fn(() => "1"), info: vi.fn(() => "1"), warning: vi.fn(() => "1"), error: vi.fn(() => "1"), loading: vi.fn(() => "1"), promise: vi.fn(() => "1"), update: vi.fn(() => true), dismiss: vi.fn() }), Toaster: () => null }))` keeping each test's own recorder; `packages/client` tests mock `@ui-sdk/react/toast` the same way. `toast.md` has no testing note; a test that wants a real queue instead calls `stubTopLayer` (`ui/test/support/TopLayer.twin.ts`) and reads `toast.toasts()`. `apps/inventory/test/web/support/sonner.ts` becomes `support/toast.ts` (its importer `refusals.test.ts` follows) | 21 tests + 2 doc comments (`ReviewGrid.runtime.ts:234,263`, `RegionTable.runtime.ts:135,164`) | |
| 54 | cmdk `<CommandItem onSelect={(value) => …}>` | `<CommandItem value="x" onSelect={(event) => …}>` (one argument, the event; `event.preventDefault()` skips `onAction`) or `onAction={(value, details) => …}` on `Command` | 0 | faceted, data-grid-cell-variants, command |
| 55 | cmdk `shouldFilter={false}` / `filter` / `CommandGroup heading="…"` | `filter={false}` / `filter` (`"fuzzy"`, `"contains"`, `"startsWith"` or a function) on `Command`, `keywords` on items / `<CommandGroup><CommandGroupLabel>…</CommandGroupLabel>` | 0 | faceted, data-grid-cell-variants |
| 56 | react-day-picker `<Calendar mode="single" selected={date} onSelect={(d?: Date) => …}>`; `mode="range" selected={{ from, to }}` | `<Calendar value={isoDayOf(date)} onValueChange={(iso, details) => … dateOfIsoDay(iso) …}>` with `iso: string \| null`; `mode="range" value={[start, end]}` (ISO strings) or `null`; `captionLayout="dropdown"` → `CalendarMonthSelect` + `CalendarYearSelect` | 0 | data-table-date-filter, data-table-filter-menu, data-grid-cell-variants |
| 57 | `onCheckedChange={(checked) => …}` (Checkbox, Switch) | unchanged; gets `(checked, details)`; Checkbox's `checked` is `boolean \| "indeterminate"` | 6 (no edit) | |
| 58 | `onValueChange` on Slider (`number[]`) | `number \| number[]`, one `SliderThumb index={i}` per value with its own `aria-label` | 0 | data-table-slider-filter |
| 59 | `import { Slot } from "radix-ui"` + `<Slot.Root …>{props.trigger}</Slot.Root>` (`packages/review/src/Row/Overlay.component.tsx`) | needs the orchestrator's ruling (gaps item 21) | 1 | |
| 60 | `Progress value={n}` | unchanged | 2 (no edit) | |

## Selectors the tests and QA gates use

| File:line | Selector or assertion today | New value |
| --- | --- | --- |
| `apps/inventory/cli/src/commands/Journey/GridKeys.command.ts:102,143` | `[data-slot="data-grid-cell"]` | unchanged (our markup) |
| `packages/foundation/browser/browser/src/Dom.browser.ts:61` | `[data-slot="scroll-area-viewport"]` | unchanged (`ScrollAreaViewport` writes `scroll-area-viewport`, confirmed) |
| `packages/review/src/Grid/ReviewGrid.runtime.ts:581` | `[data-slot="sticky-table-frame"]` | unchanged (ours) |
| `packages/review/src/Region/RegionTable.runtime.ts:379` | `[data-slot="sticky-table-frame"]` | unchanged (ours) |
| `packages/review/test/Region/ReviewToolbar.test.ts:33,42` | counts of `data-slot="separator"` (2, 1) | unchanged value (`Separator` writes `separator`). Every ui-sdk `Separator` now writes `separator`, including what was `button-group-separator`, `item-separator` and `sidebar-separator` (rule 4), so a count changes if one of those renders in the toolbar |
| `packages/review/test/Region/ReviewToolbar.test.ts:41`, `ReviewRegion.render.test.ts:81,92`, `packages/catalog/web/test/Upload/UploadStepSkeleton.test.ts:9`, `packages/foundation/ui-system/ui/test/PageHeader.test.ts:40,53,59,67,68,137,143,146,147` | `data-slot="skeleton"` (PageHeader.test with Skeleton's full class string) | unchanged while `skeleton.tsx` stays plain markup with today's classes |
| `packages/foundation/ui-system/ui/test/PageHeader.test.ts:133-158` | `data-slot="page-header*"`, `views`, `views-skeleton`, `role="group"` | unchanged (house pieces) |
| `packages/foundation/ui-system/form/test/FormHook.test.ts:417` | `data-slot="field-error"` | unchanged value; ui-sdk's `FieldError` renders only while the field shows a problem, so the form's server error needs `FieldError match` or `Field invalid` (gaps item 18) |
| `packages/foundation/ui-system/form/test/FormHook.test.ts:421` | `data-slot="alert-title"` | unchanged (ours) |
| `packages/foundation/ui-system/form/test/FormHook.test.ts:303,313` | `aria-checked="true"` / `"false"` from `Switch` | unchanged: `Switch` "renders a button with the `switch` role, and a hidden native checkbox" (`switch.md`); confirm `aria-checked` in the server markup |
| `packages/foundation/ui-system/form/test/FormHook.test.ts:227,233,275,276` | `<option value="US">United States</option>`, `selected=""` from `NativeSelect` | no `<option>` any more: read the trigger's `data-slot="select-value"` text (with `items` on `Select` it shows the label in server markup) and the hidden native input's value (unconfirmed markup) |
| `packages/foundation/ui-system/form/test/FormHook.test.ts:255` | `vi.spyOn(NativeSelect, "NativeSelect")` then `onChange({ target: { value: "CA" } })` | `vi.spyOn(Select, "Select")` (from `@inventory/ui/components/select`) then `onValueChange("CA", details)` |
| `packages/access/web/test/People/People.test.ts:290-297,318` | `samRole.type` is `NativeSelect`; props `{ "aria-label", disabled, value }`; option labels read from `renderToStaticMarkup(samRole)` | `Select`; `aria-label` is on `SelectTrigger`, so assert `value`/`disabled` on `Select` and the label text from its `items` prop (closed list items are not in server markup) |
| `.claude/agents/qa.md:56` | `button[data-variant=default]` … `!b.closest("[aria-hidden=true],[data-aria-hidden=true],[inert]")` | `button[data-variant=default]` unchanged (the wrapper writes it); drop `[data-aria-hidden=true]` (Radix's hide-others marker): ui-sdk makes the page behind a modal inert (`[inert]`, confirm in DOM) |
| `.claude/agents/qa.md:58` | excludes `[role=dialog],[role=alertdialog],[role=tooltip]` | unchanged: dialog, drawer and popover content follow the dialog pattern, alert dialog has `alertdialog`, tooltip content has `tooltip` and is in the page from the start, hidden (`checkVisibility` drops it) |
| `.claude/agents/qa.md:60` | `t.closest("[role=region]")` | unchanged; note the toast region becomes a landmark named "Notifications" while it holds toasts, so only a page-wide `[role=region]` query would change |
| `.claude/agents/qa.md:62` | `[data-slot=sticky-table-frame],[data-slot=table-container]` | unchanged (ours) |
| `docs/standards/review-screen.md:18` | `[data-slot="button"][data-variant="default"]` | unchanged (`Button` writes `button`; a trigger rendered as `render={<Button />}` keeps `button`, gaps item 23) |
| `docs/patterns.md:255` | `[&>[data-slot=table-container]]` | unchanged (ours) |
| `docs/qa/QA.md:517` (a dated QA log line, not a gate) | stepper `data-state=completed` | history is not rewritten; a new pass reads `data-status=completed` (our own attribute rule) |
| `packages/tooling/tool/app-map/targets/inventory*.json` (`[data-slot]` pattern, `nameFrom: data-slot`), `app-map/src/Components.rules.ts`, `app-map/test/Components.test.ts` | any `[data-slot]`, component named by its slot | pattern unchanged; component names follow the new slots (`menu-content`, `drawer-content`, …), so a stored map's names change on the next capture |
| `packages/review/test/{Grid/GridRow,Region/ReviewImport,Region/ReviewRegion.render,Row/CellValue}.test.ts`, `packages/catalog/web/test/Review/StartedBeforeUpdate.test.ts` | wrap the tree in `TooltipProvider` | delete the wrapper; tooltip content now renders (hidden) in server markup, so a `not.toContain(text)` on tooltip words can flip (gaps item 17) |

No test asserts on `data-state`, `data-side`, `aria-expanded`, `aria-pressed` or a Radix string (report 03, section 3,
re-checked), and there is no `getByRole` of a popup in `apps` or `packages` tests (the only `getByRole` calls are in
`apps/docs` and `app-map` Playwright tests, on headings, links and buttons of other pages).

## Known ui-sdk gaps

Report 02, section 5, plus what this read found. One line each, with the workaround the contract chooses.

1. ui-sdk's `SelectLabel` names the whole select; a group label is `SelectGroupLabel`; inside a `Field` use `FieldLabel`.
2. Select opens as a popup by default; our `SelectContent` passes `alignItemWithTrigger` by default to keep today's
   item-aligned look (it falls back on touch or without room); the faceted filter passes `false`.
3. cmdk `onSelect(value)` becomes `CommandItem value` + `onSelect(event)` or `Command onAction(value, details)`
   (report 02 wrote `onSelect(event, details)`; the docs give one argument); sonner `action.onClick` becomes `onAction`.
4. Menu "stay open" is `closeOnSelect={false}`; `event.preventDefault()` in `onSelect` also works but skips `onAction`.
5. Tooltip default delay is 600 ms: our wrapper sets 0 (ruling 3); hover card defaults 600/300, which CutText overrides with its own.
6. `data-slot` belongs to the part: never pass one to a ui-sdk part; markers move to `data-name` (rule 4).
7. Accordion and ToggleGroup values are always arrays; Select, Tabs and RadioGroup give `null`, not `""`.
8. Calendar values are ISO date strings: convert at the boundary with `isoDayOf` / `dateOfIsoDay` (L6, `Dates.rules.ts`).
9. Popups sit in the top layer but stay DOM children: `space-y-*`, `divide-y` and `*:` on a parent also match open
   content (write `& > :not([popover])` or use `container`); clicks inside bubble to a clickable row (stop propagation
   or keep popups out of rows); a dialog with a form inside another form uses `container`.
10. Our `createPortal` pieces (tour spotlight, action bar, sortable overlay) sit under a modal and turn inert: where one
    must sit above, wrap it per `popups.md` "Overlays From Other Packages" with `bindPersistentLayer`, called from a
    ref callback or an atom mount, never `useEffect`.
11. Menu, Select, Combobox and Date Picker content keep the browser's popover border, padding and background: keep our
    `border`, `p-1` and `bg-popover` classes on them.
12. A trigger's own `onClick` does not run when an agent or controller opens a popup: popup content comes from state or
    `payload`, never from the trigger's click handler.
13. `minLength` does not stop an agent-set value: validate with `pattern` or our own rules.
14. `className`/`style` may be functions of state: wrappers type them `string` / object (rule 5).
15. ui-sdk reads `side` on the `Drawer` root (default `"bottom"`), and `drawer-content` writes `data-side`; rule 11 keeps
    `side` as a `DrawerContent` variant, which the content cannot pass up. Workaround until the orchestrator rules:
    consumers write `side` on `Drawer`, and `DrawerContent` styles each edge from `side-*:` on its own `data-side`.
16. The acceptance's `rg 'data-\[side='` forbids Tailwind's natural spelling of ui-sdk's valued `data-side`: L0 adds
    `@custom-variant side-top|right|bottom|left` to `theme.css`; ancestor reads use `group-[[data-side=X]]/<name>:`
    (or the orchestrator narrows the acceptance line).
17. Tooltip content is in the page from the start, hidden, so server-rendered markup now holds tooltip text: tests that
    assert a word is absent check the visible part only.
18. `FieldError` shows only while its field has a problem (`match` decides): our `FieldError` passes `match` when given
    children (a server error), so `data-slot="field-error"` still renders.
19. A closed Select's items are not in the page: every Select passes its choices as `items` on the root so the trigger
    shows the label before the list opens; tests read labels from `items`, or render with `keepMounted` (unconfirmed
    that `keepMounted` renders in server markup).
20. ui-sdk's toast has no `style` option, no `getHistory`, no `richColors`/`closeButton`/`position`/`offset` props and
    no `ToastProgress` part (report 02 listed one): L5b adds `whitespace-pre-line` to `toast.tsx`'s `ToastDescription`
    so a `\n` in a description breaks the line; history reads `toast.toasts()`; ids are strings.
21. `packages/review/src/Row/Overlay.component.tsx` uses Radix `Slot` to make the narrow layout's trigger open a lazy
    drawer, and consumers may not import `@ui-sdk/*` (rule 7). Proposed: allow `renderElement` from
    `@ui-sdk/react/primitive` there as a second named exception (L0 adds `@ui-sdk/react` to `packages/review`), or
    re-shape it as a `DrawerTrigger` outside the drawer with a `controller`; needs the orchestrator's ruling.
22. `ui/src/Theme.hook.ts` existed only to feed sonner's `theme` prop; nothing imports it now. C5 deletes it (the
    toast follows `.dark` through our tokens).
23. A trigger rendered through `render={<Button />}` carries Button's `data-slot="button"`, since that part keeps its own
    slot; the trigger's slot (`dialog-trigger`, `menu-trigger`) is then not in the DOM (confirm in DOM). The
    filled-button gates are unaffected; a selector that wants the trigger uses its role or `aria-haspopup`.
24. A modal marks the rest of the page inert rather than writing Radix's `data-aria-hidden`: the QA gate drops that
    selector (confirm the `inert` attribute in the DOM).
25. `MenuGroupLabel` labels a `MenuGroup`: a menu header that labels no group gets a `MenuGroup` around the items under it.
26. A Select's placeholder is `placeholder` on `Select`, not on `SelectValue`; `aria-label`, `id` and `ref` go on
    `SelectTrigger`, the focusable part.
27. `--available-height` and `--available-width` do not inherit: read them on the content part or copy them to an
    inheriting variable.
28. `TooltipTrigger` writes no state attributes: a style that depended on the tooltip trigger's open state moves to the
    trigger's other owner (often a menu or popover trigger) or is dropped.
29. vaul's `autoFocus` and the snap behaviour change on phones: the drawer focuses its content on open and adds swipe to
    close; the review's phone drawer is checked on a 390-wide screen in the QA pass.
30. The popup prop and state types (`PopupTriggerProps`, `PopupContentProps`, `PopupContentState`) are `@experimental`
    in beta.24: wrappers take them from `React.ComponentProps<typeof XPart>`, never by name, so a later beta's change
    breaks the type-check, not a hand-copied type.

## The kit

One subsection per kit file today, by lane, in the three sections that follow. The lane named owns the file.

## The kit, lanes L1, L2 and L3

Rows for the 24 files of lanes L1 (overlays), L2 (menus and pickers) and L3 (choice controls) in
`packages/foundation/ui-system/ui/src/components/`. The package is `@ui-sdk/react` 0.1.0-beta.24. Part names, props and
slots come from its docs (`node_modules/@ui-sdk/react/docs/components/*.md`), the core type declarations
(`node_modules/@ui-sdk/core/dist/*.d.ts`) and `@ui-sdk/core/dist/web.css`. A name I could not confirm in any of these is
marked "(unconfirmed)". A slot that comes only from the naming rule is marked "(rule, confirm in DOM)".

### How lanes L1 to L3 read the rules

These are the orchestrator's decisions. Every subsection below follows them, and states only where a file departs from
or adds to them.

**File renames.**

| Today | After |
| --- | --- |
| `dropdown-menu.tsx`, `context-menu.tsx` | `menu.tsx` |
| `sheet.tsx`, `drawer.tsx` | `drawer.tsx` |
| `sonner.tsx` | `toast.tsx` |
| `radio-group.tsx` | `radio.tsx` |
| `input-otp.tsx` | `otp-input.tsx` |
| `native-select.tsx` | deleted; its users move to `select.tsx` |
| `toggle-group.tsx` | merged into `toggle.tsx` |

The `exports` map key in `packages/foundation/ui-system/ui/package.json` follows the file. Only LZ changes it.

**Export names follow the ui-sdk parts**, for example `MenuItem`, `TabsTab`/`TabsPanel`, `AccordionPanel`,
`CollapsiblePanel`, `Radio`, `DrawerContent` and `SelectGroupLabel`. No old name is exported as an alias.

**Our own markup parts keep their names and `data-slot`**: `DialogHeader`, `DialogFooter`, `PopoverHeader`,
`AlertDialogMedia`, `DrawerHeader`, `DrawerFooter`, `CommandDialog` and the like. Our variant props stay: `variant`,
`size`, `inset`, `showCloseButton`, `closeLabel`, `captionLayout`, `buttonVariant`.

**`data-slot`.** The ui-sdk part writes its own slot, and that slot wins. We never pass `data-slot` to a ui-sdk part.
Markup parts write their own slot as today. Where no doc states a part's slot, the row writes the rule
`<component>-<part>` and marks it "(rule, confirm in DOM)". A consumer that passes `data-slot` to a ui-sdk part loses it
(the sidebar does this today; see `drawer.tsx`).

**Wrapper types.** `className` is typed `string` and `style` an object. ui-sdk accepts a function for both, and we do not
pass that through. `render` passes through. The reference type is:

```ts
type Props = Omit<React.ComponentProps<typeof XPart>, "className"> & { readonly className?: string }
```

Variant props are added with `VariantProps<typeof xVariants>`, as in the spike's `button.tsx`.

**`asChild` is gone.** `render` replaces it: `render={<Button variant="outline" />}`. A markup-only component that has to
offer `render` uses `renderElement` from `@ui-sdk/react/primitive`.

**Imports.** Consumers import only from `@inventory/ui/components/*`. The one exception is
`packages/client/src/Toast.browser.ts`, which imports `toast` from `@ui-sdk/react/toast`. Its action is
`{ label, onAction }`.

**Toasts.** `toast.tsx` exports `Toaster` and re-exports `toast`. An action is `action: { label, onAction }` and a cancel
is `cancel: { label, onCancel }`. A test that mocks `sonner` mocks `@ui-sdk/react/toast` instead.

**Tooltip.** There is no `TooltipProvider`. `Tooltip` defaults `delay={0}` (ruling 3), as the earlier provider did
decision. A place that has its own `TooltipProvider delayDuration={n}` passes `delay={n}` on each `Tooltip` inside it.

**Direction.** `direction.tsx` keeps only our own `useDirection()`. It has no provider.

**Sheet.** `side` and the edge look stay; the drawer adds swipe. ui-sdk puts `side` on the root `Drawer`, not on
`DrawerContent` (see `drawer.tsx` for how the variant is kept).

**Sortable** is a primitive on `createReorder`. It is not in these lanes.

**Calendar** is built on `@ui-sdk/react/calendar` with ISO date strings. The helpers `isoDayOf(date)` and
`dateOfIsoDay(iso)` go in `packages/foundation/ui-system/ui/src/Dates.rules.ts`, owned by L6.

**Faceted** is built on Select `multiple`. The reason is in the `faceted.tsx` row.

**Animation.** `animate-in`/`animate-out` and `fade-in-0`/`zoom-in-95`/`slide-in-from-*` become a `transition-*` with
the start state on `data-starting-style:` and the end state on `data-ending-style:`, for example
`transition-[opacity,scale] duration-150 data-starting-style:opacity-0 data-starting-style:scale-95 data-ending-style:opacity-0 data-ending-style:scale-95 motion-reduce:transition-none`.
Accordion and collapsible use the `--*-panel-height` variables (not in these lanes).

**Spike files.** `button.tsx`, `dialog.tsx` and `toast.tsx` are already rewritten. Their rows describe them as they are
now.

**Selectors that change everywhere** (from report 02, section 1.3). The acceptance search
`rg 'asChild|data-\[state=|--radix-|data-\[side='` must print nothing, so each of these goes:

| Today | After |
| --- | --- |
| `data-[state=open]:` / `data-[state=closed]:` | `data-open:` / `data-closed:` |
| `data-[state=checked]:` / `data-[state=unchecked]:` | `data-checked:` / `data-unchecked:` |
| `data-[state=indeterminate]:` | `data-indeterminate:` |
| `data-[state=on]:` | `data-pressed:` |
| `data-[state=active]:` | `data-selected:` |
| `data-[highlighted]:`, `focus:bg-accent` on items | `data-highlighted:` |
| `data-[disabled]:` | `data-disabled:` |
| `data-[placeholder]:` | `data-placeholder:` |
| `data-[side=bottom]:…` | a `side-bottom:` variant (proposal below) |
| `origin-(--radix-*-content-transform-origin)` | `origin-(--transform-origin)` |
| `--radix-*-trigger-width` | `--anchor-width` |
| `--radix-*-content-available-height` | `--available-height` |
| `--radix-navigation-menu-viewport-width/height` | `--viewport-width` / `--viewport-height` |
| `z-50` on popup content | removed: content opens in the browser's top layer |

**Proposal for `data-side`.** `data-[side=` is in the acceptance search, but popups still write `data-side` with a value.
I propose four custom variants in the kit's CSS (the spike's `layer.css` or `theme.css`, whichever LZ owns):
`@custom-variant side-top (&[data-side="top"]);` and the same for `right`, `bottom` and `left`. Rows below write
`side-bottom:` and so on. This needs the orchestrator's yes (unconfirmed). Without it, the only spelling that passes the
search is the arbitrary variant `[&[data-side=bottom]]:`.

**Popups in general.**

- No Portal, Positioner or Overlay part exists. Content opens in the top layer. `XBackdrop` replaces an Overlay.
- The ui-sdk layer strips the browser's popover box (border, padding, background) from Popover, Dialog, Drawer, Tooltip
  and Hover Card content. Our classes give the box back. Menu, Select, Combobox and Date Picker content keep the
  browser's box, so our classes override it.
- Positioning props move to the content part: `side`, `align`, `sideOffset`, `alignOffset`, `collisionPadding`,
  `arrowPadding`, `anchor`, `container`.
- `initialFocus` replaces `onOpenAutoFocus`; `finalFocus` replaces `onCloseAutoFocus`; `keepMounted` replaces
  `forceMount`. `avoidCollisions`, `sticky` and `hideWhenDetached` are deleted.
- `onEscapeKeyDown` becomes `onOpenChange((open, details) => { if (!open && details.reason === "escape-key") details.cancel() })`.
  `onInteractOutside`/`onPointerDownOutside` become the same check on the outside-press reason, or `dismissible={false}`.
- Every change callback takes `(value, details)`. `details` has `reason`, `source`, `event` and `cancel()`. A handler
  written for one argument still type-checks; one that reads a Radix event from the first argument does not.

**Gotchas that apply to every row.**

- **`null`:** Select, Radio and Navigation Menu report `null` when nothing is chosen. Code that read `""` reads `null`.
- **Arrays:** Toggle Group values are always arrays. A multiple Select or Combobox value is an array.
- **ISO strings:** Calendar values are `"2026-12-09"`; months are `"2026-12"`.
- **`onSelect` on `MenuItem` and `CommandItem`** is `(event: Event) => unknown`, one argument (core d.ts). Report 02 says
  `(event, details)`, which is wrong. `event.preventDefault()` keeps the menu open and skips `onAction`.
- **Tests** that find Radix markup (`role="checkbox"` on a `button`, `data-state`, `[data-radix-*]`) need new queries.
  The ui-sdk parts render native elements where they can (unconfirmed per part; noted below).

---

### L1 overlays

#### dialog.tsx → dialog.tsx (L1)

Spike file, already rewritten. Described as it is now.

**Builds on:** `@ui-sdk/react/dialog`.

| Export | Wraps | Props that change | `data-slot` |
| --- | --- | --- | --- |
| `Dialog` | `Dialog` (pass-through) | `open`, `defaultOpen`, `onOpenChange(open, details)`, `modal`, `dismissible`, `onDismissAttempt`, `presentation` | none (root renders no element) (unconfirmed) |
| `DialogTrigger` | `DialogTrigger` (pass-through) | `render` replaces `asChild` | `dialog-trigger` |
| `DialogClose` | `DialogClose` (pass-through) | `render` replaces `asChild`; `value` | `dialog-close` |
| `DialogBackdrop` | `DialogBackdrop` | new export; replaces `DialogOverlay` | `dialog-backdrop` |
| `DialogContent` | `DialogContent`, renders `DialogBackdrop` first | ours kept: `showCloseButton` (default `true`). ui-sdk: `initialFocus`, `finalFocus`, `keepMounted` | `dialog-content` |
| `DialogHeader` | markup `div` | none | `dialog-header` |
| `DialogFooter` | markup `div` | ours kept: `showCloseButton` (default `false`); when true it renders `<DialogClose render={<Button variant="outline" />}>Close</DialogClose>` | `dialog-footer` |
| `DialogTitle` | `DialogTitle` | `className` is `string` | `dialog-title` |
| `DialogDescription` | `DialogDescription` | `className` is `string` | `dialog-description` |

**Removed:** `DialogPortal` (no replacement: content is in the top layer); `DialogOverlay` → `DialogBackdrop`, rendered by
`DialogContent`.

**Classes that change (done in the spike):** the backdrop is
`fixed inset-0 bg-black/50 transition-opacity duration-200 data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none`.
The content is `grid w-full max-w-[calc(100%-2rem)] gap-4 rounded-lg border bg-popover p-6 … transition-[opacity,scale] duration-200 data-starting-style:scale-95 data-ending-style:scale-95 … sm:max-w-lg`.
The fixed `top-[50%] left-[50%] translate-*` centring is gone; the top layer centres the dialog.

**Gotchas:**

- Focus: `onOpenAutoFocus={e => e.preventDefault()}` becomes `initialFocus={false}` or a ref (unconfirmed which form
  ui-sdk takes for "none"). `onCloseAutoFocus` becomes `finalFocus`.
- Content children are React nodes (fixed in commit 725dff616f).
- `CommandDialog` builds on this file; see `command.tsx`.

#### alert-dialog.tsx → alert-dialog.tsx (L1)

**Builds on:** `@ui-sdk/react/alert-dialog`.

| Export | Wraps | Props that change | `data-slot` |
| --- | --- | --- | --- |
| `AlertDialog` | `AlertDialog` | `open`, `defaultOpen`, `onOpenChange(open, details)` (`details.returnValue` is the pressed Close's `value`), `onOpenChangeComplete`, `dismissible`, `onDismissAttempt`, `pendingAnnouncement`, `controller` | none (unconfirmed) |
| `AlertDialogTrigger` | `AlertDialogTrigger` | `render` replaces `asChild` | `alert-dialog-trigger` |
| `AlertDialogBackdrop` | `AlertDialogBackdrop` | new export; replaces `AlertDialogOverlay` | `alert-dialog-backdrop` |
| `AlertDialogContent` | `AlertDialogContent`, renders `AlertDialogBackdrop` first | ours kept: `size` (`"default"` \| `"sm"`, writes `data-size`, keeps `group/alert-dialog-content`). ui-sdk: `initialFocus`, `finalFocus`, `keepMounted` | `alert-dialog-content` |
| `AlertDialogHeader` | markup `div` | none | `alert-dialog-header` |
| `AlertDialogFooter` | markup `div` | none | `alert-dialog-footer` |
| `AlertDialogMedia` | markup `div` | none | `alert-dialog-media` |
| `AlertDialogTitle` | `AlertDialogTitle` | `className` is `string` | `alert-dialog-title` |
| `AlertDialogDescription` | `AlertDialogDescription` | `className` is `string` | `alert-dialog-description` |
| `AlertDialogClose` | `AlertDialogClose` with `render={<Button variant={variant} size={size} />}` | new export. ui-sdk: `value`, `action` (an async function; the dialog stays open with `data-pending` until it settles). Ours: `variant` and `size` from `buttonVariants`; `variant` defaults to `"default"` when `value="confirm"`, otherwise `"outline"` | `alert-dialog-close` (unconfirmed: with `render={<Button/>}` the Button may write `button` instead) |

**Removed:**

- `AlertDialogPortal`: no replacement.
- `AlertDialogOverlay` → `AlertDialogBackdrop`, rendered by `AlertDialogContent`.
- `AlertDialogAction` → `<AlertDialogClose value="confirm" variant="default">`. An action that runs async work passes it
  as `action`, so the dialog shows pending and closes when it settles.
- `AlertDialogCancel` → `<AlertDialogClose value="cancel">` (outline by default).

**Classes that change:** the overlay's `data-[state=open]:animate-in data-[state=closed]:fade-out-0 …` becomes the
backdrop transition from `dialog.tsx`. The content's `data-[state=open]:zoom-in-95 …` becomes
`transition-[opacity,scale] data-starting-style:opacity-0 data-starting-style:scale-95 data-ending-style:opacity-0 data-ending-style:scale-95`.
The fixed `top-[50%] left-[50%] translate-x-[-50%] translate-y-[-50%]` goes. `group-data-[size=sm]/alert-dialog-content:`
selectors stay; they read our own `data-size`.

**Gotchas:**

- Focus: an alert dialog moves focus to its first Close part when it opens. Today Radix focuses Cancel. Put Cancel
  first in the footer, or pass `initialFocus` with a ref to it, to keep the safe choice under the keyboard.
- It is always modal and never closes on an outside press. `onEscapeKeyDown` handlers become the `onOpenChange` check
  in the rules.
- `createConfirm` and `confirm` exist in ui-sdk. We do not export them in this step (unconfirmed whether a later step
  wants them).
- A destructive action keeps its `data-agent-confirm` marker on the `AlertDialogClose`.

#### sheet.tsx → drawer.tsx (L1)

`sheet.tsx` is deleted. Its parts become the `Drawer*` parts of `drawer.tsx`. One table for both files is under
`drawer.tsx`; this subsection lists what each `Sheet*` export becomes.

**Builds on:** `@ui-sdk/react/drawer`.

| Export today | Export after | Notes |
| --- | --- | --- |
| `Sheet` | `Drawer` | `side` moves here (ui-sdk root prop). Our `Drawer` defaults `side` to `"right"` so sheet users keep their edge (proposal; see below). |
| `SheetTrigger` | `DrawerTrigger` | `render` replaces `asChild`. |
| `SheetClose` | `DrawerClose` | `render` replaces `asChild`. |
| `SheetContent` | `DrawerContent` | `side` is no longer a content prop. Ours kept: `showCloseButton`, `closeLabel` (default `"Close"`). |
| `SheetHeader` | `DrawerHeader` | markup. |
| `SheetFooter` | `DrawerFooter` | markup. |
| `SheetTitle` | `DrawerTitle` | |
| `SheetDescription` | `DrawerDescription` | |

**Removed:** every `Sheet*` name, each replaced as above. The internal `SheetPortal` and `SheetOverlay` go; the backdrop
is `DrawerBackdrop`.

**Classes that change:** `data-[side=right]:…` style edge classes on the content become `side-right:` classes (see the
rules' proposal). `data-[state=open]:slide-in-from-right` and friends go: the drawer owns `translate` and animates it
itself.

**Gotchas:**

- Swipe to close is new. `onOpenChange` reports `details.reason === "swipe"`.
- Consumers: `packages/foundation/ui-system/ui/src/components/sidebar.tsx` (mobile sidebar), review's
  `ReviewFlagExplanation` (`closeLabel`), `ActivityPanel` (`onCloseAutoFocus` → `finalFocus`).

#### drawer.tsx → drawer.tsx (L1)

Today `drawer.tsx` is built on vaul. After the move it is built on ui-sdk and also holds the sheet.

**Builds on:** `@ui-sdk/react/drawer`.

| Export | Wraps | Props that change | `data-slot` |
| --- | --- | --- | --- |
| `Drawer` | `Drawer` | `side` (`"top"` \| `"right"` \| `"bottom"` \| `"left"`; ui-sdk default `"bottom"`, ours `"right"`: proposal), `snapPoints`, `snapPoint`, `defaultSnapPoint`, `onSnapPointChange`, `modal`, `modalAbove`, `closeOnOutsidePress`, `dismissible`, `driver`, `expandOnScroll`, `preventEdgeSwipe`, `onOpenChange(open, details)`. vaul's `direction` → `side`; `shouldScaleBackground` and `setBackgroundColorOnScale` are removed | none (unconfirmed) |
| `DrawerTrigger` | `DrawerTrigger` | `render` replaces `asChild` | `drawer-trigger` |
| `DrawerClose` | `DrawerClose` | `render` replaces `asChild`; `value`, `action` | `drawer-close` |
| `DrawerBackdrop` | `DrawerBackdrop` | replaces `DrawerOverlay`. Give it a colour only: the drawer sets its opacity from `--drawer-dim` | `drawer-backdrop` |
| `DrawerContent` | `DrawerContent`, renders `DrawerBackdrop` first | ours kept: `showCloseButton` (default `true` for sheet parity; vaul's drawer had none, so bottom drawers pass `false`), `closeLabel`. ui-sdk: `initialFocus`, `finalFocus`, `keepMounted` | `drawer-content` |
| `DrawerHandle` | `DrawerHandle` | new export; replaces the handle `div` vaul's content drew. It is a `button` and needs an `aria-label` (we default it to "Resize" (unconfirmed wording)) | `drawer-handle` |
| `DrawerHeader` | markup `div` | none | `drawer-header` |
| `DrawerFooter` | markup `div` | none | `drawer-footer` |
| `DrawerTitle` | `DrawerTitle` (renders `h2`) | `className` is `string` | `drawer-title` |
| `DrawerDescription` | `DrawerDescription` (renders `p`) | `className` is `string` | `drawer-description` |

**Removed:**

- `DrawerPortal`: no replacement.
- `DrawerOverlay` → `DrawerBackdrop`, rendered by `DrawerContent`.
- The built-in handle `div` → `DrawerHandle`, rendered by `DrawerContent` when `side` is `"bottom"` or `"top"`
  (proposal).

**Classes that change:**

- `data-[vaul-drawer-direction=bottom]:…` and the other three become `side-bottom:` and so on. `data-side` is on the
  content and resolves to a physical side.
- The edge look moves from `SheetContent`'s `side` switch to classes on `DrawerContent`, for example
  `side-right:inset-y-0 side-right:right-0 side-right:h-full side-right:w-3/4 side-right:border-l side-right:sm:max-w-sm`.
- Remove every translate and slide animation. The drawer positions the content inside a full-screen viewport
  (`drawer-viewport` slot) and owns `translate`. A size or opacity effect can read `--drawer-progress`.
- New attributes to style: `data-dragging` (turn transitions off while dragging), `data-snap-point`, `data-expanded`.
  New variables: `--drawer-progress`, `--drawer-dim`, `--drawer-expand`, `--drawer-stack`.

**Conflict with the orchestrator's wording.** The rules say "`side` and the edge look stay as `DrawerContent`
variants". ui-sdk's `side` is a root prop and `DrawerContent` does not take one. I keep `side` on `Drawer` and the edge
look as `side-*:` classes on `DrawerContent`, read from `data-side`. A `side` prop on `DrawerContent` would have to be
passed up to the root by context, which is a second source for one fact. This is my reading, not a decision.

**Gotchas:**

- Focus: `ActivityPanel` and `PhoneDrawer` pass `onCloseAutoFocus`, which becomes `finalFocus`. `PhoneDrawer` passes
  `autoFocus`, which becomes `initialFocus` (unconfirmed form).
- `sidebar.tsx` passes `data-slot="sidebar"` and `[&>button]:hidden` to the sheet content. The slot is dropped (the
  part's own `drawer-content` wins). Selectors that look for `[data-slot=sidebar]` on the mobile sheet must look for
  `[data-sidebar=sidebar]` or the sidebar's own attribute instead (unconfirmed which the sidebar already writes).
  `[&>button]:hidden` hides the close button; pass `showCloseButton={false}` instead.
- Default side: picking `"right"` for every `Drawer` keeps the sheet users unchanged and changes vaul users (who wanted
  bottom). There are no vaul `Drawer` consumers in the app today outside the kit (unconfirmed; `rg "components/drawer"`
  before the move).

#### popover.tsx → popover.tsx (L1)

**Builds on:** `@ui-sdk/react/popover`.

| Export | Wraps | Props that change | `data-slot` |
| --- | --- | --- | --- |
| `Popover` | `Popover` | `open`, `defaultOpen`, `onOpenChange(open, details)`, `modal` (`false` default \| `true` \| `"trap-focus"`), `openOnHover`, `delay`, `closeDelay`, `presentation`, `dismissible`, `controller` | none (unconfirmed) |
| `PopoverTrigger` | `PopoverTrigger` | `render` replaces `asChild` | `popover-trigger` |
| `PopoverContent` | `PopoverContent` | positioning moves here as before; ours kept: defaults `align="center"`, `sideOffset={4}`. New: `anchor`, `container`, `initialFocus`, `finalFocus`, `keepMounted`, `inline` | `popover-content` |
| `PopoverArrow` | `PopoverArrow` (a `div`, not an SVG) | `className` is `string` | `popover-arrow` |
| `PopoverClose` | `PopoverClose` | `render` replaces `asChild` | `popover-close` |
| `PopoverHeader` | markup `div` | none | `popover-header` |
| `PopoverTitle` | `PopoverTitle` (renders `h2`) | was a markup `div`; now the part, so it names the popover | `popover-title` |
| `PopoverDescription` | `PopoverDescription` (renders `p`) | was a markup `p`; now the part, so it describes the popover | `popover-description` |

**Removed:** `PopoverAnchor` → the `anchor` prop on `PopoverContent` (an element or a ref). `PopoverPortal` (internal
today): no replacement.

**Classes that change:**

- `w-72 rounded-md border bg-popover p-4 …` stays and now matters: the layer strips the browser's popover box, so the
  border, padding and background come only from our classes.
- `origin-(--radix-popover-content-transform-origin)` → `origin-(--transform-origin)`.
- `data-[state=open]:animate-in … data-[side=bottom]:slide-in-from-top-2 …` →
  `transition-[opacity,scale,translate] data-starting-style:opacity-0 data-starting-style:scale-95 side-bottom:data-starting-style:-translate-y-2 …`
  and the matching `data-ending-style:` set.
- `PopoverArrow`'s `fill-popover stroke-border` goes. The arrow is a `div`: style it as a rotated square,
  `size-2.5 rotate-45 border-b border-r bg-popover`, and place it with `--arrow-offset` (unconfirmed exact classes).
- `z-50` goes.

**Gotchas:**

- Focus: a non-modal popover does not trap focus. Code that relied on Radix's default focus trap passes
  `modal="trap-focus"`. `onOpenAutoFocus={e => e.preventDefault()}` (used to keep focus in an input) becomes
  `initialFocus={false}` (unconfirmed form).
- `PopoverTitle` changes element from `div` to `h2`. A title inside a heading-level-sensitive layout may need
  `render={<div />}`.
- `faceted.tsx` and `combobox.tsx` stop using `Popover`; see their rows.

#### tooltip.tsx → tooltip.tsx (L1)

**Builds on:** `@ui-sdk/react/tooltip`.

| Export | Wraps | Props that change | `data-slot` |
| --- | --- | --- | --- |
| `Tooltip` | `Tooltip` | ours: `delay` defaults to `0` (ruling 3; ui-sdk's default is 600). ui-sdk: `closeDelay`, `disabled`, `toggleable`, `closeOnPress`, `type` (`"label"` \| `"description"`), `shortcut`, `open`, `onOpenChange`, `controller`. `delayDuration` → `delay` | none (unconfirmed) |
| `TooltipTrigger` | `TooltipTrigger` | `render` replaces `asChild` | `tooltip-trigger` |
| `TooltipContent` | `TooltipContent`, renders `TooltipArrow` inside | ours kept: `sideOffset` default `0`. ui-sdk: `side`, `align`, `alignOffset`, `anchor`, `container`. No `keepMounted` | `tooltip-content` |
| `TooltipArrow` | `TooltipArrow` (a `div`) | new export | `tooltip-arrow` |

**Removed:** `TooltipProvider`, no replacement. Each place that had one moves its delay onto each `Tooltip`:

- `Root.component.tsx` (provider at 300): drop the provider; the default is 0 (ruling 3).
- `sidebar.tsx` (provider at 0): pass `delay={0}` on the sidebar's `Tooltip`s.
- `data-grid-column-header.tsx`: `<Tooltip delayDuration={100}>` → `<Tooltip delay={100}>`.
- Four review tests and one catalog test wrap their render in `TooltipProvider`: remove the wrapper.

**Classes that change:**

- `bg-foreground text-background … animate-in fade-in-0 zoom-in-95 data-[state=closed]:…` →
  `transition-[opacity,scale] data-starting-style:opacity-0 data-starting-style:scale-95 data-ending-style:opacity-0 data-instant:transition-none`.
  `data-instant` is set when a tooltip opens right after another, so it should not animate.
- `origin-(--radix-tooltip-content-transform-origin)` → `origin-(--transform-origin)`.
- The arrow's `fill-foreground` SVG classes become a rotated square `div` with `bg-foreground`.
- The layer strips the popover box; `bg-foreground`, padding and radius come only from our classes.

**Gotchas:**

- Content is always in the page, hidden while closed. A test that asserts a tooltip is absent with `queryByText(...)`
  now finds it; assert `not.toBeVisible()` or query by role `tooltip` with its open state (unconfirmed how it is
  hidden: `hidden` attribute or popover closed).
- The trigger gets no state attributes. Selectors like `[data-state=delayed-open]` on the trigger have no replacement;
  style from the content.
- `type="description"` makes the tooltip describe its trigger (`aria-describedby`); the default `"label"` names it.
  An icon-only button keeps `"label"`; a tooltip on a labelled button should pass `"description"`.

#### hover-card.tsx → hover-card.tsx (L1)

**Builds on:** `@ui-sdk/react/hover-card`.

| Export | Wraps | Props that change | `data-slot` |
| --- | --- | --- | --- |
| `HoverCard` | `HoverCard` | `openDelay` → `delay` (ui-sdk default 600), `closeDelay` (default 300), `disabled`, `controller`, `open`, `onOpenChange(open, details)` | none (unconfirmed) |
| `HoverCardTrigger` | `HoverCardTrigger` | renders an `a` and needs an `href`; anything else uses `render`. `render` replaces `asChild`. Ours adds `variant`: `default`, or `text`, a trigger drawn as text cut to one line with a keyboard focus ring (`CutText`; [decision](../../explorations/ui-sdk-migration/decisions/2026-12-09-hover-card-trigger-keeps-its-text-variant.md)) | `hover-card-trigger` |
| `HoverCardContent` | `HoverCardContent` | ours kept: `align="center"`, `sideOffset={4}`. ui-sdk: `side`, `alignOffset`, `anchor`, `keepMounted` | `hover-card-content` |
| `HoverCardArrow` | `HoverCardArrow` | new export | `hover-card-arrow` |

**Removed:** `HoverCardPortal` (internal today): no replacement.

**Classes that change:** `w-64 rounded-md border bg-popover p-4` stays and now gives the whole box (the layer strips the
browser's). `origin-(--radix-hover-card-content-transform-origin)` → `origin-(--transform-origin)`. The
`data-[state=open]:animate-in … data-[side=*]:slide-in-from-*` set becomes the transition set in the rules, with
`side-*:` variants.

**Gotchas:**

- Review's `CutText` passes `openDelay={350} closeDelay={100}` → `delay={350} closeDelay={100}`, and
  `HoverCardTrigger asChild` → `render={<span tabIndex={0} />}` or whatever element it wraps today. Without `render` the
  trigger is a link with no `href` (unconfirmed how ui-sdk reacts to a missing `href`).
- Keyboard: a hover card opens on focus too. A trigger that is not focusable never opens for keyboard users.

---

### L2 menus and pickers

#### dropdown-menu.tsx → menu.tsx (L2)

`dropdown-menu.tsx` and `context-menu.tsx` become one `menu.tsx`. This table covers every export of `menu.tsx`; the
context-menu row lists only what differs.

**Builds on:** `@ui-sdk/react/menu`.

| Export | Wraps | Props that change | `data-slot` |
| --- | --- | --- | --- |
| `Menu` | `Menu` | `open`, `defaultOpen`, `onOpenChange(open, details)`, `onAction(value, details)`, `onCheckedChange`, `onValueChange`, `items`, `loop`, `delay`, `presentation`, `modal` (`"pointer"` default \| boolean), `dismissible`, `controller`, `pendingAnnouncement` | none (unconfirmed) |
| `MenuTrigger` | `MenuTrigger` | `render` replaces `asChild` | `menu-trigger` |
| `MenuContextTrigger` | `MenuContextTrigger` | new; replaces `ContextMenuTrigger`. Needs `tabIndex={0}` so Shift+F10 and the menu key open it; takes `payload`, `disabled` | `menu-context-trigger` |
| `MenuContent` | `MenuContent` | ours kept: `sideOffset={4}`. ui-sdk: `side`, `align`, `alignOffset`, `anchor`, `container`, `finalFocus`, `keepMounted` | `menu-content` |
| `MenuGroup` | `MenuGroup` | none | `menu-group` |
| `MenuGroupLabel` | `MenuGroupLabel` | replaces `DropdownMenuLabel`; ours kept: `inset` (writes `data-inset`) | `menu-group-label` |
| `MenuItem` | `MenuItem` | ours kept: `inset` (`data-inset`), `variant` (`"default"` \| `"destructive"`, writes `data-variant`; `"destructive"` also passes ui-sdk `destructive`). ui-sdk: `value`, `label`, `disabled`, `destructive`, `shortcut`, `closeOnSelect`, `onSelect(event)` | `menu-item` |
| `MenuCheckboxItem` | `MenuCheckboxItem` with `MenuItemIndicator` | ui-sdk: `value` (required), `checked`, `defaultChecked`, `onCheckedChange(checked, details)`, `closeOnSelect` | `menu-checkbox-item` |
| `MenuRadioGroup` | `MenuRadioGroup` | `value` (`T \| null`), `defaultValue`, `onValueChange(value, details)`, `name` | `menu-radio-group` (rule, confirm in DOM) |
| `MenuRadioItem` | `MenuRadioItem` with `MenuItemIndicator` | `value` (required) | `menu-radio-item` |
| `MenuItemIndicator` | `MenuItemIndicator` | new export; `keepMounted` | `menu-item-indicator` |
| `MenuItemIcon` | `MenuItemIcon` | new export; `mirror` (flips in RTL) | `menu-item-icon` |
| `MenuSeparator` | `MenuSeparator` | none | `menu-separator` |
| `MenuShortcut` | `MenuShortcut` | was a markup `span`; now the part. The item's `shortcut` prop is the preferred way | `menu-shortcut` |
| `MenuSub` | `MenuSub` | `open`, `defaultOpen`, `onOpenChange`, `delay` | none (unconfirmed) |
| `MenuSubTrigger` | `MenuSubTrigger` | ours kept: `inset`, the chevron | `menu-trigger` (unconfirmed; it may be `menu-sub-trigger`) |
| `MenuSubContent` | `MenuSubContent` | same props as `MenuContent` | `menu-content` with `data-nested` |

**Removed (each `DropdownMenu*` name):**

| Removed | Replacement |
| --- | --- |
| `DropdownMenu` | `Menu` |
| `DropdownMenuPortal` | none |
| `DropdownMenuTrigger` | `MenuTrigger` |
| `DropdownMenuContent` | `MenuContent` |
| `DropdownMenuGroup` | `MenuGroup` |
| `DropdownMenuLabel` | `MenuGroupLabel` |
| `DropdownMenuItem` | `MenuItem` |
| `DropdownMenuCheckboxItem` | `MenuCheckboxItem` |
| `DropdownMenuRadioGroup` | `MenuRadioGroup` |
| `DropdownMenuRadioItem` | `MenuRadioItem` |
| `DropdownMenuSeparator` | `MenuSeparator` |
| `DropdownMenuShortcut` | `MenuShortcut`, or the item's `shortcut` prop |
| `DropdownMenuSub` | `MenuSub` |
| `DropdownMenuSubTrigger` | `MenuSubTrigger` |
| `DropdownMenuSubContent` | `MenuSubContent` |

**Classes that change:**

- Items: `focus:bg-accent focus:text-accent-foreground` → `data-highlighted:bg-accent data-highlighted:text-accent-foreground`.
  `data-[disabled]:` → `data-disabled:`. `data-[variant=destructive]:` stays (our own attribute) or moves to
  `data-destructive:` (either works; keep ours for one spelling).
- Sub trigger: `data-[state=open]:bg-accent` → `data-open:bg-accent`.
- Content: `origin-(--radix-dropdown-menu-content-transform-origin)` → `origin-(--transform-origin)`;
  `max-h-(--radix-dropdown-menu-content-available-height)` → `max-h-(--available-height)`; the animation becomes the
  rules' transition set with `side-*:` variants; `z-50` goes. Menu content keeps the browser's popover box, so our
  `border bg-popover p-1` overrides it.
- Indicators: the check and circle stay on the right as today (our local change), placed with `ml-auto` on
  `MenuItemIndicator` (unconfirmed layout).

**Gotchas:**

- `onSelect` is `(event: Event) => unknown`, one argument. `onSelect={e => e.preventDefault()}` still keeps the menu
  open. A handler that only acts can move to `Menu`'s `onAction(value, details)` with a `value` on each item.
- Checkbox and radio items stay open on select by default; Radix closed the menu. Pass `closeOnSelect` to keep the old
  behaviour where a test or a person relies on it.
- `MenuRadioGroup`'s value is `null` when nothing is chosen.
- Focus: `onCloseAutoFocus={e => e.preventDefault()}` (used by data-grid menus to keep focus in the grid) becomes
  `finalFocus={false}` on `MenuContent` (unconfirmed form).
- Consumers: `AppSidebar`, `ReviewGallery`, `ReviewTableOptions`, `data-table-column-header`, `data-grid-context-menu`,
  `data-grid-column-header`.

#### context-menu.tsx → menu.tsx (L2)

Merged into `menu.tsx`. Every export is in the `dropdown-menu.tsx` table above.

**Builds on:** `@ui-sdk/react/menu` (`MenuContextTrigger`).

| Removed | Replacement |
| --- | --- |
| `ContextMenu` | `Menu` |
| `ContextMenuTrigger` | `MenuContextTrigger` (add `tabIndex={0}`) |
| `ContextMenuPortal` | none |
| `ContextMenuContent` | `MenuContent` (no `side`/`align` needed: it opens at the pointer) |
| `ContextMenuGroup` | `MenuGroup` |
| `ContextMenuLabel` | `MenuGroupLabel` |
| `ContextMenuItem` | `MenuItem` |
| `ContextMenuCheckboxItem` | `MenuCheckboxItem` |
| `ContextMenuRadioGroup` | `MenuRadioGroup` |
| `ContextMenuRadioItem` | `MenuRadioItem` |
| `ContextMenuSeparator` | `MenuSeparator` |
| `ContextMenuShortcut` | `MenuShortcut` |
| `ContextMenuSub` | `MenuSub` |
| `ContextMenuSubTrigger` | `MenuSubTrigger` |
| `ContextMenuSubContent` | `MenuSubContent` |

**Classes that change:** as in `dropdown-menu.tsx`. The one difference is the indicator side: context-menu drew the
check on the left, dropdown-menu on the right. One `menu.tsx` has one placement. I keep the right side (the dropdown's
local change) and the left padding goes with it (unconfirmed: no consumer's look depends on the left check today).

**Gotchas:**

- `onOpenChange` on the root replaces `ContextMenu`'s `onOpenChange`; it reports the context trigger's `payload` in
  `details` (unconfirmed field name).
- A data-grid context menu that opens on a cell keeps the cell focused by passing `finalFocus` to the cell.

#### menubar.tsx → menubar.tsx (L2)

**Builds on:** `@ui-sdk/react/menubar` and `@ui-sdk/react/menu`.

| Export | Wraps | Props that change | `data-slot` |
| --- | --- | --- | --- |
| `Menubar` | `Menubar` | `orientation`, `disabled`, `modal`, `aria-label` (give it one) | `menubar` |

ui-sdk's menubar holds plain `Menu`s. Each menu in a menubar is `<Menu><MenuTrigger/><MenuContent/></Menu>` from
`menu.tsx`.

**Removed:**

| Removed | Replacement |
| --- | --- |
| `MenubarMenu` | `Menu` |
| `MenubarTrigger` | `MenuTrigger` |
| `MenubarPortal` | none |
| `MenubarContent` | `MenuContent`, passing `align="start" alignOffset={-4} sideOffset={8}` where today's defaults matter |
| `MenubarGroup` | `MenuGroup` |
| `MenubarLabel` | `MenuGroupLabel` |
| `MenubarItem` | `MenuItem` |
| `MenubarCheckboxItem` | `MenuCheckboxItem` |
| `MenubarRadioGroup` | `MenuRadioGroup` |
| `MenubarRadioItem` | `MenuRadioItem` |
| `MenubarSeparator` | `MenuSeparator` |
| `MenubarShortcut` | `MenuShortcut` |
| `MenubarSub` | `MenuSub` |
| `MenubarSubTrigger` | `MenuSubTrigger` |
| `MenubarSubContent` | `MenuSubContent` |

**Classes that change:** the trigger look moves to the `Menubar` root as a child selector:
`[&_[data-slot=menu-trigger]]:rounded-sm [&_[data-slot=menu-trigger]]:px-2 [&_[data-slot=menu-trigger]]:py-1 [&_[data-slot=menu-trigger][data-open]]:bg-accent`
(proposal). `data-[state=open]:` → `data-open:`. Content classes as in `menu.tsx`.

**Gotchas:**

- The menubar's content defaults (`align="start"`, offsets) are lost unless each `MenuContent` passes them. If a
  consumer exists, it passes them; if none does (likely: menubar is ported because unused components are ported too),
  nothing breaks (unconfirmed: `rg "components/menubar"` before the move).
- Arrow keys move between menus only when they are direct children of `Menubar`.

#### navigation-menu.tsx → navigation-menu.tsx (L2)

**Builds on:** `@ui-sdk/react/navigation-menu`.

| Export | Wraps | Props that change | `data-slot` |
| --- | --- | --- | --- |
| `NavigationMenu` | `NavigationMenu` | `value` (`string \| null`), `defaultValue`, `onValueChange(value, details)`, `delay`, `closeDelay`, `openOnHover`, `closeOnSelect`, `orientation`. Ours kept: `viewport` (boolean; when true we render `NavigationMenuViewport`) | `navigation-menu` |
| `NavigationMenuList` | `NavigationMenuList` | none | `navigation-menu-list` |
| `NavigationMenuItem` | `NavigationMenuItem` | `value` | `navigation-menu-item` |
| `NavigationMenuTrigger` | `NavigationMenuTrigger` | `render` replaces `asChild` | `navigation-menu-trigger` |
| `NavigationMenuContent` | `NavigationMenuContent` | `keepMounted` replaces `forceMount`; `hiddenUntilFound`; positioning props | `navigation-menu-content` |
| `NavigationMenuLink` | `NavigationMenuLink` | `current` (sets `aria-current` and `data-current`) replaces `active`/`data-active`; `closeOnSelect`; `render` replaces `asChild` | `navigation-menu-link` |
| `NavigationMenuLinkIcon` | `NavigationMenuLinkIcon` | new export | `navigation-menu-link-icon` |
| `NavigationMenuIndicator` | `NavigationMenuIndicator` | `followHover` | `navigation-menu-indicator` |
| `NavigationMenuViewport` | `NavigationMenuViewport` | a popup sized by `--viewport-width`/`--viewport-height` | `navigation-menu-viewport` |
| `navigationMenuTriggerStyle` | cva, unchanged name | its `data-[state=open]:` classes become `data-open:` | n/a |

**Removed:** none by name. Radix's internal `NavigationMenuPrimitive.Portal` use goes.

**Classes that change:**

- `data-[state=open]:` → `data-open:` on the trigger; the chevron's `group-data-[state=open]:rotate-180` →
  `group-data-open:rotate-180`.
- `data-[active=true]:` on links → `data-current:`.
- `h-(--radix-navigation-menu-viewport-height)` and `md:w-(--radix-navigation-menu-viewport-width)` →
  `h-(--viewport-height)` and `md:w-(--viewport-width)`.
- Content: `data-[motion^=from-]:animate-in data-[motion=from-end]:slide-in-from-right-52 …` becomes a transition on
  `data-starting-style:`/`data-ending-style:` keyed by `data-motion` (`data-[motion=from-end]:data-starting-style:translate-x-52`
  and so on). `data-[motion=` is not in the acceptance search, so it may stay.
- Indicator: `data-[state=visible]:animate-in data-[state=hidden]:…` → `data-visible:` with a transition; it can use
  `--active-item-*` for position.

**Gotchas:**

- `value` is `null` when no menu is open, never `""`.
- Content is a positioned popup; with `viewport` it renders inside the viewport.

#### command.tsx → command.tsx (L2)

**Builds on:** `@ui-sdk/react/command` (and our `dialog.tsx` for `CommandDialog`).

| Export | Wraps | Props that change | `data-slot` |
| --- | --- | --- | --- |
| `Command` | `Command` | `value` (highlighted item, `string \| null`), `defaultValue`, `onValueChange`, `query`, `defaultQuery`, `onQueryChange`, `pages`, `onAction(value, details)`, `filter` (`"fuzzy"` default \| `"contains"` \| `"startsWith"` \| function \| `false`), `autoHighlight`, `loop`, `status`, `items`, `emptyItems`. cmdk's `shouldFilter={false}` → `filter={false}`; cmdk's `filter(value, search)` → a ui-sdk filter function (unconfirmed signature) | `command` |
| `CommandDialog` | markup on our `Dialog` + `DialogContent` + `Command` | ours kept: `title`, `description`, `showCloseButton` | `command-dialog` (ours; the inner parts keep their own) |
| `CommandInput` | markup wrapper `div` with `SearchIcon`, then `CommandInput` | `value`/`onValueChange` move to the root's `query`/`onQueryChange` | wrapper `command-input-wrapper` (ours); input `command-input` |
| `CommandList` | `CommandList` | none | `command-list` |
| `CommandEmpty` | `CommandEmpty` | none | `command-empty` |
| `CommandStatus` | `CommandStatus` | new export; shows loading or a count | `command-status` |
| `CommandGroup` | `CommandGroup` | cmdk's `heading` prop is removed; we keep `heading` as a convenience that renders `CommandGroupLabel` first (proposal) | `command-group` (rule, confirm in DOM) |
| `CommandGroupLabel` | `CommandGroupLabel` | new export | `command-group-label` |
| `CommandItem` | `CommandItem` | `value`, `label`, `keywords`, `disabled`, `shortcut`, `page`, `index`, `onSelect(event)` | `command-item` |
| `CommandItemIcon` | `CommandItemIcon` | new export | `command-item-icon` |
| `CommandItemText` | `CommandItemText` | new export | `command-item-text` |
| `CommandShortcut` | `CommandShortcut` | was a markup `span`; now the part. The item's `shortcut` prop is the preferred way | `command-shortcut` |
| `CommandSeparator` | `CommandSeparator` | none | `command-separator` |

**Removed:** none by name. `CommandLoading` (cmdk) is not exported today; `CommandStatus` covers it.

**Classes that change:**

- Items: `data-[selected=true]:bg-accent` → `data-highlighted:bg-accent`; `data-[disabled=true]:` → `data-disabled:`.
- Group heading: `[&_[cmdk-group-heading]]:px-2 …` → classes on `CommandGroupLabel`.
- `[&_[cmdk-input-wrapper]]`, `[&_[cmdk-item]]`, `**:data-[slot=command-input-wrapper]:` style selectors in
  `CommandDialog` → `[&_[data-slot=command-item]]:` etc.
- `data-[selected=` is not in the acceptance search but is gone with cmdk.

**Gotchas:**

- `onSelect` is `(event: Event) => unknown`. cmdk called it with the item's value string. Every consumer that reads
  the argument as a value must read its own `value` from scope or move to the root's `onAction(value, details)`.
- `value` on the root is the highlighted item, not the query. cmdk used `value` the same way; `CommandInput`'s
  `value` is now the root's `query`.
- Faceted no longer uses `Command`; see `faceted.tsx`.
- Default filtering is fuzzy; cmdk's was its own score. Results order may change (unconfirmed).

#### combobox.tsx → combobox.tsx (L2)

Today built on Base UI; after the move on ui-sdk.

**Builds on:** `@ui-sdk/react/combobox` (and our `input-group.tsx` look).

| Export | Wraps | Props that change | `data-slot` |
| --- | --- | --- | --- |
| `Combobox` | `Combobox` | `query`, `onQueryChange`, `open`, `onOpenChange`, `multiple`, `value`, `defaultValue`, `onValueChange(value, details)`, `items`, `filter`, `itemToValue`, `itemToLabel`, `autoHighlight`, `keepQuery`, `maxSelected`, `allowCustomValue`, `modal`, `presentation`, `name`, `required`, `disabled`, `readOnly`. Base UI's `inputValue`/`onInputValueChange` → `query`/`onQueryChange` | `combobox` (unconfirmed) |
| `ComboboxLabel` | `ComboboxLabel` | meaning changes: it now names the input. Today's `ComboboxLabel` (a group label) is `ComboboxGroupLabel` | `combobox-label` |
| `ComboboxInput` | `ComboboxInput` inside our input-group markup | ours kept: `showTrigger`, `showClear`; when set we render `ComboboxTrigger` and `ComboboxClear` as input-group addons. The input part carries the input-group-control classes itself, not a nested `Input` (unconfirmed that the look matches) | `combobox-input` |
| `ComboboxTrigger` | `ComboboxTrigger` | `render` replaces Base UI's `render` (same idea) | `combobox-trigger` |
| `ComboboxClear` | `ComboboxClear` | new export; `keepMounted` | `combobox-clear` |
| `ComboboxContent` | `ComboboxContent` | ours kept: `side="bottom"`, `sideOffset={6}`, `align="start"`. `anchor` stays a content prop | `combobox-content` |
| `ComboboxArrow` | `ComboboxArrow` | new export | `combobox-arrow` |
| `ComboboxList` | `ComboboxList` | none | `combobox-list` (rule, confirm in DOM) |
| `ComboboxItem` | `ComboboxItem` with `ComboboxItemIndicator` | `value`, `label`, `keywords`, `disabled`, `index` | `combobox-item` |
| `ComboboxItemText` | `ComboboxItemText` | new export | `combobox-item-text` |
| `ComboboxItemIcon` | `ComboboxItemIcon` | new export | `combobox-item-icon` |
| `ComboboxItemIndicator` | `ComboboxItemIndicator` | new export | `combobox-item-indicator` |
| `ComboboxGroup` | `ComboboxGroup` | none | `combobox-group` (rule, confirm in DOM) |
| `ComboboxGroupLabel` | `ComboboxGroupLabel` | replaces today's `ComboboxLabel` | `combobox-group-label` (rule, confirm in DOM) |
| `ComboboxSeparator` | `ComboboxSeparator` | none | `combobox-separator` (rule, confirm in DOM) |
| `ComboboxEmpty` | `ComboboxEmpty` | none | `combobox-empty` |
| `ComboboxStatus` | `ComboboxStatus` | new export | `combobox-status` |
| `ComboboxChips` | `ComboboxChips` | holds the chips and the `ComboboxInput` | `combobox-chips` |
| `ComboboxChip` | `ComboboxChip` | `value`. Ours kept: `showRemove` (renders `ComboboxChipRemove`) | `combobox-chip` |
| `ComboboxChipRemove` | `ComboboxChipRemove` | new export | `combobox-chip-remove` |
| `ComboboxChipsOverflow` | `ComboboxChipsOverflow` | new export | `combobox-chips-overflow` |
| `ComboboxValue` | `ComboboxValue` | renders no element; children may be a function of the state | none |
| `ComboboxValueIcon` | `ComboboxValueIcon` | new export | `combobox-value-icon` |
| `ComboboxItems` | `ComboboxItems` | new export; replaces `ComboboxCollection` | none (unconfirmed) |

**Removed:**

| Removed | Replacement |
| --- | --- |
| `ComboboxLabel` (as a group label) | `ComboboxGroupLabel` |
| `ComboboxCollection` | `ComboboxItems`, or a plain `map` |
| `ComboboxChipsInput` | `ComboboxInput` placed inside `ComboboxChips` |
| `useComboboxAnchor` | none: `--anchor-width` follows the chips box when the input is inside `ComboboxChips` (unconfirmed that the anchor is the chips box, not the input) |

`ComboboxSelectAll` and `ComboboxCreate` exist in ui-sdk; I do not export them in this step (no consumer).

**Classes that change:** `data-[highlighted]:` → `data-highlighted:`; `data-[selected]:` → `data-selected:`;
`w-(--anchor-width)` stays (same name in ui-sdk); `max-h-(--available-height)` stays; `origin-(--transform-origin)`
stays. Base UI's `data-[open]` → `data-open`. Animations become the rules' transition set. Content keeps the browser's
popover box; our classes override it.

**Gotchas:**

- `value` is an array when `multiple`; `null` when single and empty.
- `onValueChange` takes `(value, details)`; Base UI's `(value, eventDetails)` reads the same way, but `details.reason`
  names differ (unconfirmed).
- Focus stays in the input while the list is open (virtual focus). Tests that tab into items must use arrow keys.

#### faceted.tsx → faceted.tsx (L2)

**Builds on:** `@ui-sdk/react/select` with `multiple` and `SelectInput`.

**Why Select, not Combobox.** The faceted control is a button that shows the chosen values and opens a searchable list
of checkable options. Select is that: its trigger is a button, `SelectValue` shows the chosen labels, and its content
takes `SelectInput` (a search box inside the popup), `SelectList`, `SelectEmpty`, `SelectSelectAll` and `SelectClear`.
Combobox's main control is a text field the person types in, which is not the faceted trigger. Choosing Select also
drops cmdk, the `Popover`, the two atoms, the context, the refs and the composed handlers: about 637 lines become a thin
wrapper.

| Export | Wraps | Props that change | `data-slot` |
| --- | --- | --- | --- |
| `Faceted` | `Select` | `value`, `defaultValue`, `onValueChange(value, details)`, `multiple`, `open`, `onOpenChange`, `items`, `query`, `onQueryChange`, `filter`. Value is `T[]` when `multiple`, `T \| null` otherwise | `select` (unconfirmed: the root may write no element) |
| `FacetedTrigger` | `SelectTrigger` | `render` replaces `asChild` | `select-trigger` |
| `FacetedValue` | `SelectValue` | ours kept: `placeholder`; children function now receives ui-sdk's state `{ value, label, labels, placeholder }` (core d.ts) instead of `(selected: { label, value }[])`. ui-sdk: `maxLabels`, `getMoreLabel` | `select-value` |
| `FacetedBadgeList` | markup `div` | none | `faceted-badge-list` |
| `FacetedBadge` | markup `span` via `renderElement` | `render` replaces `asChild` | `faceted-badge` |
| `FacetedContent` | `SelectContent` | `alignItemWithTrigger` defaults false here; positioning props; `keepMounted`. cmdk's `shouldFilter`, `filter`, `loop` move to the root (`filter`, and `loop` (unconfirmed on Select)) | `select-content` |
| `FacetedInput` | `SelectInput` | ours kept: `variant` (`"default"` \| `"line"`), with a markup wrapper for the search icon | wrapper `faceted-input-wrapper` (ours); input `select-input` (rule, confirm in DOM) |
| `FacetedList` | `SelectList` | none | `select-list` (rule, confirm in DOM) |
| `FacetedEmpty` | `SelectEmpty` | none | `select-empty` |
| `FacetedLoading` | `SelectStatus` | shows the loading text | `select-status` |
| `FacetedGroup` | `SelectGroup` | a heading moves to `SelectGroupLabel` inside it | `select-group` (rule, confirm in DOM) |
| `FacetedItem` | `SelectItem` with `SelectItemIndicator` and `SelectItemText` | `value`, `label`, `disabled`. `onSelect` is removed | `select-item` |
| `FacetedItemIndicator` | `SelectItemIndicator` | count children stay: a count is rendered as a sibling inside the item (proposal) | `select-item-indicator` |
| `FacetedClear` | `SelectClear` | placed inside `FacetedContent` (unconfirmed that `SelectClear` works inside the content) | `select-clear` |
| `FacetedSeparator` | `SelectSeparator` | none | `select-separator` (rule, confirm in DOM) |

**Removed:** the internal atoms `facetedOpen` and `facetedValue`, the context, `followActiveItem`, the input refs,
`composeRefs` and `composeEventHandlers`. No export is removed by name.

**Classes that change:** every `faceted-*` slot on a part that is now a ui-sdk part becomes the part's own `select-*`
slot (the rules: the part's slot wins). Only the markup parts (`faceted-badge-list`, `faceted-badge`,
`faceted-input-wrapper`) keep a `faceted-*` slot. Selectors in data-table files that target `[data-slot=faceted-item]`
and the like must move to the `select-*` names (unconfirmed whether any exist; `rg "data-slot=faceted"` before the
move). Item highlight `data-[selected=true]:` → `data-highlighted:`; checked `data-[state=checked]` →
`data-selected:`.

**Gotchas:**

- `FacetedItem`'s `onSelect` override goes. `data-table-view-options` uses it to call `column.toggleVisibility()`. It
  becomes a controlled `Faceted` whose `value` is the visible column ids and whose `onValueChange` sets visibility for
  the difference.
- `data-table-faceted-filter` reads `FacetedValue`'s children function as a list of `{ label, value }`. ui-sdk gives
  `labels` (strings) and `value` (the array). The row builds its badges from those.
- `data-table-filter-menu` and `data-table-sort-menu` use `Faceted` single-select; a cleared value is `null`.
- `FacetedTrigger asChild` with a `Button` → `render={<Button variant="outline" size="sm" />}`.
- Scratchpad experiments that import faceted are not ported (they are scratch).

---

### L3 choice controls

#### checkbox.tsx → checkbox.tsx (L3)

**Builds on:** `@ui-sdk/react/checkbox`.

| Export | Wraps | Props that change | `data-slot` |
| --- | --- | --- | --- |
| `Checkbox` | `Checkbox`, renders `CheckboxIndicator` with a `CheckIcon` (and a `MinusIcon` when indeterminate (proposal)) | `checked` and `defaultChecked` take `CheckedState` (`boolean \| "indeterminate"`), `onCheckedChange(checked, details)`, `disabled`, `readOnly`, `required`, `name`, `value`, `form`, `parent` | `checkbox` |
| `CheckboxIndicator` | `CheckboxIndicator` | new export; `keepMounted` | `checkbox-indicator` |
| `CheckboxGroup` | `CheckboxGroup` | new export; `value` (`T[]`), `defaultValue`, `onValueChange`, `allValues` | `checkbox-group` |

**Removed:** none.

**Classes that change:** `data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground data-[state=checked]:border-primary`
→ `data-checked:…`; add `data-indeterminate:` to the same set. `aria-invalid:` stays. The indicator's
`data-[state=checked]` (if any) → `data-checked`. The indicator can animate in with `data-starting-style:scale-0`.

**Gotchas:**

- Radix rendered a `button role="checkbox"`. ui-sdk's element may differ (unconfirmed). `FormHook.test` reads
  `aria-checked`; check it is still set, or read the checked state another way.
- `onCheckedChange` may receive `"indeterminate"`; a consumer that types the argument as `boolean` must narrow it.
- `required` blocks a form's submission with the browser's message. A form that does its own validation must not pass
  `required` unless it wants that.

#### radio-group.tsx → radio.tsx (L3)

**Builds on:** `@ui-sdk/react/radio`.

| Export | Wraps | Props that change | `data-slot` |
| --- | --- | --- | --- |
| `RadioGroup` | `RadioGroup` | `value` (`T \| null`), `defaultValue`, `onValueChange(value, details)`, `disabled`, `readOnly`, `required`, `name`, `form`, `loop` | `radio-group` |
| `Radio` | `Radio`, renders `RadioIndicator` with the circle | `value` (required), `disabled` | `radio` |
| `RadioIndicator` | `RadioIndicator` | new export; `keepMounted` | `radio-indicator` |

**Removed:** `RadioGroupItem` → `Radio`.

**Classes that change:** `data-[state=checked]:` → `data-checked:` on the radio and indicator. The indicator's
`CircleIcon` fill stays. The grid gap on the group stays.

**Gotchas:**

- `value` is `null` when nothing is checked. Code that started from `""` passes `null`.
- `orientation` is not a `RadioGroup` prop in ui-sdk (arrow keys move both ways). Drop it.
- The import path changes from `@inventory/ui/components/radio-group` to `@inventory/ui/components/radio`.

#### switch.tsx → switch.tsx (L3)

**Builds on:** `@ui-sdk/react/switch`.

| Export | Wraps | Props that change | `data-slot` |
| --- | --- | --- | --- |
| `Switch` | `Switch`, renders `SwitchThumb` | ours kept: `size` (`"default"` \| `"sm"`, writes `data-size`). ui-sdk: `checked`, `defaultChecked`, `onCheckedChange(checked, details)`, `disabled`, `readOnly`, `required`, `name`, `value`, `form` | `switch` |
| `SwitchThumb` | `SwitchThumb` | new export | `switch-thumb` |

**Removed:** none.

**Classes that change:** `data-[state=checked]:` → `data-checked:`, `data-[state=unchecked]:` → `data-unchecked:` on
both parts. The thumb's `data-[state=checked]:translate-x-[calc(100%-2px)]` → `data-checked:translate-x-[calc(100%-2px)]`.
`group-data-[size=sm]/switch:` stays (our attribute). `aria-invalid:` can become `data-invalid:` inside a `Field`.

**Gotchas:**

- `onCheckedChange` receives a `boolean` and `details`.
- The thumb stays mounted and gets the switch's state, so the slide is a plain transition.

#### slider.tsx → slider.tsx (L3)

**Builds on:** `@ui-sdk/react/slider`.

| Export | Wraps | Props that change | `data-slot` |
| --- | --- | --- | --- |
| `Slider` | `Slider`, renders `SliderControl` > `SliderTrack` > `SliderIndicator`, then one `SliderThumb` per value | ours kept: defaults `[min, max]` when no value. ui-sdk: `value`, `defaultValue`, `onValueChange(value, details)`, `onValueCommit` (unconfirmed name), `min`, `max`, `step`, `orientation`, `disabled`, `thumbAlignment` | `slider` |
| `SliderControl` | `SliderControl` | new export | `slider-control` |
| `SliderTrack` | `SliderTrack` | new export | `slider-track` |
| `SliderIndicator` | `SliderIndicator` | new export; replaces Radix's `Range` | `slider-indicator` |
| `SliderThumb` | `SliderThumb` | new export; `index`, `aria-label` | `slider-thumb` |
| `SliderValue` | `SliderValue` | new export | `slider-value` |

**Removed:** none by name. Radix `Track` → `SliderTrack`; Radix `Range` → `SliderIndicator`.

**Classes that change:** `data-[orientation=vertical]:` stays if ui-sdk writes `data-orientation="vertical"`
(unconfirmed); it is not in the acceptance search. `data-[disabled]:` → `data-disabled:`. The range classes move to the indicator.

**Gotchas:**

- Each thumb needs its own `aria-label`. `data-table-slider-filter` has two thumbs: pass "Minimum" and "Maximum"
  (proposal; the words are Benjamin's call if they show).
- `onValueChange` receives `number[]` for a range. Radix did the same; the second argument is new.
- Radix's `onValueCommit` maps to ui-sdk's commit callback (unconfirmed name).

#### select.tsx → select.tsx (L3)

**Builds on:** `@ui-sdk/react/select`.

| Export | Wraps | Props that change | `data-slot` |
| --- | --- | --- | --- |
| `Select` | `Select` | `value` (`T \| null`, or `T[]` with `multiple`), `defaultValue`, `onValueChange(value, details)`, `multiple`, `placeholder`, `items`, `open`, `onOpenChange`, `query`, `filter`, `name`, `required`, `disabled`, `readOnly`, `form`, `autoComplete`, `virtualFocus`, `modal`, `presentation`, `itemToValue`, `itemToLabel` | none (unconfirmed) |
| `SelectLabel` | `SelectLabel` | meaning changes: it now names the select. Today's `SelectLabel` (a group label) is `SelectGroupLabel` | `select-label` |
| `SelectTrigger` | `SelectTrigger`, with the chevron | ours kept: `size` (`"sm"` \| `"default"`, writes `data-size`) | `select-trigger` |
| `SelectValue` | `SelectValue` | `placeholder`, `maxLabels`, `getMoreLabel`; children may be a function of `{ value, label, labels, placeholder }` | `select-value` |
| `SelectValueIcon` | `SelectValueIcon` | new export | `select-value-icon` |
| `SelectClear` | `SelectClear` | new export | `select-clear` |
| `SelectContent` | `SelectContent` | `position="item-aligned"` (today's default) → `alignItemWithTrigger` (we default it `true` to keep the look); `align`, `side`, offsets; `keepMounted`. Renders the scroll arrows when not aligned (proposal) | `select-content` |
| `SelectInput` | `SelectInput` | new export | `select-input` (rule, confirm in DOM) |
| `SelectList` | `SelectList` | new export; replaces Radix's `Viewport` | `select-list` (rule, confirm in DOM) |
| `SelectEmpty` | `SelectEmpty` | new export | `select-empty` |
| `SelectStatus` | `SelectStatus` | new export | `select-status` |
| `SelectGroup` | `SelectGroup` | none | `select-group` (rule, confirm in DOM) |
| `SelectGroupLabel` | `SelectGroupLabel` | replaces today's `SelectLabel` | `select-group-label` (rule, confirm in DOM) |
| `SelectItem` | `SelectItem`, renders `SelectItemIndicator` and `SelectItemText` | `value` (`T`), `label`, `disabled`, `index` | `select-item` |
| `SelectItemText` | `SelectItemText` | new export | `select-item-text` |
| `SelectItemIcon` | `SelectItemIcon` | new export | `select-item-icon` |
| `SelectItemIndicator` | `SelectItemIndicator` | new export | `select-item-indicator` |
| `SelectSelectAll` | `SelectSelectAll` | new export (used by faceted) | `select-select-all` |
| `SelectSeparator` | `SelectSeparator` | none | `select-separator` (rule, confirm in DOM) |
| `SelectArrow` | `SelectArrow` | new export | `select-arrow` |
| `SelectScrollUpArrow` | `SelectScrollUpArrow` | replaces `SelectScrollUpButton` | `select-scroll-up-arrow` (rule, confirm in DOM) |
| `SelectScrollDownArrow` | `SelectScrollDownArrow` | replaces `SelectScrollDownButton` | `select-scroll-down-arrow` (rule, confirm in DOM) |

**Removed:**

| Removed | Replacement |
| --- | --- |
| `SelectLabel` (as a group label) | `SelectGroupLabel` |
| `SelectScrollUpButton` | `SelectScrollUpArrow` |
| `SelectScrollDownButton` | `SelectScrollDownArrow` |
| Radix `Viewport` (internal) | `SelectList` |
| Radix `Portal` (internal) | none |

**Classes that change:**

- Trigger: `data-[placeholder]:text-muted-foreground` → `data-placeholder:text-muted-foreground`;
  `data-[size=sm]:` stays (ours); `*:data-[slot=select-value]:` stays (the slot name is the same).
- Content: `max-h-(--radix-select-content-available-height)` → `max-h-(--available-height)`;
  `origin-(--radix-select-content-transform-origin)` → `origin-(--transform-origin)`;
  `min-w-(--radix-select-trigger-width)` → `min-w-(--anchor-width)`; the `position === "popper"` branch's
  `data-[side=*]:translate-*` → `side-*:` variants; `z-50` goes; animation as in the rules. Content keeps the
  browser's popover box; our classes override it.
- Items: `focus:bg-accent` → `data-highlighted:bg-accent`; `data-[disabled]:` → `data-disabled:`; the indicator shows
  from `data-selected`.

**Gotchas:**

- `value` is `null` when nothing is chosen; `T[]` with `multiple`. A consumer that used `""` as "none" passes `null`.
  Whether ui-sdk accepts `""` as an item value is unconfirmed; do not rely on it.
- `onValueChange` receives `(value, details)`; Radix gave a string.
- Native-select users move here; see the next row.
- Typeahead and keyboard selection follow `label` when given, else the text.

#### native-select.tsx → deleted; users move to select.tsx (L3)

**Builds on:** nothing; the file is deleted.

| Export today | Replacement |
| --- | --- |
| `NativeSelect` | `Select` + `SelectTrigger` + `SelectValue` + `SelectContent` from `select.tsx`. `size` → `SelectTrigger`'s `size` |
| `NativeSelectOption` | `SelectItem` (`value`, children as the label) |
| `NativeSelectOptGroup` | `SelectGroup` + `SelectGroupLabel` (`label` prop → the label's children) |

**Exports after the move:** none.

**Classes that change:** the wrapper `div` and the absolutely placed chevron go; the trigger draws its own.
`[data-slot=native-select]` selectors (if any) become `[data-slot=select-trigger]`.

**Gotchas (per consumer):**

- `onChange={e => set(e.target.value)}` → `onValueChange={v => set(v)}`; `v` is `T | null`.
- `PeopleTable` and `Groups` (three places) use an `<option value="">` as a placeholder. It becomes the `placeholder`
  prop and a `null` value.
- `MatchStep` has a "None" option with `value=""` that a person can pick back. A Select with no value cannot be picked
  back to empty from the list, so "None" needs its own value (a sentinel such as `"none"`) mapped to `null` at the
  edge, or a `SelectClear` (proposal; which one is a product call on what the person sees).
- `SheetChooser` passes `id`; give it to `SelectTrigger` so a `<label htmlFor>` still points at it, or use
  `SelectLabel` (unconfirmed which receives `id`).
- `Form.component.tsx` renders a native select for a field kind; it moves to `Select`.
- Tests: `People.test` checks `.type).toBe(NativeSelect)`; it must check `Select`. `FormHook.test` spies on
  `NativeSelect`; it must spy on `Select` or drive the control by role.
- A native select opened the OS picker on phones; ui-sdk's `presentation="sheet"` (or `"auto"`) gives a sheet on small
  screens (unconfirmed default).

#### toggle.tsx → toggle.tsx (L3)

`toggle.tsx` also absorbs `toggle-group.tsx`. This table covers every export after the merge.

**Builds on:** `@ui-sdk/react/toggle` (Toggle, ToggleIcon and ToggleGroup are in one module).

| Export | Wraps | Props that change | `data-slot` |
| --- | --- | --- | --- |
| `Toggle` | `Toggle` | ours kept: `variant` (`"default"` \| `"outline"`), `size` (`"default"` \| `"sm"` \| `"lg"`); inside a `ToggleGroup` it reads the group's `variant`, `size` and `spacing` from our context and writes `data-variant`, `data-size`, `data-spacing`. ui-sdk: `pressed`, `defaultPressed`, `onPressedChange(pressed, details)`, `value` (needed inside a group), `disabled`, `focusableWhenDisabled` | `toggle` |
| `ToggleIcon` | `ToggleIcon` | new export; `mirror` | `toggle-icon` |
| `ToggleGroup` | `ToggleGroup`, providing our context | ours kept: `variant`, `size`, `spacing`. ui-sdk: `value` (`T[]`), `defaultValue` (`T[]`), `onValueChange(value, details)`, `multiple`, `deselectable`, `disabled`, `orientation`, `loop` | `toggle-group` |
| `toggleVariants` | cva | `data-[state=on]:` classes become `data-pressed:` | n/a |

**Removed:** none from `toggle.tsx`. See `toggle-group.tsx` for `ToggleGroupItem`.

**Classes that change:** `data-[state=on]:bg-accent data-[state=on]:text-accent-foreground` → `data-pressed:bg-accent data-pressed:text-accent-foreground`.
`data-[spacing=0]:`, `data-[variant=outline]:` stay (ours). `group-data-[spacing=0]/toggle-group:` stays.

**Gotchas:**

- `onPressedChange` receives `(pressed, details)`.
- `React.useContext` for the group context keeps its oxlint disable comment, as today.

#### toggle-group.tsx → toggle.tsx (L3)

Merged into `toggle.tsx`. Every export is in the table above.

**Builds on:** `@ui-sdk/react/toggle`.

| Removed | Replacement |
| --- | --- |
| `ToggleGroup` (from this path) | `ToggleGroup` from `@inventory/ui/components/toggle` |
| `ToggleGroupItem` | `Toggle value="…"` inside the group |

**Classes that change:** `data-[state=on]:` → `data-pressed:` on items; the item's `data-slot="toggle-group-item"`
becomes the part's own `toggle`. Selectors on `[data-slot=toggle-group-item]` move to
`[data-slot=toggle-group] [data-slot=toggle]` (unconfirmed whether any exist).

**Gotchas:**

- `type="single"` and `type="multiple"` are removed. Single choice is the default (`multiple` false); multiple is
  `multiple`.
- Values are always arrays. A single group's `value="table"` becomes `value={["table"]}`, and `onValueChange` receives
  `["table"]` or `[]`.
- Radix single groups let the person deselect to `""`. To require one choice, pass `deselectable={false}`.
  `JobsReview` (two places) and `WorkList` (two places, one `orientation="vertical"`) are view switchers and want
  `deselectable={false}`; `ReviewFilters` may be a filter where empty means all (unconfirmed; read it before the move).

#### input-otp.tsx → otp-input.tsx (L3)

**Builds on:** `@ui-sdk/react/otp-input`.

| Export | Wraps | Props that change | `data-slot` |
| --- | --- | --- | --- |
| `OTPInput` | `OTPInput` | `value`, `defaultValue`, `onValueChange(value, details)`, `onValueCommit` (replaces `onComplete`), `maxLength`, `pattern`, `inputMode`, `textAlign`, `autoComplete`, `disabled`, `readOnly`, `required`, `name`, `form`; `id` and `aria-*` go to the hidden input | `otp-input` |
| `OTPInputGroup` | `OTPInputGroup` | none | `otp-input-group` |
| `OTPInputSlot` | `OTPInputSlot` | `index`; shows its character itself, no children | `otp-input-slot` |
| `OTPInputSeparator` | `OTPInputSeparator` | none | `otp-input-separator` |

**Removed:**

| Removed | Replacement |
| --- | --- |
| `InputOTP` | `OTPInput` |
| `InputOTPGroup` | `OTPInputGroup` |
| `InputOTPSlot` | `OTPInputSlot` |
| `InputOTPSeparator` | `OTPInputSeparator` |
| `containerClassName` prop | `className` on `OTPInput` (the root is the container) |
| the fake caret `div` read from `OTPInputContext` | CSS on `data-fake-caret` (`after:` pseudo-element with `animate-caret-blink`) |

**Classes that change:** `data-[active=true]:border-ring data-[active=true]:ring-…` → `data-active:border-ring data-active:ring-…`.
The caret: `data-fake-caret:after:absolute data-fake-caret:after:h-4 data-fake-caret:after:w-px data-fake-caret:after:bg-foreground data-fake-caret:after:animate-caret-blink`
(proposal). New attributes `data-filled` and `data-complete` can style filled slots and the finished code.
`has-disabled:opacity-50` on the container → `data-disabled:opacity-50` (unconfirmed that the root gets
`data-disabled`).

**Gotchas:**

- The import path changes from `@inventory/ui/components/input-otp` to `@inventory/ui/components/otp-input`.
- Focus: the hidden input holds focus; clicking a slot focuses it at that index.
- `onComplete` from the input-otp library → `onValueCommit` (unconfirmed that commit fires on completion).

#### calendar.tsx → calendar.tsx (L3)

Today built on react-day-picker; after the move on ui-sdk with ISO date strings.

**Builds on:** `@ui-sdk/react/calendar`; the conversions come from `packages/foundation/ui-system/ui/src/Dates.rules.ts`
(`isoDayOf(date)`, `dateOfIsoDay(iso)`, owned by L6).

| Export | Wraps | Props that change | `data-slot` |
| --- | --- | --- | --- |
| `Calendar` | `Calendar` with our default composition: header (`CalendarPrevious`, `CalendarHeading` or the selects, `CalendarNext`), then `CalendarGrid` > `CalendarWeekdays` + `CalendarWeeks` > `CalendarDay` | ours kept: `captionLayout` (`"label"` renders `CalendarHeading`; `"dropdown"` renders `CalendarMonthSelect` and `CalendarYearSelect`), `buttonVariant` (default `"ghost"`; styles prev/next and days with `buttonVariants`), `showOutsideDays` (default `true`, now a ui-sdk prop). ui-sdk: `mode` (`"single"` \| `"multiple"` \| `"range"`), `value`, `defaultValue`, `onValueChange(value, details)`, `month`, `defaultMonth` (`"2026-12"`), `onMonthChange`, `min`, `max`, `unavailable`, `disabled`, `readOnly`, `deselectable`, `months`, `pageBy`, `locale`, `weekStartsOn`, `weekdayFormat`, `monthFormat`, `fixedWeeks`, `today`, `timeZone`, `minDays`, `maxDays`. react-day-picker's `selected`/`onSelect` → `value`/`onValueChange`; `classNames`, `components`, `formatters` are removed | `calendar` |
| `CalendarPrevious` | `CalendarPrevious` | new export | `calendar-previous` |
| `CalendarNext` | `CalendarNext` | new export | `calendar-next` |
| `CalendarHeading` | `CalendarHeading` | new export | `calendar-heading` |
| `CalendarMonthSelect` | `CalendarMonthSelect` (a native `select`) | new export | `calendar-month-select` |
| `CalendarYearSelect` | `CalendarYearSelect` (a native `select`) | new export | `calendar-year-select` |
| `CalendarGrid` | `CalendarGrid` | new export; `offset` (for `months > 1`) | `calendar-grid` |
| `CalendarWeekdays` | `CalendarWeekdays` | new export; children function of the index | `calendar-weekdays` |
| `CalendarWeekday` | `CalendarWeekday` | new export; `index` | `calendar-weekday` |
| `CalendarWeeks` | `CalendarWeeks` | new export; children function of the cell | `calendar-week` (web.css names the week row; the container's slot is unconfirmed) |
| `CalendarDay` | `CalendarDay` | new export; `value` (ISO day). Ours: `buttonVariant` look | `calendar-day` |

**Removed:**

| Removed | Replacement |
| --- | --- |
| `CalendarDayButton` | `CalendarDay` |
| `classNames`, `components`, `formatters` props | composing the parts above; `locale`, `weekdayFormat`, `monthFormat` for text |
| `focusWhenFocused` `MutationObserver` in the day button | none: ui-sdk moves focus to the active day itself |

**Classes that change:** react-day-picker's class map (`rdp-*` keys, `[&>button]`, `aria-selected:`,
`data-[selected-single=true]:`, `data-[range-start=true]:`, `data-[range-middle=true]:`, `data-[range-end=true]:`,
`group-data-[focused=true]/day:`) → classes on `CalendarDay` read from `data-selected`, `data-today`, `data-outside`,
`data-unavailable`, `data-disabled`, `data-range-start`, `data-range-middle`, `data-range-end`, `data-preview`. The
`[--cell-size:…]` variable stays (ours).

**Gotchas:**

- **ISO strings.** Values are strings, not `Date`s: single `string | null`, multiple `string[]`, range
  `[start, end] | null`. Months are `"YYYY-MM"`.
- `data-grid-cell-variants` uses `mode="single"` with `selected`/`onSelect` on a `Date` and `defaultMonth` as a `Date`:
  it converts with `isoDayOf` going in and `dateOfIsoDay` coming out, and passes `defaultMonth={isoDayOf(d).slice(0, 7)}`
  (proposal; a month helper may belong in `Dates.rules.ts` too).
- `data-table-filter-menu` and `data-table-date-filter` use a range `{ from, to }`. ui-sdk's range is a tuple
  `[start, end]`; the filters map `from` to index 0 and `to` to index 1, and treat `null` as no range.
- Time zone: a `Date` built at local midnight and turned into an ISO day must not shift a day in negative offsets.
  This is why the helpers live in one place (L6).
- Focus: `autoFocus` on the calendar is removed. Inside a popover, pass `initialFocus` on `PopoverContent` to the
  selected day, for example a ref or selector to `[data-slot=calendar-day][data-selected]` (unconfirmed form).
- `CalendarMonthSelect` and `CalendarYearSelect` are native selects, so they look like the browser's unless styled.

## The kit, lanes L4, L5a and L5b

Every file below lives in `packages/foundation/ui-system/ui/src/components/`. In every table:

- "Wraps" names the ui-sdk part from `@ui-sdk/react/<entry>`, or says "markup" for our own element.
- "Props that change" lists only the differences from today. Our variant props that stay are listed as "kept".
- "data-slot" is the slot the element writes. A ui-sdk part writes its own slot, and we pass it none.

Every wrapper follows the spike's reference shape:

```ts
Omit<React.ComponentProps<typeof XPart>, "className"> & { readonly className?: string }
```

That means `className` is a string, `style` is an object, and `render` passes through. Markup parts that took `asChild` today now take `render` and are drawn with `renderElement(tag, props, render)` from `@ui-sdk/react/primitive`.

A wrapper that passed `data-slot="x"` to a ui-sdk part today loses it, because the part's own slot wins (parts-and-composition.md: "`data-slot` stay[s] the part's"). The same goes for a wrapper drawn through our `Button`. Each such case is called out below.

---

#### button.tsx → button.tsx (L4)

**Entry:** `@ui-sdk/react/button`. The spike already rewrote this file (60e3cdedf8, 725dff616f). It is described as it is now.

| Export | Wraps | Props that change | data-slot |
| --- | --- | --- | --- |
| `Button` | `Button` from `@ui-sdk/react/button` | `asChild` is gone; use `render`. `disabled?: boolean \| undefined` (defaults to `false`). New props from ui-sdk: `focusableWhenDisabled`, `pendingAnnouncement`, and pending while an `onClick` returns a Promise. Kept: `variant` (default, destructive, outline, secondary, ghost, link, quiet, hint, attention) and `size` (default, xs, sm, lg, icon, icon-xs, icon-sm, icon-lg, touch, icon-touch). The wrapper still writes `data-variant` and `data-size`. | `button` |
| `buttonVariants` | markup (cva) | none | — |

**Removed:** nothing. `asChild` becomes `render={<a …/>}` or `render={<Link …/>}`.

**Classes that change:** the button now carries `data-disabled` and `data-pending` (presence attributes). Style a disabled or pending button with `data-disabled:` / `data-pending:`. `disabled:` still works on a native button.

**Gotchas:**
- Any component that draws its part through our `Button` renders `data-slot="button"`, whatever slot it passes. The spike saw `<DialogClose render={<Button/>}>` render `button`, not `dialog-close`.
- An `onClick` that returns a Promise turns on pending. While pending, `data-pending` is set, the button is inert, and it announces `pendingAnnouncement`. An async `onClick` that should not block the button must not return its Promise.

---

#### button-group.tsx → button-group.tsx (L4)

**Entry:** plain markup, plus our `Separator` (see separator.tsx).

| Export | Wraps | Props that change | data-slot |
| --- | --- | --- | --- |
| `ButtonGroup` | markup `div role="group"` | none. Kept: `orientation` (horizontal, vertical) via `buttonGroupVariants`, written as `data-orientation`. | `button-group` |
| `ButtonGroupText` | markup `div` via `renderElement` | `asChild` → `render` | `button-group-text` |
| `ButtonGroupSeparator` | our `Separator` → `Separator` from `@ui-sdk/react/separator` | none (still `orientation`, default `vertical`) | `separator` (today `button-group-separator`; the part's slot wins) |
| `buttonGroupVariants` | markup (cva) | none | — |

**Removed:** nothing.

**Classes that change:**
- Selectors inside `buttonGroupVariants` that target `[data-slot=…]` children stay valid for our markup slots.
- A selector that targets `[data-slot=button-group-separator]` must change to `[data-slot=separator]`. None does today (unconfirmed: grep the cva string when editing).

**Gotchas:**
- Consumers are GridRow, GridBand and ReviewQueue (packages/review), and none uses `asChild`.
- A child `Button` keeps `data-slot="button"`, so a selector like `*:data-[slot=button]` still matches.

---

#### badge.tsx → badge.tsx (L4)

**Entry:** plain markup.

| Export | Wraps | Props that change | data-slot |
| --- | --- | --- | --- |
| `Badge` | markup `span` via `renderElement` | `asChild` → `render`. Kept: `variant` (default, secondary, destructive, outline, ghost, link), written as `data-variant`. | `badge` |
| `badgeVariants` | markup (cva) | none | — |

**Removed:** nothing.

**Classes that change:** none. The `[a&]:hover` and `aria-invalid:` classes stay.

**Gotchas:** the only consumer is GridBand (`variant="secondary"` / `"outline"`), and it does not use `asChild`.

---

#### breadcrumb.tsx → breadcrumb.tsx (L4)

**Entry:** plain markup.

| Export | Wraps | Props that change | data-slot |
| --- | --- | --- | --- |
| `Breadcrumb` | markup `nav aria-label="breadcrumb"` | none | `breadcrumb` |
| `BreadcrumbList` | markup `ol` | none | `breadcrumb-list` |
| `BreadcrumbItem` | markup `li` | none | `breadcrumb-item` |
| `BreadcrumbLink` | markup `a` via `renderElement` | `asChild` → `render` | `breadcrumb-link` |
| `BreadcrumbPage` | markup `span role="link" aria-current="page"` | none | `breadcrumb-page` |
| `BreadcrumbSeparator` | markup `li role="presentation"` | none | `breadcrumb-separator` |
| `BreadcrumbEllipsis` | markup `span` | none | `breadcrumb-ellipsis` |

**Removed:** nothing.

**Classes that change:** none.

**Gotchas:** `apps/inventory/src/web/Shell/Workspace.component.tsx:100` writes `<BreadcrumbLink asChild><Link …>label</Link></BreadcrumbLink>`. It becomes `<BreadcrumbLink render={<Link … />}>label</BreadcrumbLink>`.

---

#### item.tsx → item.tsx (L4)

**Entry:** plain markup, plus our `Separator`.

| Export | Wraps | Props that change | data-slot |
| --- | --- | --- | --- |
| `ItemGroup` | markup `div role="list"` | none | `item-group` |
| `ItemSeparator` | our `Separator` → `Separator` from `@ui-sdk/react/separator` | none (`orientation="horizontal"`) | `separator` (today `item-separator`; the part's slot wins) |
| `Item` | markup `div` via `renderElement` | `asChild` → `render`. Kept: `variant` (default, outline, muted) and `size` (default, sm), written as `data-variant` and `data-size`. | `item` |
| `ItemMedia` | markup `div` | none. Kept: `variant` (default, icon, image). | `item-media` |
| `ItemContent` | markup `div` | none | `item-content` |
| `ItemTitle` | markup `div` | none | `item-title` |
| `ItemDescription` | markup `p` | none | `item-description` |
| `ItemActions` | markup `div` | none | `item-actions` |
| `ItemHeader` | markup `div` | none | `item-header` |
| `ItemFooter` | markup `div` | none | `item-footer` |

**Removed:** nothing.

**Classes that change:**
- `group-has-data-[slot=item-description]/item:` and `has-data-[slot=…]` selectors on our markup slots stay valid.
- Any selector naming `item-separator` must change to `separator` (unconfirmed: none was seen).

**Gotchas:**
- The consumers are JobsReview, UploadOpen, OpenImport, TestAccountsCard and ReviewQueue. None uses `asChild`. They pass `variant`, `size`, `role` and `data-row-id`, all of which pass through.

---

#### marker.tsx → marker.tsx (L4)

**Entry:** plain markup.

| Export | Wraps | Props that change | data-slot |
| --- | --- | --- | --- |
| `Marker` | markup `div` via `renderElement` | `asChild` → `render`. Kept: `variant` (default, separator, border). | `marker` |
| `MarkerIcon` | markup | none | `marker-icon` |
| `MarkerContent` | markup | none | `marker-content` |
| `markerVariants` | markup (cva) | none | — |

**Removed:** nothing.

**Classes that change:** none.

**Gotchas:** no consumers. The port is mechanical.

---

#### attachment.tsx → attachment.tsx (L4)

**Entry:** plain markup, plus our `Button`.

| Export | Wraps | Props that change | data-slot |
| --- | --- | --- | --- |
| `AttachmentGroup` | markup | none | `attachment-group` |
| `Attachment` | markup `div` | Kept: the `state` prop (idle, uploading, processing, error, done). The attribute it writes is renamed from `data-state` to `data-status`. | `attachment` |
| `AttachmentMedia` | markup | none | `attachment-media` |
| `AttachmentContent` | markup | none | `attachment-content` |
| `AttachmentTitle` | markup | none | `attachment-title` |
| `AttachmentDescription` | markup | none | `attachment-description` |
| `AttachmentActions` | markup | none | `attachment-actions` |
| `AttachmentAction` | our `Button` | none | `button` (today `attachment-action`; the Button part's slot wins) |
| `AttachmentTrigger` | markup via `renderElement` | `asChild` → `render` | `attachment-trigger` |

**Removed:** nothing.

**Classes that change:** the acceptance `rg` forbids `data-[state=`.
- `data-[state=error]:…` → `data-[status=error]:…`
- `data-[state=idle]:…` → `data-[status=idle]:…`
- `group-data-[state=X]/attachment:…` → `group-data-[status=X]/attachment:…`

**Gotchas:**
- `data-status` is our own name, chosen because `data-state` must leave the tree (unconfirmed: a contract choice, not a ui-sdk name).
- A selector on `[data-slot=attachment-action]` must become `[data-slot=button]` scoped under `[data-slot=attachment-actions]`.
- No consumers.

---

#### bubble.tsx → bubble.tsx (L4)

**Entry:** plain markup.

| Export | Wraps | Props that change | data-slot |
| --- | --- | --- | --- |
| `BubbleGroup` | markup | none | `bubble-group` |
| `Bubble` | markup | none. Kept: `variant` and `align`. | `bubble` |
| `BubbleContent` | markup via `renderElement` | `asChild` → `render` | `bubble-content` |
| `BubbleReactions` | markup | none. Kept: `side` and `align`. It still writes `data-side` and `data-align`. | `bubble-reactions` |

**Removed:** nothing (`bubbleVariants` stays unexported).

**Classes that change:** none. The file has no `data-[side=` selector. Keep it that way: style `side` from the prop in the cva, not with `data-[side=…]:`, because the acceptance `rg` forbids that text.

**Gotchas:** no consumers.

---

#### direction.tsx → direction.tsx (L4)

**Entry:** plain function. No ui-sdk part. (`isRTL(el)` from `@ui-sdk/core` reads an element's computed direction. It is not needed here.)

| Export | Wraps | Props that change | data-slot |
| --- | --- | --- | --- |
| `useDirection` | markup (plain function, no React hook inside) | New signature: `useDirection(dir?: "ltr" \| "rtl"): "ltr" \| "rtl"`. It returns `dir` when given. Otherwise it returns `document.documentElement.dir === "rtl" ? "rtl" : "ltr"`, and `"ltr"` when `document` is undefined. | — |
| `type Direction` | type | `"ltr" \| "rtl"` (new export, so `use-data-grid.ts` stops writing `ReturnType<typeof useDirection>`) | — |

**Removed:**
- `DirectionProvider`: there is no replacement. Set `dir` on `<html>`, or pass `dir` where a component takes it.
- The Radix `Direction` re-export.

**Classes that change:** none.

**Gotchas:**
- The name keeps its `use` prefix so call sites do not change, but it is not a React hook. It is safe to call conditionally, and it uses no `useState` / `useContext`, so the atoms law holds.
- It does not re-render when `<html dir>` changes. That is fine for this app, which never switches direction live.
- Callers that pass a local override today with `DirectionPrimitive.useDirection(dirProp)` (the Dice files: file-upload, tour, action-bar) call `useDirection(dirProp)`.
- The data-table files (7) and `use-data-grid.ts` call `useDirection()`. These belong to L6. The API is unchanged for them; the import stays `@inventory/ui/components/direction`.

---

#### label.tsx → label.tsx (L4)

**Entry:** `@ui-sdk/react/label`.

| Export | Wraps | Props that change | data-slot |
| --- | --- | --- | --- |
| `Label` | `Label` from `@ui-sdk/react/label` (native `<label>`) | Only `htmlFor` and `debug` are its own. The Radix `onMouseDown` double-click guard is gone (unconfirmed: whether ui-sdk prevents text selection on double click). | `label` |

**Removed:** nothing.

**Classes that change:** none. `group-data-[disabled=true]:` and `peer-disabled:` are our own selectors and stay.

**Gotchas:**
- The consumers are VendorsForm, Authenticator, RecoveryHistory and ReviewQueue. ReviewQueue wraps a control inside the `Label`, which still names it natively.

---

#### separator.tsx → separator.tsx (L4)

**Entry:** `@ui-sdk/react/separator`.

| Export | Wraps | Props that change | data-slot |
| --- | --- | --- | --- |
| `Separator` | `Separator` from `@ui-sdk/react/separator` | Keeps the defaults `orientation="horizontal"` and `decorative={true}`. Decorative renders `role="none"`; non-decorative renders `role="separator"` with `aria-orientation`. | `separator` |

**Removed:** nothing.

**Classes that change:** none. `data-orientation` is still written with the value `horizontal` / `vertical`. Keep `data-[orientation=horizontal]:h-px` / `data-[orientation=vertical]:w-px`, and AppShell's `data-[orientation=vertical]:h-4`.

**Gotchas:**
- `ReviewToolbar.test` counts `[data-slot="separator"]`. The count is unchanged, because ButtonGroupSeparator, ItemSeparator and SidebarSeparator, the wrappers that now also render `separator`, are not rendered inside ReviewToolbar (unconfirmed: re-count in the test when L4 lands).
- Consumers: AppShell, OtherSignInMethods, ReviewToolbar.

---

#### accordion.tsx → accordion.tsx (L4)

**Entry:** `@ui-sdk/react/accordion`.

| Export | Wraps | Props that change | data-slot |
| --- | --- | --- | --- |
| `Accordion` | `Accordion` | `type="single" \| "multiple"` → `multiple?: boolean`. `value` / `defaultValue` are always arrays (`string[]`). `onValueChange(value: string[], details)`. Also `collapsible`, `disabled`, `keepMounted`, `hiddenUntilFound`. | `accordion` |
| `AccordionItem` | `AccordionItem` | `value`, `disabled`, `onOpenChange(open, details)`, `onOpenChangeComplete` | `accordion-item` |
| `AccordionTrigger` | `AccordionHeader` (h3) wrapping `AccordionTrigger`, plus our `ChevronDownIcon` | none for callers. The header is rendered inside the wrapper as today. | `accordion-trigger` (the header renders `accordion-header`) |
| `AccordionPanel` | `AccordionPanel` | `forceMount` → `keepMounted`. The inner padding div stays. | `accordion-panel` |

**Removed:** `AccordionContent` → `AccordionPanel`.

**Classes that change:**
- `[&[data-state=open]>svg]:rotate-180` → `[&[data-open]>svg]:rotate-180`
- `data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down` → `h-(--accordion-panel-height) overflow-hidden transition-[height] duration-200 ease-out data-starting-style:h-0 data-ending-style:h-0`
- `data-[disabled]` stays as a presence attribute.

**Gotchas:**
- A single-open accordion is `value={[x]}`, never `value={x}`, and "none open" is `[]`.
- Arrow, Home and End keys do nothing (ui-sdk accordion has no roving focus). Tab moves between triggers.
- The `animate-accordion-*` keyframes in `theme.css` become unused. L4 may delete them, since nothing else reads them.
- No consumers today.

---

#### collapsible.tsx → collapsible.tsx (L4)

**Entry:** `@ui-sdk/react/collapsible`.

| Export | Wraps | Props that change | data-slot |
| --- | --- | --- | --- |
| `Collapsible` | `Collapsible` | `open`, `defaultOpen`, `onOpenChange(open, details)`, `disabled` | `collapsible` |
| `CollapsibleTrigger` | `CollapsibleTrigger` | `asChild` → `render` | `collapsible-trigger` |
| `CollapsiblePanel` | `CollapsiblePanel` | `forceMount` → `keepMounted`. Also `hiddenUntilFound`. | `collapsible-panel` |

**Removed:** `CollapsibleContent` → `CollapsiblePanel`.

**Classes that change:**
- Any `data-[state=open|closed]` → `data-open` / `data-closed`. AgentRun's `group-data-[state=open]:rotate-90` → `group-data-open:rotate-90`; that is C5's file.
- The panel animates with `h-(--collapsible-panel-height) overflow-hidden transition-[height] data-starting-style:h-0 data-ending-style:h-0` where a height animation is wanted. Today's wrapper has none, so none is required.

**Gotchas:**
- BrowserHandoff:78 and TableAssistant:383 write `<CollapsibleTrigger asChild><Button …/></CollapsibleTrigger>`. Each becomes `<CollapsibleTrigger render={<Button …/>}>…</CollapsibleTrigger>`, and the rendered slot is `button`, not `collapsible-trigger` (rule from the spike; confirm in DOM).
- Both consumers rename `CollapsibleContent` → `CollapsiblePanel`.

---

#### tabs.tsx → tabs.tsx (L4)

**Entry:** `@ui-sdk/react/tabs`.

| Export | Wraps | Props that change | data-slot |
| --- | --- | --- | --- |
| `Tabs` | `Tabs` | `value: string \| null`, `defaultValue`, `onValueChange(value: string \| null, details)`, `orientation`, `activationMode` → `activation` (`"automatic" \| "manual"`), `loop`, `hiddenUntilFound` | `tabs` |
| `TabsList` | `TabsList` | none. Kept: `variant` (default, line) via `tabsListVariants`. | `tabs-list` |
| `TabsTab` | `TabsTab` | `value: string`, `disabled` | `tabs-tab` |
| `TabsPanel` | `TabsPanel` | `value: string`. `forceMount` → `keepMounted`. | `tabs-panel` |
| `tabsListVariants` | markup (cva) | none | — |

**Removed:**
- `TabsTrigger` → `TabsTab`
- `TabsContent` → `TabsPanel`

ui-sdk's `TabsIndicator` and `TabsTabIcon` are not exported by us. Add them only if a screen needs them.

**Classes that change:**
- `data-[state=active]:…` → `data-selected:…` (on the tab and its panel). `group-data-[state=active]` → `group-data-selected`.
- `data-[orientation=horizontal]:flex-col` and `group-data-[orientation=…]/tabs` stay, because `data-orientation` is written on every part.
- `data-[disabled]` → `data-disabled`.

**Gotchas:**
- `null` means no tab is selected. Code that narrows to `string` must handle `null`.
- No consumers outside the kit today. The stepper (L5a) is built on these parts and imports them from `@ui-sdk/react/tabs` directly, not through this file, so its own classes apply.

---

#### scroll-area.tsx → scroll-area.tsx (L4)

**Entry:** `@ui-sdk/react/scroll-area`.

| Export | Wraps | Props that change | data-slot |
| --- | --- | --- | --- |
| `ScrollArea` | composite: `ScrollArea` > `ScrollAreaViewport` > `ScrollAreaContent` > children, plus the scrollbars and `ScrollAreaCorner` | New: `scrollbars?: "vertical" \| "horizontal" \| "both"` (default `"vertical"`; our name, unconfirmed) chooses which scrollbars it renders, and `scrollbarClassName?: string` goes on each of them (our name, unconfirmed). Also `type` (default `"hover"`), `scrollHideDelay`, `stickToEnd`. | `scroll-area`. Inside: `scroll-area-viewport`, `scroll-area-content`, `scroll-area-scrollbar`, `scroll-area-thumb`, `scroll-area-corner` (rule, confirm in DOM for content and corner) |
| `ScrollAreaScrollbar` | `ScrollAreaScrollbar` + `ScrollAreaThumb` | `orientation` (vertical, horizontal) | `scroll-area-scrollbar` |

**Removed:** `ScrollBar` → `ScrollAreaScrollbar` for a free-standing use, or the composite's `scrollbars` prop.

**Classes that change:**
- A scrollbar shows only under `data-visible`, so it gets `opacity-0 transition-opacity data-visible:opacity-100`. Radix's `data-[state=visible]` classes go.
- `data-[orientation=vertical]:h-full data-[orientation=vertical]:w-2.5` style stays (ui-sdk writes `data-orientation` on the scrollbar; confirm in DOM).

**Gotchas:**
- The viewport keeps `data-slot="scroll-area-viewport"`. `Dom.browser.ts:61` reads that slot, so it must not change.
- WorkList:136-139 renders `<ScrollBar orientation="horizontal" className="hidden" />` as a child. ui-sdk lets content grow wide only when a horizontal scrollbar is mounted ("With one, the content grows as wide as it needs instead of wrapping"). It becomes `<ScrollArea scrollbars="horizontal" scrollbarClassName="hidden" className="w-full">`. Whether a `display: none` scrollbar still makes the content grow is unconfirmed; confirm in DOM. If it does not, use `scrollbarClassName="opacity-0 pointer-events-none"`.
- Children go inside `ScrollAreaContent`, never next to the scrollbars.
- Consumers: WorkList, GridRow, EditForm (`className` only).

---

#### aspect-ratio.tsx → aspect-ratio.tsx (L4)

**Entry:** plain markup. ui-sdk has no aspect-ratio entry.

| Export | Wraps | Props that change | data-slot |
| --- | --- | --- | --- |
| `AspectRatio` | markup `div` via `renderElement`, with `style={{ aspectRatio: ratio, ...style }}` | Kept: `ratio?: number` (default `1`). New: `render`. The Radix wrapper div (padding-bottom box) is gone, so the child sizes inside one div with CSS `aspect-ratio`. | `aspect-ratio` |

**Removed:** nothing.

**Classes that change:** none.

**Gotchas:**
- The DOM changes from Radix's two divs to one. A child that relied on `absolute inset-0` still works, because the div gets `relative` (unconfirmed: confirm in DOM).
- No consumers.

---

#### avatar.tsx → avatar.tsx (L4)

**Entry:** `@ui-sdk/react/avatar`.

| Export | Wraps | Props that change | data-slot |
| --- | --- | --- | --- |
| `Avatar` | `Avatar` | `onLoadingStatusChange(status, details)`. Kept: `size` (default, sm, lg), written as `data-size`. | `avatar` |
| `AvatarImage` | `AvatarImage` | none | `avatar-image` |
| `AvatarFallback` | `AvatarFallback` | `delayMs` → `delay` | `avatar-fallback` |
| `AvatarBadge` | markup `span` | none | `avatar-badge` |
| `AvatarGroup` | markup `div` | none | `avatar-group` |
| `AvatarGroupCount` | markup `div` | none | `avatar-group-count` |

**Removed:** nothing.

**Classes that change:**
- `group-data-[size=…]/avatar` stays, because `data-size` is ours.
- Any `data-[state=…]` on image or fallback → `data-[loading-status=loaded|error|loading|idle]` (ui-sdk writes `data-loading-status`).

**Gotchas:** the consumer is AppSidebar (L5b touches it for sidebar); the avatar import there is unchanged.

---

#### progress.tsx → progress.tsx (L4)

**Entry:** `@ui-sdk/react/progress`.

| Export | Wraps | Props that change | data-slot |
| --- | --- | --- | --- |
| `Progress` | composite: `Progress` > `ProgressTrack` > `ProgressIndicator` | `value: number \| null` (`null` is indeterminate). Also `min`, `max` (default 100), `format`, `locale`, `getValueLabel`. `className` goes on the root. The track carries the bar look. | `progress` (inside: `progress-track`, `progress-indicator`) |

ui-sdk's `ProgressLabel` and `ProgressValue` are not exported by us; the callers name the bar with `aria-label`.

**Removed:** nothing.

**Classes that change:**
- The indicator's inline `transform: translateX(-${100 - value}%)` goes. ui-sdk sets the indicator's width inline from `--progress-value`, so drop our transform style and `transition-all` on transform. Use `transition-[width]`.
- Indeterminate: style `data-indeterminate:` on the root or indicator. The unused `--animate-progress-slide` in `theme.css` may drive it (for example `group-data-indeterminate/progress:animate-progress-slide`).
- `data-complete` and `data-progressing` are available.

**Gotchas:**
- UploadProgress passes `value={null}` while the size is unknown. Today Radix showed an empty bar; ui-sdk sets `data-indeterminate` and, by its rule, gives no width. Give the indeterminate state a visible look, or it reads as 0 % (confirm on screen).
- ReviewQueue:707 passes a number and `className="h-1"`, and both pass through.

---

#### stepper.tsx → stepper.tsx (L5a)

**Entry:** `@ui-sdk/react/tabs`. Each step is a tab, and each step's content is a panel. The file shrinks from Dice UI's 1530 lines and its own store.

| Export | Wraps | Props that change | data-slot |
| --- | --- | --- | --- |
| `Stepper` | `Tabs` | `value: string`, `defaultValue`. `onValueChange(value: string, details)`: ours drops the `null` Tabs can give, so callers keep a `string`. `activationMode` → `activation`. Also `orientation` and `loop`. Kept, ours: `onValidate(value, direction)` (still dual, may return an Effect). It runs before a change and calls `details.cancel()` when it fails. Kept: `onValueComplete` and `disabled`. | `tabs` |
| `StepperList` | `TabsList` | none | `tabs-list` |
| `StepperItem` | markup `div` | Kept: `value`, `completed`, `disabled`. It writes `data-status` (inactive, active, completed), renamed from `data-state`. | `stepper-item` |
| `StepperTrigger` | `TabsTab` | It takes `value` from its `StepperItem`; callers pass none. `disabled` comes from the item. | `tabs-tab` |
| `StepperIndicator` | markup `div` | Kept: `children` as a function of the status (`"inactive" \| "active" \| "completed"`) | `stepper-indicator` |
| `StepperSeparator` | markup `div` | `forceMount` is gone (it always renders) | `stepper-separator` |
| `StepperTitle` | markup | none | `title` (kept as today) |
| `StepperDescription` | markup | none | `description` (kept as today) |
| `StepperContent` | `TabsPanel` | `value: string`. `forceMount` → `keepMounted`. | `tabs-panel` |
| `StepperPrev` | `Button` from `@ui-sdk/react/button` via our `Button` | `asChild` → `render` | `button` |
| `StepperNext` | `Button` from `@ui-sdk/react/button` via our `Button` | `asChild` → `render` | `button` |
| `useStepper` | our hook on an atom (no React state hook) | Returns `{ value, setValue(next), orientation }`; it reads the Stepper's context (unconfirmed: the exact fields a lane keeps) | — |
| `type StepperProps` | type | follows `Stepper` | — |

**Removed:**
- `onValueAdd`, `onValueRemove`, `dir` and `nonInteractive`: no consumer uses them. Direction comes from `<html dir>`.
- The Dice store (`useStore`) behind `useStepper`: `useStepper` is rewritten as above.

**Classes that change:**
- `data-[state=active]:…` / `data-[state=completed]:…` on the indicator and separator → `data-[status=active]:…` / `data-[status=completed]:…`, and `group-data-[state=…]/stepper-item` → `group-data-[status=…]/stepper-item`.
- On the trigger, `data-[state=active]` → `data-selected`.
- `data-[orientation=…]` stays (Tabs writes it on every part).

**Gotchas:**
- The step slots change from `stepper`, `stepper-list`, `stepper-trigger` and `stepper-content` to the Tabs slots. A test or selector reading `[data-slot=stepper-trigger]` must change to `[data-slot=tabs-tab]` under `[data-slot=stepper-item]`.
- Keyboard: Arrow keys move between steps (Tabs roving focus), and `activation="automatic"` changes the step on focus. ImportPage relies on clicking, so pass `activation="manual"` there to keep arrows from jumping steps (recommended; confirm with ImportPage).
- Consumers:
  - ImportPage.screen: `<Stepper value={step} onValueChange={go} aria-label=…>` + `StepperContent`. Its `go(value)` keeps a `string`.
  - ImportPageSteps: `StepperList id`, `StepperItem value disabled`, `StepperTrigger aria-label`, `StepperIndicator`, `StepperTitle`, `StepperSeparator`. It drops any `forceMount`.
  - Both files keep their call shapes except the removed props.

---

#### file-upload.tsx → file-upload.tsx (L5a)

**Entry:** `@ui-sdk/react/file-input` for picking, dropping and validation. Our upload logic (progress per file, `onUpload`, preview, metadata) stays as our own markup and atoms.

| Export | Wraps | Props that change | data-slot |
| --- | --- | --- | --- |
| `FileUpload` | `FileInput` | `value: File[]`, `defaultValue`. `onValueChange(files: File[], details: { added, removed, rejected, reason })`. `onFileValidate` → `validate(file, { accepted })`. `onFileReject` (dual `(file, message)`) → `onReject(rejected: FileRejection[], details)`, where each rejection is `{ file, reasons }`. `accept` (string or `string[]`), `maxFiles`, `maxSize`, `minSize`, `multiple`, `name`, `required`, `disabled`. `asChild` → `render`. Kept, ours: `onAccept(files)` (called with `details.added`), `onFileAccept`, `onUpload` (dual, Effect), `label`, `invalid`, `dir`. | `file-input` |
| `FileUploadDropzone` | `FileInputDropzone` | New: `target` (`"document"` to accept a drop anywhere) and `pasteTarget`. `data-dragging`, `data-drag-accept` and `data-drag-reject` are written by ui-sdk. | `file-input-dropzone` |
| `FileUploadTrigger` | `FileInputTrigger` | `asChild` → `render` | `file-input-trigger` |
| `FileUploadList` | `FileInputList` | `forceMount` is gone (ui-sdk renders the list for the current value). Kept: `orientation`. | `file-input-list` |
| `FileUploadItem` | `FileInputItem` | `value: File` | `file-input-item` |
| `FileUploadItemPreview` | markup | Its own `render` prop (dual `(file, fallback)`) is renamed `renderPreview` (our name, unconfirmed), because `render` is ui-sdk's element prop. | `file-upload-item-preview` |
| `FileUploadItemMetadata` | markup | Kept: `size` (it may use `formatFileSize` from `@ui-sdk/react/file-input`) | `file-upload-item-metadata` |
| `FileUploadItemProgress` | markup (or our `Progress`) | Kept: `variant` (linear, circular, fill) and `size`. `forceMount` is gone. | `file-upload-item-progress` |
| `FileUploadItemDelete` | `FileInputItemRemove` | `asChild` → `render` | `file-input-item-remove` |
| `FileUploadClear` | markup button (our `Button`) calling the controller to clear | `forceMount` is gone | `button` |
| `useFileUpload` | our hook on the FileInput controller and our upload atom (no React state hook) | Returns the files and their upload status (unconfirmed: the exact fields a lane keeps) | — |
| `type FileUploadProps` | type | follows `FileUpload` | — |

**Removed:**
- `onFileReject`'s `(file, message)` shape → `onReject(rejected[], details)`
- `onFileValidate` → `validate`
- `forceMount` on List, ItemProgress and Clear: these always render.
- The Dice store.

**Classes that change:**
- `data-[state=…]` with `animate-in/out` on the list → `data-starting-style:opacity-0 data-ending-style:opacity-0 transition-opacity`.
- The dropzone keeps `data-dragging:` and gains `data-drag-reject:` for a refused drag.
- `data-[disabled]` → `data-disabled`.
- The dropzone's own lookup `[data-slot="file-upload-trigger"]` → `[data-slot="file-input-trigger"]`.

**Gotchas:**
- Consumers:
  - UploadBox passes `ref`, `label`, `accept`, `maxFiles={1}`, `value={[]}`, `disabled`, `onAccept` and `onFileReject={dual(2, (file, why) => …)}`. It changes to `onReject={(rejected) => …}` and reads `rejected[0].file` and `rejected[0].reasons`. Its reason words come from `sayError` / our words, not ui-sdk's reason codes.
  - `uploadProgress.test` mocks `FileUpload` and reads `props.onAccept`. That keeps working because `onAccept` is kept.
- File Input tests need `userEvent.setup({ pointerEventsCheck: 0 })` (spike history).
- `value={[]}` keeps the input controlled and empty. `onValueChange` still fires with the picked files, and `onAccept` is called from it.
- The hidden input stays inside the `file-input` root. `inputInPicker(picker)` in UploadBox looks the input up under the root and must find it (confirm in DOM).

---

#### tour.tsx → tour.tsx (L5a)

**Entry:** `@ui-sdk/react/popover`, with `anchor` on `PopoverContent`. Each step is a popover anchored to its target in the top layer. `@floating-ui/react` and `createPortal` leave the file.

| Export | Wraps | Props that change | data-slot |
| --- | --- | --- | --- |
| `Tour` | markup `div` holding one controlled `Popover` | `open`, `defaultOpen`, `onOpenChange(open, details)`, `value: number`, `defaultValue`, `onValueChange(step: number)`. Kept: `onComplete`, `onSkip`, `spotlightPadding`, `autoScroll`, `scrollBehavior`, `scrollOffset`, `stepFooter`, `alignOffset`, `sideOffset`, `dir`. `modal` → Popover `modal` (`false \| true \| "trap-focus"`). `dismissible` → Popover `dismissible`. | `tour` |
| `TourStep` | `PopoverContent` with `anchor={target}` | `target` (an element, selector or rect, as Popover `anchor` takes), `side`, `align`, `sideOffset`, `alignOffset`, `collisionPadding`, `arrowPadding`. `forceMount` → `keepMounted`. Kept: `required`, `onStepEnter`, `onStepLeave`. | `popover-content` |
| `TourArrow` | `PopoverArrow` | none | `popover-arrow` |
| `TourHeader` | markup | none | `tour-header` |
| `TourTitle` | `PopoverTitle` (h2) | none | `popover-title` |
| `TourDescription` | `PopoverDescription` (p) | none | `popover-description` |
| `TourFooter` | markup | none | `tour-footer` |
| `TourClose` | `PopoverClose` | `asChild` → `render` | `popover-close` |
| `TourPrev` | our `Button` | `asChild` → `render` | `button` (today `tour-prev`) |
| `TourNext` | our `Button` | `asChild` → `render` | `button` (today `tour-next`) |
| `TourSkip` | our `Button` | `asChild` → `render` | `button` (today `tour-skip`) |
| `TourStepCounter` | markup | Kept: `format` | `tour-step-counter` |
| `TourSpotlight` | markup `div` (fixed, cut-out mask) | It writes `data-open` / `data-closed` instead of `data-state` | `tour-spotlight` |
| `TourSpotlightRing` | markup `div` | same as `TourSpotlight` | `tour-spotlight-ring` |
| `type TourProps` | type | follows `Tour` | — |

**Removed:**
- `TourPortal`: the popover already sits in the top layer. The spotlight renders inside `Tour` with `position: fixed`.
- `onEscapeKeyDown`, `onPointerDownOutside`, `onInteractOutside` → `onOpenChange(open, details)`, where `details.reason` is `escape-key` or `outside-press`; call `details.cancel()` to refuse.
- `onOpenAutoFocus` / `onCloseAutoFocus` → `initialFocus` / `finalFocus` on `TourStep`.
- `sticky`, `hideWhenDetached`, `avoidCollisions` and `collisionBoundary`: Popover does not take them. It flips and shifts itself, and closes with reason `anchor-hidden`.

**Classes that change:**
- Spotlight `data-[state=open]:animate-in data-[state=closed]:animate-out fade-*` → `transition-opacity starting:opacity-0 data-closed:opacity-0`. The popover's own enter and exit use `data-starting-style:` / `data-ending-style:`.
- `data-[side=…]:slide-in-from-*` on the step content goes. The acceptance `rg` forbids `data-[side=`. Pick the slide from the `side` prop in JS, or drop it.

**Gotchas:**
- One Popover stays open while `value` moves between steps. Each `TourStep` renders `PopoverContent` only for the active step, so only one anchored content is live.
- An `anchor` given as a selector resolves when the step opens. A target that is not yet in the DOM closes the step with reason `anchor-hidden`.
- jsdom tests call `stubTopLayer(window)` from `test/support/TopLayer.twin.ts`.
- No consumers.

---

#### action-bar.tsx → action-bar.tsx (L5a)

**Entry:** `@ui-sdk/react/toolbar`. The bar is a Toolbar rendered in place, still portalled to a fixed edge.

| Export | Wraps | Props that change | data-slot |
| --- | --- | --- | --- |
| `ActionBar` | `Toolbar` inside our fixed wrapper (kept: `ReactDOM.createPortal` into `portalContainer`, default `document.body`) | `open`, `onOpenChange(open)`. Kept: `align`, `alignOffset`, `side` (top, bottom), `sideOffset`, `portalContainer`, `dir`. `orientation` and `loop` go to Toolbar. New from Toolbar: `disabled`. | `toolbar` |
| `ActionBarSelection` | markup | none | `action-bar-selection` |
| `ActionBarGroup` | `ToolbarGroup` | none | `toolbar-group` |
| `ActionBarItem` | `ToolbarButton` with `render={<Button …/>}` | `onSelect(event)` → `onClick(event)`. Kept: our Button `variant` and `size`. New: `focusableWhenDisabled`. | `toolbar-button` (the rendered Button may write `button`; rule, confirm in DOM) |
| `ActionBarClose` | `ToolbarButton` with `render={<Button …/>}` | It calls `onOpenChange(false)` | `toolbar-button` (rule, confirm in DOM) |
| `ActionBarSeparator` | `ToolbarSeparator` | none | `toolbar-separator` |
| `type ActionBarProps` | type | follows `ActionBar` | — |

**Removed:**
- `onEscapeKeyDown`: the wrapper handles Escape itself and calls `onOpenChange(false)`.
- `ActionBarItem.onSelect` → `onClick`.

**Classes that change:**
- `animate-in fade-in data-[side=bottom]:slide-in-from-bottom-4 data-[side=top]:slide-in-from-top-4` → `transition-[opacity,translate] starting:opacity-0`, plus `starting:translate-y-4` or `starting:-translate-y-4` chosen from the `side` prop in JS. The acceptance `rg` forbids `data-[side=`.

**Gotchas:**
- Focus changes: the whole toolbar is one Tab stop, and Arrow keys move between items. Today each `ActionBarGroup` was its own tab stop. A group is no longer a separate stop.
- No consumers.

---

#### sortable.tsx → sortable.tsx (L5a)

**Entry:** core: `createReorder` from `@ui-sdk/core`. Built as a primitive with `definePrimitive` (name `sortable`) and `createParts` (see `node_modules/@ui-sdk/core/skills/ui-sdk/references/create-component.md`). `@dnd-kit/*` leaves.

| Export | Wraps | Props that change | data-slot |
| --- | --- | --- | --- |
| `Sortable` | the primitive's root: holds `createReorder`, renders no element | `value: T[]`, `onValueChange(items: T[], details: { reason: "drag" \| "move-key" \| "imperative" })`, `getItemValue(item: T): string`. `orientation`: `"vertical" \| "horizontal" \| "grid"` (today's `"mixed"` → `"grid"`). New: `disabled`, `label`. | — |
| `SortableContent` | primitive part `content` (the list) | `asChild` → `render`. Rendered as `role="list"` in handle mode. | `sortable-content` |
| `SortableItem` | primitive part `item` | `value: string`, `disabled`. `asHandle` kept: the whole item is the drag handle. `asChild` → `render`. It writes `data-dragging` and `--drag-x` / `--drag-y` while dragged. | `sortable-item` |
| `SortableItemHandle` | primitive part `item-handle` (a button taking keydown and pointerdown) | `asChild` → `render` | `sortable-item-handle` |

**Removed:**
- `SortableOverlay`: replaced by `createReorder`'s dragged copy (`preview: true`, drawn with `bindDragPreview` in the top layer, with a fixed-position fallback). `Sortable` turns `preview` on. A caller that rendered a custom overlay styles `[data-dragging]` instead.
- `strategy`, `onMove`, `flatCursor`, the `DndContextProps` spread and `withoutSlot`: no replacement. Keyboard and auto-scroll come from `createReorder`.

**Classes that change:** `data-dragging` stays (now a presence attribute from `createReorder`). Style the dragged copy with `[data-dragging]` and `opacity-50` on the source as today.

**Gotchas:**
- Keyboard: focus a handle, press Space to grab, use the Arrow keys to move, Space to drop, Escape to cancel. ui-sdk announces moves through `label` / `message`.
- The value order comes back through `onValueChange` only after the drop (`set`), not on every move (`draft`).
- Consumers are data-table-sort-menu and data-table-filter-menu (L6). Each:
  - drops `SortableOverlay`;
  - changes `SortableContent asChild` / `SortableItem asChild` / `SortableItemHandle asChild` to `render={…}`;
  - keeps `value`, `onValueChange` and `getItemValue`.
- Slot names under the primitive follow the rule `sortable-<part>` (rule, confirm in DOM).

---

#### sidebar.tsx → sidebar.tsx (L5b)

**Entry:** plain markup. It uses our `Drawer` (L1) for mobile and our `Tooltip` (`@ui-sdk/react/tooltip`) for collapsed labels.

| Export | Wraps | Props that change | data-slot |
| --- | --- | --- | --- |
| `SidebarProvider` | markup `div` with our context, state in an atom | It no longer renders `TooltipProvider delayDuration={0}`. Kept: `defaultOpen`, `open`, `onOpenChange`. | `sidebar-wrapper` |
| `Sidebar` | desktop: markup. Mobile: `Drawer` + `DrawerContent side={side} showCloseButton={false}` | Kept: `side` (left, right), `variant` (sidebar, floating, inset), `collapsible` (offcanvas, icon, none). Desktop writes `data-expanded` / `data-collapsed` (presence) instead of `data-state`, and still writes `data-collapsible`, `data-variant` and `data-side`. | desktop `sidebar`. Mobile: `drawer-content` (with `data-sidebar="sidebar"` and `data-mobile="true"` kept) |
| `SidebarTrigger` | our `Button` | none | `button` (today `sidebar-trigger`; keeps `data-sidebar="trigger"`) |
| `SidebarRail` | markup `button` | none | `sidebar-rail` |
| `SidebarInset` | markup `main` | none | `sidebar-inset` |
| `SidebarInput` | our `Input` | none | `input` (rule: the Input part's slot; confirm in DOM) |
| `SidebarHeader` | markup | none | `sidebar-header` |
| `SidebarFooter` | markup | none | `sidebar-footer` |
| `SidebarSeparator` | our `Separator` | none | `separator` (today `sidebar-separator`) |
| `SidebarContent` | markup | none | `sidebar-content` |
| `SidebarGroup` | markup | none | `sidebar-group` |
| `SidebarGroupLabel` | markup via `renderElement` | `asChild` → `render` | `sidebar-group-label` |
| `SidebarGroupAction` | markup `button` via `renderElement` | `asChild` → `render` | `sidebar-group-action` |
| `SidebarGroupContent` | markup | none | `sidebar-group-content` |
| `SidebarMenu` | markup `ul` | none | `sidebar-menu` |
| `SidebarMenuItem` | markup `li` | none | `sidebar-menu-item` |
| `SidebarMenuButton` | markup `button` via `renderElement`, inside `Tooltip` + `TooltipTrigger render={…}` when `tooltip` is set | `asChild` → `render`. Kept: `isActive`, `tooltip`, `variant`, `size`. The tooltip is `<Tooltip delay={0} disabled={state !== "collapsed" \|\| isMobile}>` (was `TooltipContent hidden=…`). | `sidebar-menu-button`. With a tooltip, the trigger part's slot may win: `tooltip-trigger` (rule, confirm in DOM) |
| `SidebarMenuAction` | markup `button` via `renderElement` | `asChild` → `render`. Kept: `showOnHover`. | `sidebar-menu-action` |
| `SidebarMenuBadge` | markup | none | `sidebar-menu-badge` |
| `SidebarMenuSkeleton` | markup with our `Skeleton` | none | `sidebar-menu-skeleton` |
| `SidebarMenuSub` | markup `ul` | none | `sidebar-menu-sub` |
| `SidebarMenuSubItem` | markup `li` | none | `sidebar-menu-sub-item` |
| `SidebarMenuSubButton` | markup `a` via `renderElement` | `asChild` → `render`. Kept: `size`, `isActive`. | `sidebar-menu-sub-button` |
| `useSidebar` | our hook on the atom | none (`state`, `open`, `setOpen`, `openMobile`, `setOpenMobile`, `isMobile`, `toggleSidebar`) | — |

**Removed:** nothing exported. Inside, `Sheet` / `SheetContent` → `Drawer` / `DrawerContent`, and `TooltipProvider` goes.

**Classes that change:** the acceptance `rg` forbids `data-[state=` and `data-[side=`.
- `group-data-[state=collapsed]` / `peer-data-[state=collapsed]` → `group-data-collapsed` / `peer-data-collapsed`, and `data-[state=expanded]` → `data-expanded`.
- `group-data-[side=left]` / `group-data-[side=right]` → `group-[[data-side=left]]:` / `group-[[data-side=right]]:`, or classes chosen from `side` in JS. `in-data-[side=…]` likewise.
- `[[data-side=left][data-state=collapsed]_&]` → `[[data-side=left][data-collapsed]_&]`. This arbitrary selector contains `data-side=` but not `data-[side=`, so it passes the `rg`.
- `data-[state=open]:` on SidebarMenuButton and SidebarMenuAction (a menu trigger's open state) → `data-open:` (Menu and Popover triggers write `data-open`).
- `[&>button]:hidden` on the mobile content becomes unnecessary with `showCloseButton={false}`.
- `data-[active=true]` stays (ours).

**Gotchas:**
- Tooltip delay: today SidebarProvider's `TooltipProvider delayDuration={0}` wraps the whole workspace (AppShell), so every tooltip in the app opens at 0 ms. Ruling 3 settles it: every `Tooltip` defaults to `delay={0}`, matching today.
- The mobile drawer gets swipe-to-close from ui-sdk.
- Consumers:
  - AppSidebar (`asChild isActive tooltip` on SidebarMenuButton, and `useSidebar`) changes `asChild` to `render={<Link …/>}`.
  - AppShell (`SidebarProvider`, `SidebarInset`, `SidebarTrigger`) is unchanged apart from classes reading `data-state`.

---

#### carousel.tsx → carousel.tsx (L5b)

**Entry:** `@ui-sdk/react/carousel`. `embla-carousel-react` leaves.

| Export | Wraps | Props that change | data-slot |
| --- | --- | --- | --- |
| `Carousel` | `Carousel` | `opts` and `plugins` → native props: `page` (from 1), `defaultPage`, `onPageChange(page, details)`, `onPageChangeComplete`, `align`, `slidesPerPage`, `loop`, `skipSnaps`, `dragFree`, `drag`, `disabled`, autoplay props. `setApi` → `controller` (from `createCarouselController`). Kept: `orientation`. | `carousel` |
| `CarouselContent` | composite: `CarouselViewport` > `CarouselContent` | Our outer overflow div becomes the viewport. `-ml-4` on the inner flex → `gap-4` on the content. | `carousel-content` (its viewport writes `carousel-viewport`) |
| `CarouselItem` | `CarouselItem` | `pl-4` goes (the gap is on the content). It writes `data-active` and `data-in-view`. | `carousel-item` |
| `CarouselPrevious` | `CarouselPrevious` with `render={<Button …/>}` | Kept: `variant` and `size`. It writes `data-disabled` and stays focusable. | `carousel-previous` (the rendered Button may write `button`; rule, confirm in DOM) |
| `CarouselNext` | `CarouselNext` with `render={<Button …/>}` | as Previous | `carousel-next` (as Previous) |
| `createCarouselController` | re-export from `@ui-sdk/react/carousel` | `next`, `previous`, `canNext`, `canPrevious`, `getPage`, `setPage`, `subscribe` | — |

**Removed:**
- `type CarouselApi` → the controller from `createCarouselController`.
- `opts`, `plugins`, `setApi` → as above.

**Classes that change:**
- `disabled:` on Previous / Next → `data-disabled:`.
- Orientation classes keep reading `data-orientation` (rule, confirm in DOM), or the prop.

**Gotchas:**
- `page` counts from 1, unlike embla's 0-based `selectedScrollSnap()`.
- Previous and Next stay focusable when disabled (`aria-disabled`).
- No consumers.

---

#### resizable.tsx → resizable.tsx (L5b)

**Entry:** `@ui-sdk/react/resizable`. `react-resizable-panels` leaves.

| Export | Wraps | Props that change | data-slot |
| --- | --- | --- | --- |
| `Resizable` | `Resizable` | `orientation` keeps its name (today react-resizable-panels v4 `Group` props). The layout callbacks become `onLayoutChange(layout, details)` / `onLayoutCommit(layout, details)`. Also `layout`, `defaultLayout`, `disabled`, `step`, `largeStep`, `autoSaveId`, `storage`. | `resizable` |
| `ResizablePanel` | `ResizablePanel` | `id`, `defaultSize`, `minSize`, `maxSize`, `collapsible`, `collapsedSize` | `resizable-panel` |
| `ResizableHandle` | `ResizableHandle` | Kept: `withHandle` (our grip markup inside). It needs an `aria-label`. | `resizable-handle` |

**Removed:** `ResizablePanelGroup` → `Resizable`.

**Classes that change:**
- On the group, `aria-[orientation=vertical]:flex-col` → `data-[orientation=vertical]:flex-col`. `data-orientation` is the group's direction on every part.
- The handle's `aria-[orientation=horizontal]:…` classes and `[&[aria-orientation=horizontal]>div]:rotate-90` stay valid, because the handle's `aria-orientation` is the cross axis, as before.
- New: `data-dragging:`, `data-hovering:`, `data-collapsed:`.

**Gotchas:**
- Give every handle a name (`aria-label`, for example "Resize sidebar").
- No consumers.

---

#### chart.tsx → chart.tsx (L5b)

**Entry:** plain markup on recharts. No ui-sdk part.

API unchanged: `ChartContainer`, `ChartTooltip`, `ChartTooltipContent`, `ChartLegend`, `ChartLegendContent`, `ChartStyle`, `type ChartConfig`. `data-slot` stays `chart`.

Internal swaps: none needed for ui-sdk. The file uses no Radix part, no `asChild` and no `animate-in/out`. Its `React.createContext` / `useContext` / `useId` stay under the kit's vendored exemption (no `useState`, `useMemo` or `useEffect`).

**Removed:** nothing.

**Classes that change:** none.

**Gotchas:** no consumers. Recharts stays a dependency.

---

#### message-scroller.tsx → message-scroller.tsx (L5b)

**Entry:** core: `createStickToBottom` from `@ui-sdk/core`. Built as a primitive with `definePrimitive` (name `message-scroller`) and `createParts`. `@shadcn/react` leaves.

| Export | Wraps | Props that change | data-slot |
| --- | --- | --- | --- |
| `MessageScroller` | primitive root `div` (holds `createStickToBottom`) | New: `initial` (`"bottom"` by default) and `threshold` (default 24 px). It writes `data-following`, `data-at-bottom` and `data-unseen` (presence, our names, unconfirmed). | `message-scroller` |
| `MessageScrollerViewport` | primitive part `viewport` (the scroller, `connect(scroller)`) | `data-autoscrolling` / `data-pending-scroll` → `data-following` (our name, unconfirmed) | `message-scroller-viewport` |
| `MessageScrollerContent` | primitive part `content` | none | `message-scroller-content` |
| `MessageScrollerItem` | primitive part `item` | `scrollAnchor` is gone | `message-scroller-item` |
| `MessageScrollerButton` | primitive part `button`, drawn with our `Button` | `direction` is gone (it only scrolls to the bottom: `scrollToBottom({ behavior: "smooth" })`). It writes `data-active` (presence) when not at the bottom. Kept: `variant` and `size`. | `message-scroller-button` (it may render `button`; rule, confirm in DOM) |

**Removed:**
- `MessageScrollerProvider`: the root holds the state.
- `useMessageScroller`, `useMessageScrollerScrollable` and `useMessageScrollerVisibility`: there is no replacement; read the attributes on the root. Add one hook later only if a screen needs it.
- `scrollAnchor` and the button's `direction` (scroll to top).

**Classes that change:**
- `data-[active=true]:…` / `data-[active=false]:…` → `data-active:…` / `not-data-active:…`.
- `data-[direction=…]` goes.
- `data-[autoscrolling=true]` → `data-following`.

**Gotchas:**
- On prepend, call `prepend()` before inserting older messages so the view holds its place.
- `release()` stops following, and a user scroll up does it too.
- No consumers.

---

#### sonner.tsx → toast.tsx (L5b)

**Entry:** `@ui-sdk/react/toast`. The spike already rewrote the file as `toast.tsx`. It is described as it is now.

| Export | Wraps | Props that change | data-slot |
| --- | --- | --- | --- |
| `Toaster` | `ToastRegion side="top" align="center"` (class `top-16 …`), whose child function renders a `Toast` with a lucide icon per type (hidden by `not-group-data-[type=x]/toast:hidden`), `ToastTitle` and `ToastDescription` (`empty:hidden`), `ToastAction`, and `ToastClose aria-label="Close"` | Takes no props (sonner's `theme`, `richColors`, `position`, `toastOptions` are gone). The colour comes from `data-[type=success\|error\|info\|warning\|loading]`. | `toast-region`. Inside: `toast`, `toast-title`, `toast-description`, `toast-action`, `toast-close` (rule, confirm in DOM) |
| `toast` | re-export of `toast` from `@ui-sdk/react/toast` | `toast(message, options)` returns a string id. `toast.success`, `.error`, `.info`, `.warning`, `.loading`, `.promise`, `.update(id, options)`, `.dismiss(id?)`, `.toasts()`, `.subscribe`. `action: { label, onAction(event, details), href?, dismiss? }` (was `{ label, onClick }`). `cancel: { label, onCancel }` (was `{ label, onClick }`). | — |

**Removed:**
- `sonner.tsx`: replaced by `toast.tsx`. The exports key `./components/sonner` → `./components/toast` (LZ only).
- The `sonner` dependency: L5b removes it once no file imports it.
- `toast.getHistory()` → `toast.toasts()`.
- Sonner's `ExternalToast` type → `ToastOptions` from `@ui-sdk/react/toast`. data-grid is inside the kit and may import it directly.

**Classes that change:**
- Sonner's `[data-sonner-toast]` / `group-[.toaster]` selectors go.
- Toasts style with `data-[type=…]`, `data-front`, `data-expanded` and `data-swiping`. The region has `data-side` and `data-align`.
- Enter and exit use `data-starting-style:` / `data-ending-style:`.

**Gotchas:**
- `Root.component.tsx` renders `<Toaster />` inside `<TooltipProvider delayDuration={300}>`. That provider goes with the tooltip lane (Tooltip defaults to `delay={300}`); `<Toaster />` stays.
- `@ui-sdk/react/toast` also exports a type named `Toaster` (from core). Never import that type next to our component.
- `packages/client/src/Toast.browser.ts` is the one consumer outside the kit that imports from `@ui-sdk/react/toast` directly. Its `reloadAction` and `ToastOptions.action` change from `{ label, onClick }` to `{ label, onAction }`, and its doc examples change from `toast.getHistory()` to `toast.toasts()`.
- About 17 source files import `toast` from `sonner`. Each switches to `@inventory/ui/components/toast` (or `@ui-sdk/react/toast` in packages/client). Ids are strings, not `string | number`.
- Tests: toast.md has no testing or mocking note. A test mocks the module specifier the code under test imports:
  - `vi.mock("@ui-sdk/react/toast")` for `packages/client` code and for kit files that import it directly (data-grid);
  - `vi.mock("@inventory/ui/components/toast")` for app and package code that imports through the kit.
  - The roughly 25 tests with `vi.mock("sonner")`, and the shared `apps/inventory/test/web/support/sonner.ts`, follow that rule. The support file should be renamed to `toast.ts` (unconfirmed: a lane choice), and its fake `toast` must expose `.success`, `.error`, `.info`, `.warning`, `.loading`, `.promise`, `.dismiss` and `.toasts`.
- jsdom tests that render `<Toaster />` call `stubTopLayer(window)` from `test/support/TopLayer.twin.ts` (unconfirmed: whether the toast region uses the top layer; harmless if not).

## The kit, lane L6

Part D of `goals/ui-sdk-migration/CONTRACT.md`. It covers lane L6's files only:

- fourteen components in `packages/foundation/ui-system/ui/src/components/`: alert, card, empty, field, input, input-group, kbd, message, pagination, skeleton, spinner, sticky-table, table and textarea;
- every file of `src/components/data-table/` (24), `src/components/data-grid/` (18) and `src/hooks/` (3);
- the two date helpers L6 adds to `ui/src/Dates.rules.ts`.

Paths below are relative to `packages/foundation/ui-system/ui/`.

### How lane L6 reads the rules

These repeat the orchestrator's decisions that L6's rows depend on. Where a row and this list disagree, the list wins.

1. **Wrapper type.** A wrapper over a ui-sdk part is typed `Omit<React.ComponentProps<typeof XPart>, "className"> & { readonly className?: string }`, plus our kept variants (`VariantProps<typeof xVariants>`). `style` is an object and `render` passes through. This is the pattern of the spike's `button.tsx`.
2. **`data-slot`.** We pass no `data-slot` to a ui-sdk part; the part's own slot wins. Our markup parts keep the slot they have today.
3. **`asChild` and `render`.** `asChild` is gone and `render` replaces it. A markup part that took `asChild` today renders through `renderElement(tag, props, render)` from `@ui-sdk/react/primitive`. No part in L6's fourteen component files takes `asChild` today, so they stay plain JSX. Whether every markup part should gain `render` anyway is (unconfirmed).
4. **Selectors.** Radix state selectors become ui-sdk presence attributes, as report 02 section 1.3 lists them:
   - `data-[state=open]` → `data-open`
   - `data-[state=checked]` → `data-checked`
   - `data-[state=selected]` → `data-selected`
   - `data-[disabled=true]` → `data-disabled`
   - `data-[invalid=true]` → `data-invalid`
5. **Popup CSS variables.**
   - `--radix-*-trigger-width` → `--anchor-width`
   - `--radix-*-content-available-width` → `--available-width`
   - `--radix-*-content-available-height` → `--available-height`
   - `--radix-*-transform-origin` → `--transform-origin`
6. **Animation.** tw-animate's `animate-in`/`animate-out`, `fade-*`, `zoom-*`, `slide-in-from-*` and `fill-mode-*` go. Popups animate as transitions on `data-starting-style` and `data-ending-style`. A non-popup element animates its mount with Tailwind's `starting:` variant. `animate-pulse` and `animate-spin` are Tailwind core and stay.
7. **Popups render in place.** Popups go to the top layer at their place in the DOM, with no portal. A popup opened from inside the grid is now a DOM descendant of the grid and of its cell. Every `contains`, `closest` and native (non-React) listener check in data-grid has to be re-read with that in mind. React synthetic events already bubbled through Radix's portals, so React handlers see no change.
8. **Toasts.** Kit files import `toast` from `@/components/toast` (`@inventory/ui/components/toast` outside the kit). They import `type ToastOptions` from `@ui-sdk/react/toast`; a kit file may import that type directly (unconfirmed allowance; the only stated outside exception is `Toast.browser.ts`). Actions are `{ label, onAction }` and cancels `{ label, onCancel }`.
9. **Tooltips.** Our `Tooltip` defaults to `delay={300}`. A Radix `delayDuration={n}` becomes `delay={n}` on that `Tooltip`.
10. **Direction.** `useDirection()` comes from `direction.tsx` and reads `document.documentElement.dir`. Passing `dir={dir}` to popups stays legal; it is a native attribute.
11. **Callback shapes.** ui-sdk callbacks take `(value, details)`. A one-argument handler written today still type-checks, but a handler that declares a narrower value type than ui-sdk's (for example `(value: SortDirection) => …` where ui-sdk passes `T | null`) does not; such handlers must take ui-sdk's type and narrow it.

---

### Components

#### alert.tsx → alert.tsx (L6)

Builds on: **plain markup**.

| Export | Wraps | Props that change | `data-slot` |
| --- | --- | --- | --- |
| `Alert` | markup `div` | none; `variant` (default, destructive) kept | `alert` |
| `AlertTitle` | markup `div` | none | `alert-title` |
| `AlertDescription` | markup `div` | none | `alert-description` |

- **Exports removed:** none.
- **Classes and selectors:** none change.
- **Gotchas:** `role="alert"` stays on `Alert`. Outside the kit, `FormHook.test.ts` reads `data-slot="alert-title"`, and report 03 lists `alert-title` among the slots read outside the kit, so that slot must not move.

#### card.tsx → card.tsx (L6)

Builds on: **plain markup**.

| Export | Wraps | Props that change | `data-slot` |
| --- | --- | --- | --- |
| `Card` | markup `div` | none | `card` |
| `CardHeader` | markup `div` | none | `card-header` |
| `CardTitle` | markup `div` | none | `card-title` |
| `CardDescription` | markup `div` | none | `card-description` |
| `CardAction` | markup `div` | none | `card-action` |
| `CardContent` | markup `div` | none | `card-content` |
| `CardFooter` | markup `div` | none | `card-footer` |

- **Exports removed:** none.
- **Classes and selectors:** none change. `has-data-[slot=card-action]` reads our own slot and stays valid.
- **Gotchas:** none.

#### empty.tsx → empty.tsx (L6)

Builds on: **plain markup**.

| Export | Wraps | Props that change | `data-slot` |
| --- | --- | --- | --- |
| `Empty` | markup `div` | none | `empty` |
| `EmptyHeader` | markup `div` | none | `empty-header` |
| `EmptyMedia` | markup `div` | none; `variant` (default, icon) and `data-variant` kept | `empty-icon` |
| `EmptyTitle` | markup `div` | none | `empty-title` |
| `EmptyDescription` | markup `div` | its props type becomes `React.ComponentProps<"div">` to match the `div` it renders (today it is typed as `"p"`) | `empty-description` |
| `EmptyContent` | markup `div` | none | `empty-content` |

- **Exports removed:** none.
- **Classes and selectors:** none change.
- **Gotchas:** the `EmptyDescription` type fix is the only edit. A caller passing a `p`-only prop would be the only break, and none is expected.

#### field.tsx → field.tsx (L6)

Builds on: **core: `@ui-sdk/react/field`** (`Field`, `FieldLabel`, `FieldDescription`, `FieldError`, `FieldSet`, `FieldLegend`, `FieldGroup`).

| Export | Wraps | Props that change | `data-slot` |
| --- | --- | --- | --- |
| `Field` | `Field` | gains ui-sdk's `name`, `disabled`, `invalid`; `orientation` (vertical, horizontal, responsive) and `data-orientation` kept; `role="group"` kept as a passed attribute (rule, confirm in DOM) | `field` |
| `FieldLabel` | `FieldLabel` | no longer wraps our radix `Label`. Inside a `Field`, `htmlFor` is wired by the part, so callers drop their `htmlFor`/`id` pairs. Whether a passed `htmlFor` survives is (unconfirmed). | `field-label` |
| `FieldTitle` | markup `div` | none | `field-label` (kept; the same slot as ui-sdk's `FieldLabel`, so a selector on `field-label` matches both, as today) |
| `FieldDescription` | `FieldDescription` | none; the part wires `aria-describedby` | `field-description` |
| `FieldSeparator` | markup `div` with our `Separator` | none | `field-separator`; inner `field-separator-content` |
| `FieldError` | `FieldError` | `errors?: ReadonlyArray<{ message?: string }>` (ours) kept, along with the `children`-or-`errors` content rule (`A.dedupeWith`). With content, it renders ui-sdk `FieldError` with `match` (true) and `role="alert"`. Without content, it renders `null`. | `field-error` |
| `FieldGroup` | `FieldGroup` | none | `field-group` |
| `FieldLegend` | `FieldLegend` | `variant` (legend, label) and `data-variant` kept | `field-legend` |
| `FieldSet` | `FieldSet` | gains ui-sdk's `disabled` | `field-set` |
| `FieldContent` | markup `div` | none | `field-content` |

- **Exports removed:** none. ui-sdk's `FieldControl` and `useFieldControl` are not re-exported, because `Input` and `Textarea` already register with the field.
- **Classes and selectors:**
  - `data-[invalid=true]:text-destructive` → `data-invalid:text-destructive`
  - `group-data-[disabled=true]/field:opacity-50` → `group-data-disabled/field:opacity-50`
  - `has-data-[state=checked]:border-primary` → `has-data-checked:border-primary`
  - `has-data-[state=checked]:bg-primary/5` → `has-data-checked:bg-primary/5`
  - `dark:has-data-[state=checked]:bg-primary/10` → `dark:has-data-checked:bg-primary/10`
- **Gotchas:**
  - **The invalid state moves to the root.** Today `Form.component.tsx` sets `aria-invalid` on `Input` by hand and pairs `FieldLabel htmlFor={id}` with `Input id`. Callers pass `invalid` on `Field` instead, and the part writes `aria-invalid` on the control. `FormHook.test.ts` expects `aria-invalid="true"` on the input, `role="alert"` and `data-slot="field-error"`. Those consumer edits belong to the consumer lanes; this row gives them the API.
  - **`FieldError` outside a `Field`.** `FormProblem` in `Form.component.tsx` renders one. With `match` (true) it should show, but its behaviour with no field context is (unconfirmed). If ui-sdk refuses it, `FieldError` falls back to markup `div role="alert" data-slot="field-error"` when no field context exists.
  - **`role="alert"` on `FieldError`.** ui-sdk's part may set a live-region role of its own. Our passed `role="alert"` is what the test reads (rule, confirm in DOM).
  - **Value shapes:** `errors` stays an array of objects with an optional `message`; an empty array renders nothing.

#### input.tsx → input.tsx (L6)

Builds on: **core: `@ui-sdk/react/input` (`Input`)**.

| Export | Wraps | Props that change | `data-slot` |
| --- | --- | --- | --- |
| `Input` | `Input` | `value?: string` and `defaultValue`; gains `onValueChange(value, details)` with reasons `input-change`, `clear-press`, `reset` and `imperative`; `controller` and `debug`. Native `onChange` still fires. `className` becomes `string`. | `input` |

- **Exports removed:** none. ui-sdk's `InputClear` is not exported (no caller needs it).
- **Classes and selectors:**
  - `aria-invalid:*` stays, because the part writes `aria-invalid` inside an invalid `Field`.
  - `file:*` classes stay.
  - New presence attributes are available for styling: `data-filled`, `data-disabled`, `data-readonly`, `data-required`.
- **Gotchas:**
  - `value` must be a string. A numeric `value` (for example `type="number"` fed a number) is converted with `String(n)` by the caller.
  - A `data-slot` passed by a caller (data-table's range filter passes `data-table-range-filter-min`) is dropped by the part.
  - Escape in a filled input clears it, per the docs' Clear Button section. Tested behaviour lists this under Input group, so whether a bare `Input` clears on Escape is (unconfirmed). A caller that handles Escape itself (the grid search) must check `details.reason`, or stop propagation, after this lands.

#### input-group.tsx → input-group.tsx (L6)

Builds on: **core: `@ui-sdk/react/input` (`InputGroup`, `Input`) and `@ui-sdk/react/textarea` (`Textarea`)**.

| Export | Wraps | Props that change | `data-slot` |
| --- | --- | --- | --- |
| `InputGroup` | `InputGroup` | none; the part focuses its field when its text is pressed | `input-group` |
| `InputGroupAddon` | markup `div` | `align` (inline-start, inline-end, block-start, block-end) and `data-align` kept; its own `onClick` focus handler (with the `e.target as HTMLElement` assertion) is deleted | `input-group-addon` |
| `InputGroupButton` | our `Button` | `size` (xs, sm, icon-xs, icon-sm) kept; `variant` defaults to ghost, kept | `button` (from `ButtonPart`) |
| `InputGroupText` | markup `span` | none | none (as today) |
| `InputGroupInput` | our `Input` | as `Input` | `input` (was `input-group-control`) |
| `InputGroupTextarea` | our `Textarea` | as `Textarea` | `textarea` (was `input-group-control`) |

- **Exports removed:** none.
- **Classes and selectors:**
  - `has-[[data-slot=input-group-control]:focus-visible]:*` → `has-[:is([data-slot=input],[data-slot=textarea]):focus-visible]:*`. ui-sdk's input-group docs suggest `:has(input:focus-visible)`; either works.
  - `has-[[data-slot][aria-invalid=true]]:*` stays, because the control still carries `aria-invalid`.
  - `group-data-[disabled=true]/input-group:opacity-50` → `group-data-disabled/input-group:opacity-50`.
  - Any `[data-slot=input-group-control]` selector inside the file → `[data-slot=input]` or `[data-slot=textarea]`.
- **Gotchas:**
  - Clicking an addon focuses the input, now through ui-sdk's group rather than our handler. That this covers clicks on an addon's padding as well as its text is (unconfirmed).
  - Escape clears a filled input inside a group (the tested behaviour). The data-table toolbar's global filter will therefore clear on Escape. That is a behaviour change to call out in the PR.

#### kbd.tsx → kbd.tsx (L6)

Builds on: **plain markup**.

| Export | Wraps | Props that change | `data-slot` |
| --- | --- | --- | --- |
| `Kbd` | markup `kbd` | none | `kbd` |
| `KbdGroup` | markup `kbd` | none | `kbd-group` |

- **Exports removed:** none.
- **Classes and selectors:** `[[data-slot=tooltip-content]_&]` stays valid, because ui-sdk's `TooltipContent` slot is `tooltip-content`.
- **Gotchas:** none.

#### message.tsx → message.tsx (L6)

Builds on: **plain markup**.

| Export | Wraps | Props that change | `data-slot` |
| --- | --- | --- | --- |
| `MessageGroup` | markup `div` | none | `message-group` |
| `Message` | markup `div` | none; `align` (start, end) and `data-align` kept | `message` |
| `MessageAvatar` | markup | none | `message-avatar` |
| `MessageContent` | markup `div` | none | `message-content` |
| `MessageHeader` | markup `div` | none | `message-header` |
| `MessageFooter` | markup `div` | none | `message-footer` |

- **Exports removed:** none.
- **Classes and selectors:** none change.
- **Gotchas:** if `MessageAvatar` composes our `Avatar`, it follows the avatar row's slot.

#### pagination.tsx → pagination.tsx (L6)

Builds on: **core: `@ui-sdk/react/pagination`**.

| Export | Wraps | Props that change | `data-slot` |
| --- | --- | --- | --- |
| `Pagination` | `Pagination` | gains `page`, `defaultPage`, `onPageChange(page, details)`, `pageCount` or `total` with `pageSize`, `siblings`, `boundaries`, `getHref`, `disabled` and `controller`. The default `aria-label="Pagination"` replaces today's lowercase `"pagination"`. | `pagination` (rule, confirm in DOM) |
| `PaginationList` | `PaginationList` | children may be `({ items }) => …` | `pagination-list` (rule, confirm in DOM) |
| `PaginationItem` | `PaginationItem` | none | `pagination-item` (rule, confirm in DOM) |
| `PaginationLink` | `PaginationLink` | `page: number` required; `isActive` removed (the part writes `data-current` and `aria-current="page"`); `size` kept and fed to `buttonVariants` | `pagination-link` |
| `PaginationPrevious` | `PaginationPrevious` | no `href` (it comes from root `getHref`); `size` kept | `pagination-previous` |
| `PaginationNext` | `PaginationNext` | as `PaginationPrevious` | `pagination-next` |
| `PaginationFirst` | `PaginationFirst` | new | `pagination-first` |
| `PaginationLast` | `PaginationLast` | new | `pagination-last` |
| `PaginationEllipsis` | `PaginationEllipsis` | none | `pagination-ellipsis` (rule, confirm in DOM) |

- **Exports removed:**
  - `PaginationContent` → `PaginationList`.
  - `PaginationLink`'s `isActive` prop → the root's `page` drives `data-current`.
- **Classes and selectors:**
  - The active look (today `buttonVariants({ variant: isActive ? "outline" : "ghost" })`) becomes ghost classes plus `data-current:` outline classes, for example `data-current:border data-current:bg-background data-current:shadow-xs`.
  - `data-active` → `data-current`.
  - Previous, next, first and last style their disabled state on `data-disabled`.
- **Gotchas:**
  - **Disabled buttons stay focusable.** Previous, next, first and last carry `data-disabled` and `aria-disabled` and remain focusable.
  - **Element type.** These parts are buttons without `getHref` and links with it.
  - **Ellipsis.** The part writes "…" and `aria-hidden`, so today's sr-only "More pages" text is dropped.
  - **Icons.** Previous and next keep their chevron icons and visible text as children.
  - **Value shapes:** `page` is a 1-based number (unconfirmed base; read `paginationRange` before wiring).
  - **Callers.** No consumer of `pagination.tsx` was found; data-table builds its own pagination from buttons (unconfirmed: re-run `rg "components/pagination"` before the rewrite).

#### skeleton.tsx → skeleton.tsx (L6)

Builds on: **plain markup**.

| Export | Wraps | Props that change | `data-slot` |
| --- | --- | --- | --- |
| `Skeleton` | markup `div` | none | `skeleton` |

- **Exports removed:** none.
- **Classes and selectors:** none; `animate-pulse` is Tailwind core.
- **Gotchas:** `PageHeader.test.ts` checks this markup exactly. Do not touch the element, slot or class string.

#### spinner.tsx → spinner.tsx (L6)

Builds on: **plain markup**.

| Export | Wraps | Props that change | `data-slot` |
| --- | --- | --- | --- |
| `Spinner` | markup (`Loader2Icon`, `role="status"`, `aria-label="Loading"`) | none | as today |

- **Exports removed:** none.
- **Classes and selectors:** none; `animate-spin` is Tailwind core.
- **Gotchas:** none.

#### sticky-table.tsx → sticky-table.tsx (L6)

Builds on: **plain markup** (over our `table.tsx`).

**API unchanged.** Every export keeps its name, props and slot:

- `StickyTableFrame` (`sticky-table-frame`, `role="region"`, `label`, `framed`)
- `StickyTable` (passes `data-slot="sticky-table"` to our markup `Table`, which is ours, so rule 2 does not drop it)
- `StickyTableRow`, `StickyTableColumn`, `StickyTableRowHeader`, `StickyTableCell`, `StickyTableBand`, `StickyTableFill`
- `StickyTableBody` and `StickyTableHeader` (aliases of `TableBody` and `TableHeader`)

**Internal swaps:** any `data-[state=selected]` on a row → `data-selected`, as in `table.tsx`. It has no Radix selector today.

- **Gotchas:** `sticky-table-frame` is read outside the kit (report 03). The `React.useContext(Inset)` read under its oxlint disable is untouched.

#### table.tsx → table.tsx (L6)

Builds on: **plain markup**.

| Export | Wraps | Props that change | `data-slot` |
| --- | --- | --- | --- |
| `Table` | markup `div` wrapping `table` | none | `table-container` (outer), `table` |
| `TableHeader` | markup `thead` | none | `table-header` |
| `TableBody` | markup `tbody` | none | `table-body` |
| `TableFooter` | markup `tfoot` | none | `table-footer` |
| `TableRow` | markup `tr` | callers mark selection with `data-selected=""` instead of `data-state="selected"` | `table-row` |
| `TableHead` | markup `th` | none; `data-[sticky=end]` classes stay (our attribute) | `table-head` |
| `TableCell` | markup `td` | none | `table-cell` |
| `TableCaption` | markup `caption` | none | `table-caption` |

- **Exports removed:** none.
- **Classes and selectors:** `data-[state=selected]:bg-muted` → `data-selected:bg-muted` on `TableRow`.
- **Gotchas:**
  - `table-container` is read outside the kit (report 03) and in `data-table.tsx`, so it must not move.
  - Every caller that passes `data-state="selected"` to `TableRow` changes with it. `data-table.tsx` is L6's; the others are their own lanes' (find them with `rg 'data-state=\{?"?selected'`).

#### textarea.tsx → textarea.tsx (L6)

Builds on: **core: `@ui-sdk/react/textarea` (`Textarea`)**.

| Export | Wraps | Props that change | `data-slot` |
| --- | --- | --- | --- |
| `Textarea` | `Textarea` | `value?: string`; gains `autoResize`, `submitShortcut` and `onSubmit(value, details)`. Native `onChange` still fires. `className` becomes `string`. | `textarea` |

- **Exports removed:** none.
- **Classes and selectors:**
  - `field-sizing-content` stays.
  - `aria-invalid:*` stays.
- **Gotchas:**
  - **`onSubmit` changes meaning.** It is ui-sdk's submit-shortcut callback with `(value, details)`, no longer the native form event. A caller that passed `onSubmit` expecting a `FormEvent` breaks at the type level, which is the intended signal.
  - **Auto-resize.** Keep `autoResize` unset while `field-sizing-content` does the job. Whether to switch to `autoResize` (for browsers without `field-sizing`) is a call to make in the DOM (unconfirmed).

---

### data-table (`src/components/data-table/`)

#### data-table-config.ts → data-table-config.ts (L6)

API unchanged; internal swaps: none (it imports no kit part).

#### data-table-features.ts → data-table-features.ts (L6)

API unchanged; internal swaps: none.

#### data-table-filters.ts → data-table-filters.ts (L6)

API unchanged; internal swaps: none. Filter values for dates stay millisecond timestamps (they are what the URL holds); the ISO conversion happens only at the calendar's edge (see `data-table-date-filter.tsx` and `data-table-filter-menu.tsx`).

#### data-table-parsers.ts → data-table-parsers.ts (L6)

API unchanged; internal swaps: none.

#### data-table-state.ts → data-table-state.ts (L6)

API unchanged; internal swaps: none.

#### data-table-types.ts → data-table-types.ts (L6)

API unchanged; internal swaps: none. If a type re-exports `react-day-picker`'s `DateRange`, that re-export goes, together with the dependency's last use in the kit (unconfirmed: none found in this file).

#### data-table-utils.ts → data-table-utils.ts (L6)

API unchanged; internal swaps: none.

#### format.ts → format.ts (L6)

API unchanged; internal swaps: none.

#### id.ts → id.ts (L6)

API unchanged; internal swaps: none.

#### data-table-cards.tsx → data-table-cards.tsx (L6)

API unchanged; internal swaps: none (no kit part imported).

#### data-table-records.tsx → data-table-records.tsx (L6)

API unchanged; internal swaps: none. It imports `useDataTable` and the `ContentWidth` atoms only.

#### data-table-column-header.tsx → data-table-column-header.tsx (L6)

API unchanged.

**Internal swaps:**

- **Menu parts.**
  - `DropdownMenu` → `Menu`
  - `DropdownMenuTrigger` → `MenuTrigger`
  - `DropdownMenuContent` → `MenuContent`
  - `DropdownMenuCheckboxItem` → `MenuCheckboxItem`
  - All come from `@/components/menu`.
- **`MenuContent`.** It keeps `align="start"` and `sideOffset={0}`. Its class changes:
  - `min-w-(--radix-dropdown-menu-trigger-width)` → `min-w-(--anchor-width)`
  - `data-closed:fill-mode-forwards` is dropped.
- **Trigger class.** `data-[state=open]:bg-accent` → `data-open:bg-accent`.
- **Each `MenuCheckboxItem` gains a `value`:** `"asc"`, `"desc"` or `"hide"` (ui-sdk requires one).
  - `onClick` → `onCheckedChange(checked, details)`.
  - Pass `closeOnSelect` (true) to keep Radix's close-on-select, because ui-sdk checkbox items stay open by default.
- **Gotchas:** focus returns to the trigger on close by ui-sdk's default `finalFocus="trigger"`, matching today. Any `[data-slot=dropdown-menu-trigger]` read elsewhere becomes `[data-slot=menu-trigger]` (see `data-table.tsx`).

#### data-table-date-filter.tsx → data-table-date-filter.tsx (L6)

API unchanged (the column's filter value stays millisecond timestamps).

**Internal swaps:**

- **Calendar.** It moves to `@/components/calendar` on `@ui-sdk/react/calendar`.
  - **Range:** `mode="range"`, `value={[isoDayOf(new Date(from)), isoDayOf(new Date(to))]}` or `null`. The handler is `onValueChange((value) => …)`: `null` clears the filter; `[start, end]` maps each through `dateOfIsoDay`, then `.getTime()`. Today's rule stays: when both ends fall on one day, the filter is that single number.
  - **Single:** `mode="single"`, `value={isoDayOf(new Date(ms))}` or `null`; `onValueChange` maps `string | null` the same way.
  - **Removed:** `selected`, `onSelect` and `react-day-picker`'s `DateRange` type.
- **Month dropdowns.** `captionLayout="dropdown"` follows the calendar row. Whether ui-sdk's calendar has a month and year select is (unconfirmed); without one, the caption becomes previous and next buttons, which is a visible change.
- **Popover.**
  - `PopoverTrigger asChild` + `Button` → `PopoverTrigger render={<Button … />}`.
  - `PopoverContent dir={dir} align="start"` stays.
- **Separator.** Today's `data-vertical:h-4` matches nothing; it becomes `data-[orientation=vertical]:h-4` (ui-sdk writes `data-orientation`).
- **Gotchas:**
  - Local-day semantics: `isoDayOf` reads the local calendar day and `dateOfIsoDay` returns local midnight. A range end therefore filters from local midnight, as today's `Date` did.
  - An invalid ISO string from `dateOfIsoDay` (`O.none()`) leaves the filter unchanged.

#### data-table-faceted-filter.tsx → data-table-faceted-filter.tsx (L6)

API unchanged.

**Internal swaps:**

- **Faceted parts.** `Faceted`, `FacetedTrigger`, `FacetedContent`, `FacetedValue`, `FacetedBadge` and `FacetedClear` follow the `faceted.tsx` row, which belongs to L2 (built on combobox `multiple` or select `multiple`).
  - `FacetedTrigger asChild` + `Button` → `render={<Button … />}`.
  - `FacetedContent dir={dir}` stays.
- **Value shapes.** `onValueChange` takes faceted's new type: `string[]` when `multiple`, `string | null` otherwise, in place of today's `string | string[] | undefined`. The column filter maps an empty array or `null` to `undefined` (no filter), as today.
- **Gotchas:** `FacetedValue`'s render-function child, the badge count and the clear action keep their behaviour only if L2 keeps those parts. Where L2 renames one, this file follows its row.

#### data-table-filter-menu.tsx → data-table-filter-menu.tsx (L6)

API unchanged.

**Internal swaps:**

- **Sortable** (the primitive on `createReorder`).
  - `Sortable value onValueChange getItemValue` stays.
  - `SortableContent asChild` → no `SortableContent` part. The list element is the `Sortable` root, or a plain element inside it; whether `Sortable` keeps a content part is (unconfirmed).
  - `SortableItem id value asChild` → `SortableItem value render={…}`. The `id` is dropped unless the primitive asks for it.
  - `SortableItemHandle asChild` → `render`.
  - `SortableOverlay` stays only if the primitive has it.
- **Popover.**
  - `Popover open onOpenChange` stays; the handler may take `(open, details)`.
  - `PopoverTrigger asChild` → `render`.
  - `PopoverContent` class: `max-w-(--radix-popover-content-available-width)` → `max-w-(--available-width)`.
- **Select.**
  - `SelectContent`: delete `position="popper"` and `id`.
  - Class: `min-w-(--radix-select-trigger-width)` → `min-w-(--anchor-width)`.
  - `Select onValueChange` guards `null`.
  - Pass `items` (or `itemToLabel`) so the trigger shows the operator's label before the list first opens (unconfirmed need).
- **Faceted.** `open`, `onOpenChange` and `onValueChange` follow L2's faceted row.
- **Calendar.**
  - `getFilterDates` and `getFilterDateValue` keep returning milliseconds. The calendar is fed `isoDayOf(new Date(ms))`; its `onValueChange` maps back through `dateOfIsoDay(…).getTime()`.
  - Range values are `[start, end] | null`; single values are `string | null`.
- **IDs.** The `aria-controls`/`id` pairs between triggers and contents are deleted, because the parts wire them.
- **Gotchas:**
  - Focus: when the popover closes, ui-sdk returns focus to its trigger. A filter row removed while open loses its trigger; pass `finalFocus` pointing at the add-filter button there (unconfirmed need).
  - The popover renders inside the toolbar's DOM now, so keyboard events from inputs inside it bubble natively to the toolbar. React handlers saw this already through portals.

#### data-table-frame-skeleton.tsx → data-table-frame-skeleton.tsx (L6)

API unchanged; internal swaps: none beyond `Skeleton` and `Table*` keeping their markup. Slot `data-table-skeleton` (ours) stays.

#### data-table-skeleton.tsx → data-table-skeleton.tsx (L6)

API unchanged; internal swaps: none. It uses `Skeleton` and `Table*` (markup, unchanged). Slot `data-table-skeleton` stays.

#### data-table-pagination.tsx → data-table-pagination.tsx (L6)

API unchanged. It does not use `pagination.tsx`; its first, previous, next and last buttons stay our `Button`.

**Internal swaps:**

- **Select.**
  - `value={`${pageSize}`}` stays a string.
  - `onValueChange` guards `null`: `(value) => { if (value !== null) table.setPageSize(Number(value)) }`, written with `O.fromNullishOr` per house style.
- **`SelectValue`.**
  - `placeholder={pageSize}` (a number today) → `placeholder={String(pageSize)}`; ui-sdk's `placeholder` is `string`.
  - Pass `items={pageSizeOptions.map(String)}` so the trigger shows the size before the list opens (unconfirmed need).
- **`SelectContent`.** `side="top"` stays.
- **Gotchas:** none beyond the `null` guard.

#### data-table-range-filter.tsx → data-table-range-filter.tsx (L6)

API unchanged.

**Internal swaps:**

- **`Input`.**
  - `value` must be a string; numbers go through `String(n)`, and an empty value is `""`.
  - `onChange` still fires; no move to `onValueChange` is needed.
- **Slots.** `data-slot="data-table-range-filter-min"` and `-max` are dropped by the part. Nothing reads them (report 03); if a hook is wanted, use `data-name="min"` and `data-name="max"`.
- **Gotchas:** Escape may clear a filled input (see the `input.tsx` row).

#### data-table-slider-filter.tsx → data-table-slider-filter.tsx (L6)

API unchanged.

**Internal swaps:**

- **Popover.**
  - `PopoverTrigger asChild` → `render`.
  - `PopoverContent dir={dir} align="start"` stays.
  - `onOpenChange` may take `(open, details)`.
- **Inputs.** `InputGroup` and `InputGroupInput type="number"` take string `value`s (`String(n)`).
- **Slider.**
  - `Slider value={range} onValueChange` receives `number | number[]`. The handler narrows with `Array.isArray` (or `A.isArray`) and keeps a two-number range.
  - Use `onValueCommit` if the filter should apply on release (today it applies on change; keep on change).
- **Label.** `Label htmlFor={sliderId}` no longer targets anything (the slider root is a group). Remove it and give each thumb an `aria-label` ("Minimum", "Maximum"), or follow the `slider.tsx` row if our `Slider` renders thumbs itself. Clicking a range label focuses its first thumb.
- **Atoms.** `useAtom`, `oneTimer` and `pageRuntime` are untouched.

#### data-table-sort-menu.tsx → data-table-sort-menu.tsx (L6)

API unchanged.

**Internal swaps:**

- **Sortable.** Same as `data-table-filter-menu.tsx`: drop `asChild` and `SortableContent`; `SortableItem value render`; `SortableItemHandle render`.
- **Popover.**
  - `PopoverTrigger asChild` → `render`.
  - Class: `max-w-(--radix-popover-content-available-width)` → `max-w-(--available-width)`.
- **Faceted.** On `FacetedContent`: `min-w-(--radix-popover-trigger-width)` → `min-w-(--anchor-width)`. Props follow L2's row.
- **Select.**
  - On `SelectContent`: `min-w-(--radix-select-trigger-width)` → `min-w-(--anchor-width)`; drop `position` and `id`.
  - `onValueChange={(value: SortDirection) => …}` → `(value) => …` taking ui-sdk's `string | null` and narrowing to `SortDirection` with a schema guard or `LiteralKit`'s `is`. No type assertion.
  - Pass `items` with labels "Asc"/"Desc" so the trigger shows them (unconfirmed need).
- **IDs.** `aria-controls`/`id` pairs are deleted.

#### data-table-toolbar.tsx → data-table-toolbar.tsx (L6)

API unchanged.

**Internal swaps:**

- **Inputs.**
  - `Input value={globalFilter} onChange` stays; `readFilterInputValue` already returns a string.
  - `InputGroup`, `InputGroupInput`, `InputGroupAddon align="inline-end"` and `InputGroupText` follow the `input-group.tsx` row.
  - The addon's click-to-focus now comes from ui-sdk's group.
- **View options.** `DataTableViewOptions align="end"` stays.
- **Gotchas:** Escape in the filled global filter clears it (ui-sdk input group); call it out as a behaviour change.

#### data-table.tsx → data-table.tsx (L6)

API unchanged. Its own `onEscapeKeyDown` prop on the grid wrapper is our API, not Radix's, and stays.

**Internal swaps:**

- **Row selection.**
  - `TableRow data-state={isSelected ? "selected" : undefined}` → `data-selected={isSelected ? "" : undefined}`.
  - Cell class `group-data-[state=selected]/row:bg-muted` → `group-data-selected/row:bg-muted`.
- **Menu trigger.** `has-[>[data-slot=dropdown-menu-trigger]]:p-0` → `has-[>[data-slot=menu-trigger]]:p-0`.
- **Kept as they are:**
  - `[&>[data-slot=table-container]]`
  - `useDirection()` from `@/components/direction`, now the document-dir read
  - `dir={dir}`
- **Gotchas:** tests or callers that query `[data-state="selected"]` on rows move to `[data-selected]`. None was found in `ui/test/` (unconfirmed for app tests).

#### data-table-view-options.tsx → data-table-view-options.tsx (L6)

API unchanged.

**Internal swaps:**

- **Faceted.**
  - `Faceted multiple value` follows L2's row; its value is `string[]`.
  - `FacetedTrigger asChild` → `render`.
  - `FacetedContent dir={dir} align="center"` stays.
- **Item select.** `FacetedItem onSelect={() => column.toggleVisibility()}` keeps a zero-argument handler. If faceted's item is a combobox or command item, `onSelect` receives an `Event`, which the handler ignores.
- **Gotchas:** the list must stay open while columns are toggled. With combobox `multiple` that is the default; with menu checkbox items it is too. With a plain item, pass `closeOnSelect={false}` (follow L2's row).

---

### data-grid (`src/components/data-grid/`)

#### data-grid-features.ts → data-grid-features.ts (L6)

API unchanged; internal swaps: none.

#### data-grid-row-models.ts → data-grid-row-models.ts (L6)

API unchanged; internal swaps: none.

#### data-grid-state.ts → data-grid-state.ts (L6)

API unchanged; internal swaps: none.

#### data-grid-types.ts → data-grid-types.ts (L6)

API unchanged; internal swaps: none.

#### data-grid-row.tsx → data-grid-row.tsx (L6)

API unchanged; internal swaps: none. Slots `data-grid-row` and `data-grid-cell` (ours) stay; `data-grid-cell` is read outside the kit (report 03).

#### data-grid-cell.tsx → data-grid-cell.tsx (L6)

API unchanged; internal swaps: none. Its `ReactDOM` use is not a portal for a popup.

#### data-grid-data-cell.tsx → data-grid-data-cell.tsx (L6)

API unchanged; internal swaps: none.

#### use-badge-overflow.ts → use-badge-overflow.ts (L6)

API unchanged; internal swaps: none.

#### data-grid.tsx → data-grid.tsx (L6)

API unchanged; internal swaps: none. These slots stay as they are: `data-grid-wrapper`, `data-grid`, `data-grid-body`, `data-grid-rows`, `data-grid-footer`, `data-grid-add-row`, `data-grid-header`, `data-grid-header-row`, `data-grid-header-cell`. The grid's `onContextMenu` stays and feeds `data-grid-context-menu.tsx`. Gotcha: menus and cell editors now render inside the grid's DOM (rule 7). Re-read the native listeners in `use-data-grid.ts`, not this file.

#### data-grid-cell-preview.tsx → data-grid-cell-preview.tsx (L6)

API unchanged; internal swaps: none. It uses `badgeVariants` only.

#### data-grid-cell-variants.tsx → data-grid-cell-variants.tsx (L6)

API unchanged (every cell variant keeps its props).

**Internal swaps:**

- **Imports.**
  - `import { toast, type ExternalToast } from "sonner"` → `import { toast } from "@/components/toast"` and `import type { ToastOptions } from "@ui-sdk/react/toast"` (rule 8; unconfirmed allowance for the kit).
  - `flashError`'s dual signature takes `ToastOptions` in place of `ExternalToast`.
  - `toastDangerousUrl` keeps `toast.error(message, { description })`, which is a valid `ToastOptions`.
- **Editor class.** `CELL_EDITOR_CLASS_NAME`:
  - `max-w-(--radix-popover-content-available-width)` → `max-w-(--available-width)`
  - `data-open:animate-none data-closed:animate-none` → `transition-none`
  - the rest stays
- **`CellEditorPopover`.**
  - **Anchor.** `PopoverAnchor asChild><div className="absolute inset-0" /></PopoverAnchor>` → no anchor part. `PopoverContent anchor={containerRef.current}` points at the cell container (or a ref on the same absolute `div`). The cell exists before the editor opens, so the element is non-null at open; that ui-sdk reads `anchor` at open time rather than at first render is (unconfirmed).
  - **Placement.** `align="start"` and `sideOffset={overlap ? getOverlapOffset(rowHeight) : 0}` stay (a negative offset still overlaps the cell). `aria-label` and `data-grid-cell-editor=""` pass through.
  - **Opening focus.** `onOpenAutoFocus` (which calls `preventDefault`, then our `onOpenFocus`) → `initialFocus={() => editorElement}`, a function returning the element our `onOpenFocus` focused today, or `"content"` where it focused the content.
  - **Outside presses.** `onPointerDownOutside` (`getCellEditorDismiss`: ignore presses inside the cell container) → `onOpenChange={(open, details) => …}`, calling `details.cancel()` when `details.reason === "outside-press"` and the press target is inside the container. Where the event target comes from in `details` is (unconfirmed); if `details` carries no event, read the container with `:hover`/`document.activeElement`, or record the target in a `pointerdown` capture listener on the container.
  - **Closing focus.** `onCloseAutoFocus` (refocus the container unless focus is still inside the grid) → `finalFocus={() => focusStillInGrid ? undefined : containerRef.current}`. ui-sdk's `PopupFocusTarget` function may return `null`/`undefined` to leave focus alone (unconfirmed reading).
  - **Containment.** The editor is now a DOM descendant of the cell container. Every `container.contains(target)` used to tell "inside the cell" from "inside the editor" now returns true for both. Test the editor first with `target.closest("[data-grid-cell-editor]")`.
- **File cell.** `onEscapeKeyDown={stopPropagation}` → `onOpenChange` that refuses nothing but stops the grid from also handling Escape. Put `onKeyDown={(e) => { if (e.key === "Escape") e.stopPropagation() }}` on the content; ui-sdk still closes on Escape.
- **Width classes.** `w-(--radix-popover-trigger-width)` and `min-w-(--radix-popover-trigger-width)` → `w-(--anchor-width)` and `min-w-(--anchor-width)`.
- **Select cell.**
  - `Command defaultValue loop` stays.
  - `CommandItem value keywords data-checked` stays (`data-checked` is our attribute and passes through).
  - `onSelect={onValueChange}`: cmdk passed the item's value, but ui-sdk passes an `Event`. Change it to `onSelect={() => onValueChange(option.value)}`, or move it to `Command onAction={(value) => onValueChange(value)}`.
- **Multi-select cell.**
  - `CommandInput value={searchValue} onValueChange={onSearchValueChange}` → `Command query={searchValue} onQueryChange={onSearchValueChange}`, with a bare `CommandInput`.
  - Item `onSelect` changes as in the select cell.
  - The selectors `**:data-[slot=command-input-wrapper]`, `**:data-[slot=input-group]` and `**:data-[slot=input-group-addon]` follow the `command.tsx` row. `command-input` is a rule slot (rule, confirm in DOM), and whether a wrapper slot exists at all is (unconfirmed).
- **Date cell.**
  - Calendar `mode="single" selected defaultMonth onSelect` → `mode="single" value={isValidIsoDay(value) ? value : null} defaultMonth={value.slice(0, 7)} onValueChange={(v) => …}`.
  - The stored value is already `YYYY-MM-DD`, so no `Date` round trip is needed. `v === null` clears the cell; a string is stored as is.
  - `parseLocalDate` and `formatDateToString` drop out of this path.
- **Checkbox and Switch cells.** `onCheckedChange` receives `(checked, details)`. The checkbox's `checked` is `CheckedState` (it may be `"indeterminate"`), narrowed to boolean before storing.
- **Kept as they are:** `Badge`, `Button`, `Skeleton` and `Textarea`, except that a `Textarea` `onSubmit` (if any) changes meaning (see the `textarea.tsx` row).

#### data-grid-column-header.tsx → data-grid-column-header.tsx (L6)

API unchanged.

**Internal swaps:**

- **Menu parts.**
  - `DropdownMenu modal={false}` → `Menu modal={false}`
  - `DropdownMenuTrigger` → `MenuTrigger`
  - `DropdownMenuContent align="start" sideOffset={1} className="w-60"` → `MenuContent` with the same props
  - `DropdownMenuGroup` → `MenuGroup`
  - `DropdownMenuSeparator` → `MenuSeparator`
  - `DropdownMenuItem` → `MenuItem`
  - `DropdownMenuCheckboxItem` → `MenuCheckboxItem`
- **Trigger classes.**
  - `data-[state=open]:[&>svg:last-child]:opacity-100` → `data-open:[&>svg:last-child]:opacity-100`
  - `data-[state=open]:bg-accent/40` → `data-open:bg-accent/40`
  - `tabIndex={-1}` and `onPointerDown` pass through.
- **Sort items.**
  - The two `MenuCheckboxItem`s gain `value="asc"` and `value="desc"`.
  - Today's `onSelect={() => onSortingChange("asc")}` becomes `onCheckedChange={() => onSortingChange("asc")}`, with `closeOnSelect` (true) to keep Radix's close-on-select.
  - The `[&>span:first-child]` indicator classes target Radix's indicator span. They become `[&>[data-slot=menu-item-indicator]]` selectors.
- **Plain items.** `MenuItem onSelect={() => …}` keeps a zero-argument handler; ui-sdk's `onSelect(event)` ignores the argument. Plain items close on select by default, as today. `disabled` stays.
- **Tooltip.**
  - `Tooltip delayDuration={100}` → `Tooltip delay={100}`.
  - `TooltipTrigger asChild><ColumnIcon …/>` → `TooltipTrigger render={<ColumnIcon … />}`. Whether `render` accepts an SVG component element and forwards its ref is (unconfirmed). If not, wrap the icon in a `span`.
  - `TooltipContent side="top"` stays.
- **Gotchas:**
  - The tooltip trigger sits inside the menu trigger, a nested interactive element (as today).
  - ui-sdk's `modal={false}` keeps outside scroll and pointer free, which matches today.

#### data-grid-context-menu.tsx → data-grid-context-menu.tsx (L6)

API unchanged.

**Internal swaps:**

- **No trigger.** The hidden fixed 1px `DropdownMenuTrigger` at `contextMenu.x/y` is deleted. `Menu open={contextMenu.open} onOpenChange={…}` drives the menu. `MenuContent anchor={{ x: contextMenu.x, y: contextMenu.y }} align="start" className="w-48" data-grid-popover=""` places it at the point.
- **Closing focus.** `onCloseAutoFocus` → `finalFocus={() => focusTargetOrUndefined}`, which returns focus to the grid's focused cell as today's handler did.
- **Items.**
  - `DropdownMenuItem` → `MenuItem`. `onSelect={onCopy}`, `onCut`, `onClear` and `onDelete` keep zero-argument handlers.
  - `variant="destructive"` → ui-sdk's `destructive` prop, or our kept `variant` mapped onto it, per the `menu.tsx` row.
- **Toasts.** `toast.success` on clear and delete → the kit toast (rule 8).
- **Gotchas:**
  - **This deviates from PLAN.** PLAN says "the grid's context menu becomes `MenuContextTrigger`". The grid opens the menu itself, from the mouse (`onCellContextMenu` in `use-data-grid.ts` selects the cell first, then calls `openContextMenu({ x: clientX, y: clientY })`) and from the keyboard (ContextMenu or Shift+F10 opens at the cell's rect). `MenuContextTrigger` would open on right-click before the grid's select-first step and would duplicate the keyboard path. The anchor-point design keeps the grid's order. **For the orchestrator:** either accept this deviation, or move the select-first step into a `MenuContextTrigger` wrapping the grid body.
  - That a `Menu` with no `MenuTrigger` opens from `open` alone, and that `finalFocus` is honoured without a trigger, is (unconfirmed).
  - The point is in viewport coordinates (`clientX`/`clientY`), which is what ui-sdk's `{ x, y }` anchor expects (unconfirmed: viewport vs page coordinates).

#### data-grid-paste-dialog.tsx → data-grid-paste-dialog.tsx (L6)

API unchanged.

**Internal swaps:**

- **Dialog parts.** `Dialog open onOpenChange`, `DialogContent data-grid-popover=""`, `DialogHeader`, `DialogFooter`, `DialogTitle` and `DialogDescription` follow the spike's `dialog.tsx`.
- **`onOpenChange`** may receive `(open, details)`; the existing handler keeps its one argument.
- **Gotchas:**
  - `data-grid-popover=""` passes through as a plain data attribute, so `getIsInPopover` still finds it.
  - The dialog renders in the top layer inside the grid's DOM, so the grid's native keyboard listeners must ignore events from inside it (see `use-data-grid.ts`).

#### data-grid-search.tsx → data-grid-search.tsx (L6)

API unchanged. Slot `data-grid-search` (ours) stays.

**Internal swaps:**

- **Animation.** `animate-in fade-in-0 slide-in-from-top-2` → `transition-[opacity,translate] duration-150 starting:opacity-0 starting:-translate-y-2`.
- **`Input`.** `value` is a string; `onChange` stays.
- **Gotchas:** if the search closes on Escape, ui-sdk's clear-on-Escape in a filled input fires first, so one Escape may clear rather than close (unconfirmed for a bare `Input`; see the `input.tsx` row). Handle Escape in `onKeyDown` before the part, or accept clear-then-close.

#### data-grid-select-column.tsx → data-grid-select-column.tsx (L6)

API unchanged.

**Internal swaps:**

- **Checkbox.**
  - `checked` (`boolean | "indeterminate"`) stays; ui-sdk's `CheckedState` includes `"indeterminate"`.
  - `onCheckedChange(value: boolean)` → `(checked) => …`, taking `CheckedState` and narrowing with `checked === true`.
  - `onClick: React.MouseEvent<HTMLButtonElement>` stays valid, because ui-sdk's checkbox is a `button`.
  - `id` and `tabIndex` pass through.
- **Classes.** `data-[state=checked]:opacity-100` → `data-checked:opacity-100`. Add `data-indeterminate:opacity-100` if the indeterminate header box should also show.

#### data-grid-utils.ts → data-grid-utils.ts (L6)

API unchanged.

**Internal swaps:**

- **`getIsInPopover`.** Its slot list changes:
  - `dropdown-menu-content` → `menu-content`
  - `popover-content` stays
  - `select-content` stays
  - `faceted-content` → faceted's new content slot: `combobox-content` if L2 builds faceted on combobox, `select-content` if on select (unconfirmed until L2's row is final)
  - `[data-grid-cell-editor]` and `[data-grid-popover]` stay.
- **Dates.** `parseLocalDate` and `formatDateToString` do the same job as the new `dateOfIsoDay` and `isoDayOf`. Re-implement them on the helpers (`formatDateToString = isoDayOf`; `parseLocalDate` reads `dateOfIsoDay` and keeps its current return shape for its callers), or replace their callers outright. `formatDateForDisplay` and the `readBrowserDateText` import are untouched.
- **Gotchas:** with popups rendered in place, `getIsInPopover(element)` is still right, because it tests the element's own ancestors. It is the "inside the grid" check in `use-data-grid.ts` that changes.

#### use-data-grid.ts → use-data-grid.ts (L6)

API unchanged. Its own `onEscapeKeyDown` prop is our API and stays.

**Internal swaps:**

- **Toasts.** `toast` from `sonner` → `toast` from `@/components/toast`. `toast.error`, `toast.info` and `toast.success` keep their call shapes.
- **Direction.** `useDirection()` → the document-dir read.
- **Outside clicks.** `onOutsideClick` (with `getIsInPopover` over `elementsFromPoint`) stays. A grid-root `contains(target)` test now also returns true for a menu, dialog or editor rendered inside the grid. Wherever "outside the grid" is decided with `contains`, test `getIsInPopover(target)` first.
- **Native keydown listeners.** Any listener on `document` or on the grid element (not React's `onKeyDown`) now receives keys typed in an editor or dialog inside the grid, which portals hid from it before. Each must return early when `getIsInPopover(event.target)` is true. React handlers are unaffected, because React events already crossed portals.
- **Context menu.** The document `contextmenu` `preventDefault` during drag stays. `openContextMenu({ x, y })` for the mouse and the cell-rect point for the keyboard stay; they feed the anchor in `data-grid-context-menu.tsx`.

---

### hooks (`src/hooks/`)

#### use-data-table.ts → use-data-table.ts (L6)

API unchanged; internal swaps: none (it touches no kit part).

#### use-debounced-callback.ts → use-debounced-callback.ts (L6)

API unchanged; internal swaps: none. Its doc examples use `test/support/renderButton.ts`. If that helper renders our `Button`, the examples keep working, because `Button`'s API is unchanged by the spike.

#### use-mobile.ts → use-mobile.ts (L6)

API unchanged; internal swaps: none (`phoneWidth` atom, `useIsMobile`).

---

### Rules file owned by L6

#### Dates.rules.ts → Dates.rules.ts (L6)

Builds on: **plain TypeScript** (no ui-sdk part).

| Export | Wraps | Signature | `data-slot` |
| --- | --- | --- | --- |
| `isoDayOf` (new) | markup (pure function) | `(date: Date) => string`: the local calendar day as `YYYY-MM-DD` (unconfirmed signature) | none |
| `dateOfIsoDay` (new) | markup (pure function) | `(iso: string) => O.Option<Date>`: local midnight of that day; `O.none()` for a string that is not a real day (unconfirmed signature) | none |

- **Exports removed:** none. `readBrowserDateText`, `when`, `whenShort` and `day` stay.
- **Gotchas:**
  - **Local, not UTC.** `isoDayOf` uses `getFullYear`/`getMonth`/`getDate`, never `toISOString().slice(0, 10)`, which shifts the day west of UTC.
  - **Strict parsing.** `dateOfIsoDay` checks the round trip (`isoDayOf(result) === iso`), so `2026-02-30` is `none`.
  - **House style.** Both are unary, so no `dual`. The `Option` result follows the repository's Option rule. No `new Date(iso)` parse, which reads `YYYY-MM-DD` as UTC.
  - **Callers:** `data-table-date-filter.tsx`, `data-table-filter-menu.tsx` and `data-grid-utils.ts` (the date cell stores ISO days already and needs neither).
