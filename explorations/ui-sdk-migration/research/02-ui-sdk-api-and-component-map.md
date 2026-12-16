---
type: Research
title: ui-sdk's React API and a map from each of our components to it
description: How a ui-sdk React component differs from our vendored shadcn/Radix ones, the find-and-replace rules that follow, and where each of the 67 files in `@inventory/ui`'s `src/components/` (and the data-table and data-grid folders) lands on `@ui-sdk/react` 0.1.0-beta.24.
---

# ui-sdk's React API and a map from each of our components to it

Read on 2026-12-09 from the ui-sdk clone at `~/YeeBois/references/ui-inspiration/ui-sdk` (HEAD `c0159a7b`, 2026-12-08;
`packages/react/package.json` and `packages/core/package.json` both at `0.1.0-beta.24`, which `npm view` reports as
the `latest` and `beta` tag, published 2026-12-03) and from our library in this worktree at
`packages/foundation/ui-system/ui/`. Paths starting `ui-sdk/` are inside the clone; paths starting `ui/` are inside
`packages/foundation/ui-system/ui/`. Counts of our usages are `grep` counts over `packages/` and `apps/` in this
worktree, definitions and tests included, unless a line says otherwise.

Nothing here was run in a browser or a test. Where a claim rests on a doc page and not on code I read, it says so.

## 1. The API in one page

### 1.1 Shape: shadcn/Radix against ui-sdk

| Concern | Ours today (shadcn new-york on `radix-ui`) | ui-sdk React |
| --- | --- | --- |
| Imports | `import { Popover as PopoverPrimitive } from "radix-ui"`, then `PopoverPrimitive.Root` | One entry per component, named parts: `import { Popover, PopoverContent } from "@ui-sdk/react/popover"`. No root import (`ui-sdk/apps/docs/content/docs/react/installation.mdx`) |
| Root and parts | `Root`, `Trigger`, `Portal`, `Content`, `Overlay`, `Viewport` | `Popover`, `PopoverTrigger`, `PopoverContent`, `PopoverTitle`… Roots like `Popover` render no element; roots like `Tabs` render one. No `Portal`, no `Positioner`, no `Viewport` for popups (`ui-sdk/apps/docs/content/docs/react/popups.mdx`) |
| Change the element | `asChild` + Radix `Slot` (Base UI: `render`) | `render`: an element, or `(props, state) => element`. Never an `as` prop (`ui-sdk/packages/core/skills/ui-sdk/SKILL.md`) |
| State | `defaultOpen`/`open` + `onOpenChange(open)`; `onValueChange(value)`; `onCheckedChange(checked)` | Same names, plus a second argument: `onValueChange(value, details)` with `details.reason`, `details.source`, `details.event`, `details.cancel()` (`ui-sdk/apps/docs/content/docs/react/state-and-events.mdx`) |
| Empty value | Radix Select/RadioGroup/Tabs: a string (Select forbids `""`) | `null` when nothing is selected; arrays for multiple Select/Combobox, Accordion and ToggleGroup always (`state-and-events.mdx`) |
| Slot attribute | shadcn wrappers add `data-slot="dropdown-menu-item"` by hand | Every part sets its own `data-slot` (`menu-item`) and **keeps it over one you pass** (`styling-and-animation.mdx`) |
| State attributes | `data-state="open"`, `"closed"`, `"checked"`, `"on"`, `"active"` | Presence attributes: `data-open`, `data-closed`, `data-checked`, `data-unchecked`, `data-indeterminate`, `data-pressed`, `data-selected`, `data-highlighted`, `data-disabled`; valued ones: `data-side`, `data-align`, `data-orientation` |
| `className`/`style` | strings | strings **or** functions of the part's state (`PartProps`, `ui-sdk/packages/react/src/use-primitive.tsx:727`) |
| Popups | Portal into `body`, `z-50`, Radix CSS vars (`--radix-popover-content-transform-origin`) | Browser top layer via `showPopover()` (`ui-sdk/packages/core/src/foundation/popups/popup.ts:1232`), rendered in place; vars `--anchor-width`, `--anchor-height`, `--available-height`, `--available-width`, `--transform-origin`, `--arrow-offset` (`ui-sdk/packages/core/src/foundation/platform/position.ts:738-763`) |
| Enter/exit | tw-animate-css: `data-[state=open]:animate-in data-[state=closed]:animate-out` | `data-starting-style` on the first frame, `data-ending-style` while leaving; content stays mounted until every transition/animation on it finishes (`styling-and-animation.mdx`; `ui-sdk/apps/docs/content/docs/core/behaviors/animate-in.mdx`) |
| Toasts | `sonner`: `<Toaster />` + `toast()` | `@ui-sdk/react/toast`: `<ToastRegion>` or `<OverlayHost />` + `toast()` |
| Direction | `DirectionProvider` (`radix-ui` `Direction`) | No provider: components read `dir` from the page (`SKILL.md`, "Right to left needs no provider") |
| Required CSS | none (tw-animate-css for motion) | `@import "@ui-sdk/core/layer.css";` first in the global stylesheet |

### 1.2 Real excerpts

Parts, nested; the root renders nothing (`ui-sdk/apps/docs/content/docs/react/parts-and-composition.mdx`):

```tsx
<Popover>
  <PopoverTrigger>Details</PopoverTrigger>
  <PopoverContent sideOffset={8}>
    <PopoverTitle>Project Details</PopoverTitle>
    <PopoverClose>Done</PopoverClose>
  </PopoverContent>
</Popover>
```

`render` replaces `asChild` (same file). "The part passes its attributes, handlers, and ref to the element. A custom
component used here needs to forward those props and the ref". Your handler runs first; `event.preventDefault()` skips
the part's own. Class names, styles and refs merge (`mergeProps`, `ui-sdk/packages/react/src/render-element.ts:21`):

```tsx
<MenuItem render={<a href="/settings" />}>Settings</MenuItem>
```

The type (`ui-sdk/packages/react/src/render-element.ts:120`):

```ts
type RenderProp<State = {}> =
  | React.ReactElement<any>
  | ((props: Record<string, any>, state: State) => React.ReactElement)
```

A change you can refuse (`ui-sdk/apps/docs/content/docs/react/state-and-events.mdx`):

```tsx
<Popover
  onOpenChange={(open, details) => {
    if (!open && details.reason === "outside-press") details.cancel()
  }}
>
```

Styling from state with Tailwind, and an exit (`ui-sdk/apps/docs/content/docs/react/styling-and-animation.mdx`):

```tsx
<Toggle className="... data-pressed:bg-neutral-100 data-disabled:opacity-50">Bold</Toggle>

<PopoverContent className="origin-(--transform-origin) transition-[opacity,scale] duration-150
  data-starting-style:scale-96 data-starting-style:opacity-0
  data-ending-style:scale-96 data-ending-style:opacity-0 motion-reduce:transition-none" />
```

Accordion height (`ui-sdk/apps/docs/content/docs/react/components/accordion.mdx`, "Animation"):

```tsx
<AccordionPanel className="h-(--accordion-panel-height) overflow-hidden transition-[height] data-starting-style:h-0 data-ending-style:h-0" />
```

A field (`ui-sdk/apps/docs/content/docs/react/forms.mdx`):

```tsx
<Field name="email">
  <FieldLabel>Email</FieldLabel>
  <Input type="email" required />
  <FieldDescription>We'll only use it for receipts.</FieldDescription>
  <FieldError />
</Field>
```

A toast (`ui-sdk/apps/docs/content/docs/react/components/toast.mdx`):

```tsx
toast("Event created", { description: "Friday at 10:00 AM" })
<ToastRegion>{() => (<Toast><ToastTitle /><ToastDescription /></Toast>)}</ToastRegion>
```

A server-safe styled wrapper with `render` support, the replacement for `Slot` in markup-only components
(`ui-sdk/apps/docs/content/docs/react/server-rendering.mdx`):

```tsx
import { renderElement, type PartProps } from "@ui-sdk/react/primitive"
function Card({ render, ...props }: PartProps<"div">) {
  return renderElement("div", { ...props, "data-card": "" }, render)
}
```

### 1.3 Rewrite rules: find X, write Y

**Imports and composition**

| Find | Write | Note |
| --- | --- | --- |
| `import { X as XPrimitive } from "radix-ui"` | `import { X, XTrigger, XContent } from "@ui-sdk/react/x"` | Entry list: `ui-sdk/packages/react/package.json` `exports` |
| `<XPrimitive.Portal>` around content | delete | Top layer, rendered in place. Use `container` only to move DOM (shadow root, iframe, outside a `<form>`) |
| `DialogOverlay` / `AlertDialogOverlay` / `SheetOverlay` | `DialogBackdrop` / `AlertDialogBackdrop` / `DrawerBackdrop` | Backdrop optional; without it style `::backdrop` (`dialog.mdx`) |
| `PopoverAnchor asChild>{el}` | `anchor` prop on `PopoverContent`: element, selector, `{x,y}` or `getBoundingClientRect()` object | `popover.mdx`, "Anchor"; closes with reason `anchor-hidden` if the anchor unmounts |
| `TooltipProvider delayDuration={0}` | delete the provider; set `delay={0}` in our `Tooltip` wrapper | Default `delay` 600 ms; tooltips group with no provider (`tooltip.mdx`, "Delay and Grouping") |
| `HoverCard openDelay closeDelay` | `delay`, `closeDelay` (defaults 600 / 300) | `hover-card.mdx` |
| `DirectionProvider` / `useDirection` (radix-ui) | delete the provider; `dir` on `<html>` or an ancestor; write our own `useDirection` (ui-sdk exports none) | 29 occurrences; used by action-bar, stepper, file-upload, tour, data-table, data-grid |
| `TabsTrigger`, `TabsContent` | `TabsTab`, `TabsPanel` | |
| `AccordionContent`, `CollapsibleContent` | `AccordionPanel`, `CollapsiblePanel` | `AccordionTrigger` sits inside `AccordionHeader` (renders `h3`) |
| `RadioGroupItem` + `RadioGroupPrimitive.Indicator` | `Radio` + `RadioIndicator` | |
| `SliderPrimitive.Track/Range/Thumb` | `SliderControl > SliderTrack > SliderIndicator + SliderThumb index={i}` | |
| `DropdownMenu*` | `Menu*` (`MenuTrigger`, `MenuContent`, `MenuItem`, `MenuCheckboxItem`, `MenuRadioGroup`, `MenuRadioItem`, `MenuGroup`, `MenuGroupLabel`, `MenuSeparator`, `MenuSub`, `MenuSubTrigger`, `MenuSubContent`, `MenuShortcut`, `MenuItemIndicator`) | `DropdownMenuLabel` → `MenuGroupLabel` |
| `ContextMenu*` | `Menu` + `MenuContextTrigger` | Give the area a tab stop for Shift+F10 (`menu.mdx`, "Context Menu") |
| `Menubar*` parts | `<Menubar>` around plain `<Menu>`s | No menubar trigger/item parts (`menubar.mdx`) |
| `SelectPrimitive.Label` (a **group** label) | `SelectGroupLabel` | ui-sdk `SelectLabel` names the whole select (`select.mdx`, "Composition") |
| `SelectScrollUpButton` / `Down` | `SelectScrollUpArrow` / `SelectScrollDownArrow` | Added in beta.24 (`ui-sdk/packages/react/CHANGELOG.md`) |
| `SelectContent position="item-aligned"` (our default, `ui/src/components/select.tsx:48`) | `SelectContent alignItemWithTrigger` | Falls back to normal placement on touch or without room |
| `ToggleGroup type="single" value="a"` | `ToggleGroup defaultValue={["a"]}`; `multiple` for several | Value always an array (`toggle.mdx`, "Group") |
| `Accordion type="single" collapsible value="a"` | `Accordion defaultValue={["a"]}`; `multiple` for several; `collapsible={false}` to forbid closing | Value always an array |
| `asChild` + `Slot.Root` in our own markup components | `render` + `renderElement` from `@ui-sdk/react/primitive` | 198 `asChild` occurrences in 48 files, 19 files outside `ui/` |
| `<XTrigger asChild><Button …/></XTrigger>` | `<XTrigger render={<Button …/>} />` | Our `Button` must forward props and ref; ui-sdk's `Button` does |

**State and callbacks**

| Find | Write | Note |
| --- | --- | --- |
| `onOpenChange={(open) => …}` | unchanged, may take `(open, details)` | 115 occurrences |
| `onValueChange={(v: string) => …}` on Select/Tabs/Radio | `(v: T \| null, details) => …` | Handle `null` |
| `onCheckedChange` | unchanged name; `CheckedState` includes `"indeterminate"`, as Radix | `checkbox.mdx`, "Indeterminate" |
| Radix `onSelect={(e) => e.preventDefault()}` on a menu item to keep it open | `closeOnSelect={false}` on the item | `ui-sdk/packages/core/src/components/menu/menu.ts:145`; ui-sdk `onSelect` is `(event, details)` (`menu-api.ts:106`) |
| `onEscapeKeyDown={(e) => e.preventDefault()}` | `onOpenChange={(o, d) => { if (!o && d.reason === "escape-key") d.cancel() }}` | 24 occurrences |
| `onPointerDownOutside` / `onInteractOutside` | same pattern with `d.reason === "outside-press"`, or `dismissible={false}` + `onDismissAttempt` | 10 + 6 occurrences |
| `onOpenAutoFocus={(e) => e.preventDefault()}` | `initialFocus="none"` (or a selector/element/function) | 13 occurrences (`popups.mdx`, "Focus") |
| `onCloseAutoFocus` | `finalFocus` (`"none"`, selector, element, function) | 30 occurrences |
| `forceMount` | `keepMounted` | 24 occurrences |
| `avoidCollisions`, `sticky`, `hideWhenDetached` | delete; the popup flips/shifts always and closes with `anchor-hidden` | `collisionPadding`, `sideOffset`, `alignOffset`, `arrowPadding` keep their names |
| cmdk `<CommandItem onSelect={(value) => …}>` | `<CommandItem value="x" onSelect={(event, details) => …}>` or `onAction(value, details)` on `Command` | Signature differs (`ui-sdk/packages/core/src/components/command/command.ts:280-301`) |
| cmdk `shouldFilter={false}` / `filter` | `filter` on `Command` (`"fuzzy"` default, `"contains"`, `"startsWith"`, or a function returning a boolean or score); `keywords` on items | `command.mdx`, "Filter and Keywords" |
| `useState` controller (docs' `useState(() => createXController())`) | create in an atom or at module scope | `bun run check` refuses React state hooks in our code |
| Radix `value`/`onValueChange` wired to an atom | same, via the atom: `value={useAtomValue(a)} onValueChange={(v) => set(v)}` | ui-sdk warns in development when a controlled value lags its callback (`state-and-events.mdx`) |

**Attributes, Tailwind variants and CSS variables**

| Find | Write | Note |
| --- | --- | --- |
| `data-[state=open]:` / `group-data-[state=open]:` | `data-open:` / `group-data-open:` | 76 + 3 occurrences |
| `data-[state=closed]:` (static closed look) | `data-closed:` | 57 occurrences, most are exit animations (next table) |
| `data-[state=checked]:` / `unchecked` | `data-checked:` / `data-unchecked:` | 11 / 4 |
| `data-[state=active]:` (tabs) | `data-selected:` | 18; tab state field is `selected` (`tabs/tabs.ts:208`); confirm the attribute in the DOM |
| `data-[state=on]:` (toggle) | `data-pressed:` | 2 |
| `data-[side=bottom]:` | unchanged (`data-side`, `data-align` exist) | 57 |
| `data-[highlighted]:`, `data-[disabled]:`, `data-[placeholder]:` | unchanged names; Tailwind v4 also accepts `data-highlighted:` | |
| `origin-(--radix-*-content-transform-origin)` | `origin-(--transform-origin)` | 9 occurrences across popover, menus, select, tooltip, hover card |
| `--radix-*-trigger-width` (select, popover, dropdown) | `--anchor-width` | 9 |
| `--radix-*-content-available-height` / `-width` | `--available-height` / `--available-width` | 6 |
| `--radix-navigation-menu-viewport-width/height` | `--viewport-width` / `--viewport-height` (names found in core source, not in a doc) | 2 |
| `--radix-accordion-content-height`, `--radix-collapsible-content-height` (tw-animate-css `animate-accordion-down`) | `--accordion-panel-height`, `--collapsible-panel-height` with a height transition | |
| Progress `style={{ transform: translateX(-${100 - value}%) }}` | `--progress-value` (core source) or `ProgressIndicator`'s own sizing | Check `progress.mdx` "Styling" when porting |
| `[data-slot=dropdown-menu-content]`-style selectors | the part's own slot (`menu-content`) | Read the slot from the rendered DOM (`styles.md`, "Slots") |
| `z-50` on popup content | delete (harmless) | Top layer ignores `z-index` |
| `fixed top-[50%] left-[50%] translate-x-[-50%] translate-y-[-50%]` on dialog content | remove and centre with the popover box (`inset: 0; margin: auto`) | Content is a `div` shown with `showPopover()`; centring not verified in a browser |

Slot selectors we have that survive unchanged because ui-sdk uses the same name (from the list in
`ui-sdk/packages/core/src/web.css`): `select-value`, `select-trigger`, `select-content`, `popover-content`,
`tooltip-content`, `scroll-area-viewport`, `radio-group`, `switch`, `avatar`, `navigation-menu-link`, `field`,
`field-label`, `field-group`, `input-group`. Ones that are ours alone and stay ours as long as the markup stays:
`bubble-content`, `attachment-*`, `data-grid-*`, `field-content`, `input-group-control`, `input-group-addon`,
`faceted-*`, `alert-dialog-media`, `action-bar-selection`, `sticky-table-frame`, `table-container`,
`item-*`, `message-footer`, `file-upload-trigger`. `command-input-wrapper` is shadcn's own div around cmdk's input:
keep it only if our new `CommandInput` wrapper keeps that div.

**Animation**

| Find (tw-animate-css on Radix) | Write | Note |
| --- | --- | --- |
| `data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95` | preferred: `transition-[opacity,scale] data-starting-style:opacity-0 data-starting-style:scale-95` | The documented pattern |
| `data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95` | `data-ending-style:opacity-0 data-ending-style:scale-95` (or keep tw-animate keyframes as `data-ending-style:animate-out …`) | ui-sdk waits for "every animation on it and inside it" (`animate-in.mdx`), so keyframes should also hold the exit; not verified in a browser |
| `data-[side=bottom]:slide-in-from-top-2` | `data-[side=bottom]:data-starting-style:-translate-y-2` with a `translate` transition | |
| `animate-accordion-down` / `-up` | `h-(--accordion-panel-height) transition-[height] data-starting-style:h-0 data-ending-style:h-0` | Same for Collapsible with `--collapsible-panel-height` |
| Anything keyed on `data-closed` for an exit | `data-ending-style` | "`data-closed` describes the state, but doesn't keep the element around for an exit" (`styling-and-animation.mdx`) |
| Tooltip open animation | add `data-instant:transition-none` | A grouped tooltip that opens at once gets `data-instant` (`tooltip.mdx`) |

Counts: `animate-in` 26, `animate-out` 23.

**Toast (sonner → `@ui-sdk/react/toast`)**

| Find | Write | Note |
| --- | --- | --- |
| `import { toast } from "sonner"` | `import { toast } from "@ui-sdk/react/toast"` | 29 files import `sonner`, including `packages/client/src/Toast.browser.ts`, three in `ui/src/components/data-grid/`, and tests that `vi.mock("sonner")` |
| `toast(title, { description })`, `toast.success/.info/.warning/.error/.loading`, `toast.dismiss(id)`, `toast.promise` | same calls | `toast.update(id, …)` also exists; `toast.dismiss()` with no id closes all (`toast.mdx`) |
| `action: { label, onClick }` | `action: { label, onAction }` | `ToastAction` (`ui-sdk/packages/core/src/components/toast/toaster.ts:46`). Our `reloadAction` and `ToastOptions` in `packages/client/src/Toast.browser.ts` carry `onClick` |
| `cancel: { label, onClick }` | `cancel: { label, onCancel }` | |
| `<Toaster position="top-center" offset={64} richColors closeButton />` (`apps/inventory/src/web/Shell/Root.component.tsx:32`) | `<ToastRegion side="top" align="center">{() => <Toast>…<ToastClose/></Toast>}</ToastRegion>` (or `<OverlayHost />`); offset and colours are our CSS on `data-type` | Stack CSS uses `--toast-index`, `--toast-offset`, `--toast-height`, `--toast-front-height`, `--toast-stack-height`, `data-front`, `data-expanded` (`toast.mdx`, "Styling") |
| sonner `icons={{ success: … }}` | put every icon in the toast and hide the others with `not-in-data-[type=success]:hidden` | `toast.mdx`, "Types" |

**Forms, labels, names**

| Find | Write | Note |
| --- | --- | --- |
| plain `<input>`/`<textarea>` in `ui/src/components/input.tsx`, `textarea.tsx` | `Input` / `Textarea` from `@ui-sdk/react/input`, `/textarea` | A bare input is invisible to the agent bridge (`agent-ready.md`, item 2) |
| `Label` (radix) | `Label` from `@ui-sdk/react/label` (native `<label>`) | Inside a `Field`, use `FieldLabel` |
| our shadcn `Field` markup (`field.tsx`: `FieldSet`, `FieldLegend`, `FieldGroup`, `FieldLabel`, `FieldDescription`, `FieldError`, `FieldContent`, `FieldTitle`, `FieldSeparator`) | ui-sdk `Field`, `FieldLabel`, `FieldDescription`, `FieldError`, `FieldGroup`, `FieldSet`, `FieldLegend` wire ids; keep `FieldContent`, `FieldTitle`, `FieldSeparator` as markup | Don't use `FieldControl` for text (`build-interface.md`, "Forms") |
| server error shown by hand | `<Field invalid>` + `<FieldError>{(s) => error \|\| s.message}</FieldError>` | `forms.mdx` |
| `name` on Radix Select (hidden native select) | `name` on `Select`/`Combobox` submits with the form | |

**Server rendering and direction**

| Fact | Consequence for us |
| --- | --- |
| Components' modules already say `"use client"` | Our app is a Vite SPA (`components.json` `rsc: false`); nothing to do |
| `layer.css` carries what server markup needs before hydration | Import it anyway: it also hides `[data-slot][hidden]` and the native inputs inside checkbox, radio, switch, select, slider, OTP (`ui-sdk/packages/core/src/layer.css`) |
| ui-sdk adds the rest of its CSS at runtime; a CSP without `'unsafe-inline'` in `style-src` needs `<meta property="csp-nonce">` | `apps/inventory/public/_headers` has `style-src 'self' 'unsafe-inline'`: no change needed |
| No direction provider | Set `dir` on the element; our `dir={dir}` props on popover content keep working as attributes |

### 1.4 Stylesheet: `layer.css`, Tailwind v4, and whether to use `web.css`

`ui/src/theme.css` today starts with `@import "tailwindcss" source(none); @import "tw-animate-css";`. The ui-sdk
layer must come before Tailwind (`installation.mdx`, `styling-and-animation.mdx`, "The ui-sdk Layer"):

```css
@import "@ui-sdk/core/layer.css";
@import "tailwindcss" source(none);
@import "tw-animate-css"; /* until every animation is on data-starting-style / data-ending-style */
@import "./utilities.css";
```

`layer.css` declares `@layer ui-sdk;` first, so every Tailwind layer and every unlayered rule wins over ui-sdk's
behaviour CSS. A CSS Module loads too late to declare it; it has to be the global stylesheet.

**`web.css`: leave it out.** It is optional (`styles.md`). Reasons it does not fit us:

- It is a whole theme on its own `--ui-*` tokens (`--ui-radius: 0`, `--ui-font-size: 0.8125rem`, neutral oklch
  colours) and sets `color-scheme: light dark` with `light-dark()`; our dark mode is a `.dark` class
  (`@custom-variant dark (&:is(.dark *))` in `theme.css`).
- It draws icons in `::before`/`::after` on chevrons, checks, number steppers, pagination, toast close and more unless
  the part holds an `<svg>`; we render lucide icons.
- It sets sizes (control height `calc(var(--ui-spacing) * 8)`, `min-width: 12rem` on Slider/Progress/Meter,
  `max-width: 28rem` on Accordion) we'd have to reset.

If someone wants it anyway, the documented order is `@import "@ui-sdk/core/web.css" layer(components);` after
Tailwind, themed by setting `--ui-*` tokens to ours.

**Without `web.css`, give these parts a surface yourself:** the ui-sdk layer strips the browser's popover border,
padding and background from Popover, Dialog, Drawer, Tooltip and Hover Card content, but **Menu, Select, Combobox
and Date Picker content keep the UA popover box**, so their wrappers need `border`, `padding` and `bg-popover`
classes (`styling-and-animation.mdx`). Our shadcn classes already set all three on those parts.

**Top-layer selector trap.** Open content is in the top layer but still a DOM child, so `space-y-*`, `divide-y`,
`*:` and `& > *` on a parent also match it; write `& > :not([popover])` or move it with `container` (`popups.mdx`).
Clicks inside a popup bubble to a clickable ancestor (a row with `onClick`), so keep popups out of clickable rows and
cards or stop propagation.

**Our own portals.** `action-bar.tsx`, `sortable.tsx` (drag overlay) and `tour.tsx` use `ReactDOM.createPortal` with
`z-index`. A modal ui-sdk dialog in the top layer covers them and makes them inert. If any must sit above modals, wrap
it the way `popups.mdx` "Overlays From Other Packages" shows (`bindPersistentLayer` on a `popover="manual"` wrapper);
that sample uses `useEffect`, which our lint refuses, so it needs an atom-mount or ref-callback version.

## 2. Component map

One row per file in `ui/src/components/` (67 `.tsx`), plus one row each for `data-table/` and `data-grid/`. The
number after a name is how many files import it (all / outside `ui/`), at this worktree's HEAD. A 0 means nothing
imports it today.

### 2.1 Direct swap (same parts, renames from §1.3 only)

| Our component | Built on today | ui-sdk equivalent | Notable differences / risk |
| --- | --- | --- | --- |
| accordion (0/0) | radix `Accordion` | `@ui-sdk/react/accordion` | Value is an array; `AccordionContent` → `AccordionPanel`; height animation via `--accordion-panel-height`; Arrow/Home/End do nothing (APG change, `accordion.mdx`) |
| alert-dialog (5/5) | radix `AlertDialog` + our `Button` | `@ui-sdk/react/alert-dialog` | `AlertDialogAction`/`Cancel` → `AlertDialogClose` (`value="confirm"` on the agreeing one, `data-agent-confirm` on destructive ones); `confirm()` / `createConfirm()` available for imperative asks; keep `AlertDialogMedia`, header/footer as markup |
| avatar (1/1) | radix `Avatar` | `@ui-sdk/react/avatar` | Same three parts; needs `style` attribute before hydration (CSP note only) |
| button (110/72) | plain `button` + radix `Slot` (`asChild`) + cva | `@ui-sdk/react/button` | Keep cva variants on top; `asChild` → `render`; ui-sdk adds pending state from a returned Promise and `focusableWhenDisabled` (uses `aria-disabled`, `button.mdx`), which can replace our local `aria-disabled` change (`button.tsx:6`) |
| checkbox (6/4) | radix `Checkbox` | `@ui-sdk/react/checkbox` | `CheckboxIndicator` children can be a function of state for check vs minus; `CheckboxGroup` and parent checkbox exist (useful for the data-grid select column) |
| collapsible (3/2) | radix `Collapsible` | `@ui-sdk/react/collapsible` | `CollapsibleContent` → `CollapsiblePanel` |
| dialog (13/10) | radix `Dialog` + our `Button` | `@ui-sdk/react/dialog` | No Portal/Overlay (`DialogBackdrop`); `showCloseButton` stays our wrapper's prop; remove the translate-centring classes; nested dialogs stack (`--dialog-stack`); keep a dialog with a form outside other forms or use `container`; `DialogViewport` is `@experimental` |
| hover-card (1/1) | radix `HoverCard` | `@ui-sdk/react/hover-card` | `openDelay`/`closeDelay` → `delay`/`closeDelay` |
| label (6/4) | radix `Label` | `@ui-sdk/react/label` | Inside `Field` use `FieldLabel` |
| popover (9/3) | radix `Popover` | `@ui-sdk/react/popover` | `PopoverAnchor` → `anchor` prop; our local `PopoverArrow`, `PopoverClose`, `PopoverTitle`, `PopoverDescription` have ui-sdk parts of the same name; `PopoverHeader` stays markup; `modal` takes `false`, `"trap-focus"`, `true` |
| progress (2/2) | radix `Progress` | `@ui-sdk/react/progress` | Parts `Progress > ProgressTrack > ProgressIndicator`, optional `ProgressLabel`, `ProgressValue`; indeterminate supported |
| radio-group (1/1) | radix `RadioGroup` | `@ui-sdk/react/radio` | `RadioGroupItem` → `Radio`; value `null` when none |
| scroll-area (3/3) | radix `ScrollArea` | `@ui-sdk/react/scroll-area` | `ScrollBar` → `ScrollAreaScrollbar`; adds `ScrollAreaContent`, edge-fade CSS vars (`--scroll-area-overflow-*`) |
| separator (10/3) | radix `Separator` | `@ui-sdk/react/separator` | Has a "Decorative" mode as Radix does |
| switch (3/2) | radix `Switch` | `@ui-sdk/react/switch` | `Switch > SwitchThumb`; `onCheckedChange(checked, details)` |
| tabs (0/0) | radix `Tabs` | `@ui-sdk/react/tabs` | `TabsTrigger` → `TabsTab`, `TabsContent` → `TabsPanel`; `data-state=active` → `data-selected`; `activation="manual"`; `TabsIndicator` |
| toggle (1/0) | radix `Toggle` + cva | `@ui-sdk/react/toggle` | `data-state=on` → `data-pressed` |
| tooltip (15/11) | radix `Tooltip` (+ `TooltipProvider`, 18 occurrences) | `@ui-sdk/react/tooltip` | No provider: delete `TooltipProvider` uses, set `delay={0}` in our wrapper to keep today's behaviour; content is in the page from the start, hidden, and names an icon-only trigger; one shared tooltip per toolbar/list via `createTooltipController` |
| navigation-menu (0/0) | radix `NavigationMenu` | `@ui-sdk/react/navigation-menu` | Same part names; `--radix-navigation-menu-viewport-*` → `--viewport-*` |

### 2.2 Swap with API reshaping

| Our component | Built on today | ui-sdk equivalent | Notable differences / risk |
| --- | --- | --- | --- |
| select (3/0) | radix `Select` | `@ui-sdk/react/select` | `SelectPrimitive.Label` (group) → `SelectGroupLabel`; ui-sdk `SelectLabel` names the select. Default positioning differs: our wrapper defaults to `item-aligned`, write `alignItemWithTrigger`. Value `T \| null`; `multiple`, `SelectInput` (search), `SelectSelectAll`, `SelectClear`, `items` as data, object values; `--radix-select-trigger-width` → `--anchor-width`; content keeps UA popover box |
| dropdown-menu (6/3) | radix `DropdownMenu` | `@ui-sdk/react/menu` | All parts renamed to `Menu*`; our `variant="destructive"` and `inset` stay as our data attributes (only `data-slot` is the part's); keep-open via `closeOnSelect={false}`; `onAction(value)` on `Menu` or `onSelect` per item; returned Promise makes an item pending. A Menu can't take a name of its own: one Menu per row, trigger named for the row (`agent-ready.md`) |
| context-menu (0/0) | radix `ContextMenu` | `@ui-sdk/react/menu` with `MenuContextTrigger` | No separate component; area needs `tabIndex` |
| menubar (0/0) | radix `Menubar` | `@ui-sdk/react/menubar` + `@ui-sdk/react/menu` | Only `Menubar` is exported; menus inside join it |
| toggle-group (3/3) | radix `ToggleGroup` | `ToggleGroup` from `@ui-sdk/react/toggle` | Value always an array; `type="multiple"` → `multiple`; `deselectable={false}` for a required single choice; for arrow keys that select, use Radio or `SegmentedControl` |
| slider (1/0) | radix `Slider` | `@ui-sdk/react/slider` | Number or array value; one `SliderThumb index={i}` per value, each with its own `aria-label`; `thumbAlignment="edge"`; used by `data-table-slider-filter` |
| sheet (3/2) | radix `Dialog` with `side` variants | `@ui-sdk/react/drawer` (`side="left" \| "right" \| "top" \| "bottom" \| "start" \| "end"`) or `@ui-sdk/react/dialog` styled to an edge | ui-sdk has no Sheet. Drawer adds drag/swipe and snap points and positions the content itself ("leave positioning and translation to the drawer"); a styled Dialog keeps today's no-drag behaviour. Used by `sidebar` on phones |
| drawer (1/1) | `vaul` | `@ui-sdk/react/drawer` | `data-[vaul-drawer-direction=…]` → `data-side`; `DrawerHandle` is a real button that cycles snap points; `snapPoints`, `dismissible`, `driver` |
| command (2/0) | `cmdk` + our `Dialog` (`CommandDialog`) | `@ui-sdk/react/command` (+ `@ui-sdk/react/dialog` for the palette) | Item `onSelect(event, details)` not `(value)`; `onAction(value)` on root; `filter` modes and `keywords`; `CommandGroupLabel` replaces cmdk's `heading` prop; pages, async results, virtualization built in; `CommandInput` wrapper div with the search icon is ours to keep |
| combobox (0/0) | `@base-ui/react` `Combobox` + our `InputGroup` | `@ui-sdk/react/combobox` | Smallest hop: Base UI already uses `render`, `(value, eventDetails)` callbacks and `data-starting-style`. Parts: `ComboboxInput`, `ComboboxTrigger`, `ComboboxClear`, `ComboboxContent`, `ComboboxList`, `ComboboxItem`, `ComboboxItemIndicator`, `ComboboxEmpty`, `ComboboxChips`/`ComboboxChip`/`ComboboxChipRemove`, `ComboboxValue`; `query`/`onQueryChange` |
| calendar (3/0) | `react-day-picker` (`DayPicker`, `captionLayout="dropdown"`) + our `Button` | `@ui-sdk/react/calendar` (parts `Calendar`, `CalendarHeading`, `CalendarPrevious`, `CalendarNext`, `CalendarGrid`, `CalendarWeekdays`, `CalendarWeekday`, `CalendarWeeks`, `CalendarDay`, `CalendarMonthSelect`, `CalendarYearSelect`); `@ui-sdk/react/date-picker` for field + popup | **Values are ISO date strings** (`"2026-10-16"`), not `Date`: single `string \| null`, multiple sorted `string[]`, range `[start, end] \| null` (`calendar.mdx`, "Values"). react-day-picker's `{ from, to }` and `Date` go away; `data-table-date-filter.tsx` and `data-grid-cell-variants.tsx` convert at the boundary (`ui/src/Dates.rules.ts` is the natural home) |
| carousel (0/0) | `embla-carousel-react` | `@ui-sdk/react/carousel` | No embla `api`/`opts`; controller with `subscribe`, `canPrevious`/`canNext` (beta.24) |
| input-otp (0/0) | `input-otp` | `@ui-sdk/react/otp-input` | Parts `OTPInput`, `OTPInputGroup`, `OTPInputSlot`, `OTPInputSeparator`; secret to the agent by default |
| resizable (0/0) | `react-resizable-panels` | `@ui-sdk/react/resizable` | `Resizable`, `ResizablePanel defaultSize`, `ResizableHandle aria-label`; `autoSaveId` persists to `localStorage` |
| pagination (0/0) | plain links + `buttonVariants` | `@ui-sdk/react/pagination` | Behaviour (`total`, `pageSize`, siblings, router links) we don't have today; `data-table-pagination` doesn't use this file |
| sonner (1/1) | `sonner` `Toaster` | `@ui-sdk/react/toast` (`ToastRegion`, `Toast`, `ToastTitle`, `ToastDescription`, `ToastAction`, `ToastClose`, `ToastProgress`) or `@ui-sdk/react/overlays` `OverlayHost` | See the toast table in §1.3; rename the file (e.g. `toast.tsx`) |
| input (23/17) | plain `<input>` | `@ui-sdk/react/input` (`Input`, `InputClear`, `InputGroup`) | Agent-visible; `Field` wires label/description/error |
| textarea (4/2) | plain `<textarea>` | `@ui-sdk/react/textarea` | Auto-resize and submit shortcut exist |
| input-group (5/1) | plain markup + our `Button`/`Input`/`Textarea` | `InputGroup` from `@ui-sdk/react/input` for the frame; keep `InputGroupAddon`, `InputGroupText`, `InputGroupButton` as markup | ui-sdk's group focuses the input when its text is pressed |
| field (17/17) | plain markup + our `Label`/`Separator` | `@ui-sdk/react/field` | See forms table; extra shadcn parts stay markup |
| native-select (8/8) | plain `<select>` | none — plain styled markup stays, or `@ui-sdk/react/select` | A bare `<select>` is invisible to `createAgent` (`agent-ready.md`); swapping changes the phone picker. Needs a decision, see §5 |
| faceted (4/0) | `cmdk` + our `Popover` + radix `Slot` (Dice UI) | `@ui-sdk/react/select` with `multiple` + `SelectInput` + `SelectSelectAll`, or `@ui-sdk/react/combobox` `multiple` | Used by four data-table filters; counts per option render inside items |
| file-upload (2/2) | custom (Dice UI): Effect fibers, previews, progress, radix `Slot`/`Direction` | `@ui-sdk/react/file-input` for trigger, dropzone, list, remove; keep our upload logic | FileInput covers choose/drop/paste, accept, limits, validation, folders, announcements; its native input has `pointer-events: none` (tests need `userEvent.setup({ pointerEventsCheck: 0 })`) |

### 2.3 No primitive: styling-only markup stays

Swap radix `Slot` for `renderElement` from `@ui-sdk/react/primitive` where the file has `asChild`.

| Our component | Built on today | ui-sdk equivalent | Notable differences / risk |
| --- | --- | --- | --- |
| alert (24/24) | plain markup + cva | none — plain styled markup stays | |
| aspect-ratio (0/0) | radix `AspectRatio` | none — a `div` with Tailwind `aspect-*` | |
| attachment (0/0) | plain + radix `Slot` + `Button` | none — markup stays | `Slot` → `renderElement` |
| badge (5/1) | plain + radix `Slot` + cva | none — markup stays | `Slot` → `renderElement` |
| breadcrumb (1/1) | plain + radix `Slot` | none — markup stays | `Slot` → `renderElement` |
| bubble (0/0) | plain + radix `Slot` | none — markup stays | |
| button-group (3/3) | plain `role="group"` + radix `Slot` + our `Separator` | none — markup stays (`Toolbar` if it ever needs one tab stop and arrows) | |
| card (8/7) | plain | none | |
| direction (8/0) | radix `Direction` provider and `useDirection` | none — delete the provider; keep a small `useDirection` of ours (reads `dir` from the closest element or `getComputedStyle(el).direction`) | ui-sdk has no exported direction hook; `checkDirection` exists only in testing |
| empty (1/1) | plain | none | |
| item (5/5) | plain + radix `Slot` + `Separator` | none | `Slot` → `renderElement` |
| kbd (1/0) | plain | none (ui-sdk `*Shortcut` parts render platform keys from a `shortcut` string; use them where an item has a real shortcut) | |
| marker (0/0) | plain + radix `Slot` | none | |
| message (0/0) | plain | none | |
| sidebar (2/2) | plain + radix `Slot` + our `Sheet`, `Tooltip`, `Input`, `Skeleton`, `Separator`, atoms | none for the frame; swaps follow its children (Sheet → Drawer/Dialog, Tooltip) | |
| skeleton (18/10) | plain | none | |
| spinner (7/6) | lucide icon | none | |
| sticky-table (4/3) | plain + our `Table` | none | |
| table (5/0) | plain | none | |

### 2.4 Build from `@ui-sdk/core` behaviours

| Our component | Built on today | ui-sdk equivalent | Notable differences / risk |
| --- | --- | --- | --- |
| stepper (2/2) | custom (Dice UI): `role="tablist"/"tab"/"tabpanel"`, own arrow-key roving, radix `Direction`/`Slot`, atoms, 1530 lines | Simplest: `@ui-sdk/react/tabs` styled as steps (it already is a tablist). Otherwise a primitive on `createRovingFocus` (stable) via `definePrimitive` + `createParts` | `SKILL.md` names a stepper as a component to build from core; agent-ready asks that the step-completing button be a ui-sdk part |
| tour (2/0) | custom (Dice UI) on `@floating-ui/react-dom`, own focus trap, Escape, scroll lock, `createPortal` | `@ui-sdk/react/popover` per step with `anchor` = the target element or selector, a `createPopoverController`, `modal="trap-focus"` or `true`; or a primitive on `createPopup` + `position` + `bindLayer` | Removes floating-ui; Popover closes with `anchor-hidden` if the target leaves; the spotlight mask stays our markup |
| action-bar (0/0) | custom: `role="toolbar"`, roving focus groups, document Escape listener, `createPortal` | `@ui-sdk/react/toolbar` (`Toolbar`, `ToolbarButton`, `ToolbarGroup`, `ToolbarSeparator`) + `bindLayer` for Escape | Portal + z-index sits under modals (§1.4) |
| message-scroller (0/0) | `@shadcn/react/message-scroller` | `createStickToBottom` (`ui-sdk/apps/docs/content/docs/core/behaviors/create-stick-to-bottom.mdx`) | |
| sortable (2/0) | `@dnd-kit/core`, `/sortable`, `/modifiers`, `/utilities`, radix `Slot`, `createPortal` overlay | `createReorder` (stable: 8 `@stable`, 0 `@experimental` in `foundation/drag-and-drop/reorder.ts`) | Covers drag with a 3 px threshold, keyboard pick-up (Space/Enter, arrows, Escape), drag by a handle, grids, a dragged copy, screen-reader announcements, one callback on drop (`create-reorder.mdx`). Needs a primitive (`definePrimitive` + `createParts`). Only consumer is `data-table-sort-menu`. Can stay on dnd-kit for the first PR |

### 2.5 Keep third-party

| Our component | Built on today | ui-sdk equivalent | Notable differences / risk |
| --- | --- | --- | --- |
| chart (0/0) | `recharts` | none — keep recharts | Its tooltips are recharts', not a popup |
| data-table/ (folder, 24 files; 177 import lines name it) | `@tanstack/react-table`; consumes our `popover`, `faceted` (cmdk), `select`, `input`, `input-group`, `separator`, `slider`, `label`, `dropdown-menu`, `calendar` (+ `react-day-picker` types directly in `data-table-date-filter.tsx`), `sortable` (dnd-kit), `table`, `skeleton`, `badge`, `direction`, `button` | Keep TanStack Table; swap the primitives it consumes per the rows above | Date filter: `Date`/`{from,to}` → ISO strings; faceted filter → Select/Combobox multiple; sort menu → `createReorder` or keep dnd-kit; 7 files read `direction` |
| data-grid/ (folder, 18 files; 136 import lines name it) | `@tanstack/react-table`, `@tanstack/react-virtual`, own `role="grid"` keyboard; consumes `popover` (`PopoverAnchor asChild` cell editor, `data-grid-cell-variants.tsx:1307`), `dropdown-menu` as a context menu opened at `x,y` through a hidden positioned trigger (`data-grid-context-menu.tsx:65-123`), `command` (select and multi-select cells), `calendar`, `dialog` (paste), `tooltip`, `checkbox`, `switch`, `textarea`, `input`, `skeleton`, `badge`, `direction`, `button`, and `sonner` directly (3 files) | Keep TanStack Table and TanStack Virtual | Cell editor: `anchor` prop replaces `PopoverAnchor`. Context menu: `Menu` + `MenuContextTrigger` on the grid body replaces the hidden-trigger trick. Select cells: `Combobox` (multiple with chips). ui-sdk's `createGridFocus`, `createCellRange`, `createVirtualizer` and `createInlineEdit` match what the grid hand-rolls, but the first three are `@experimental` (6, 10 and 5 tags), so don't port the grid's core onto them in this PR |

## 3. Dependencies after

From `ui/package.json` (and the root catalog, `apps/inventory/package.json`, `.syncpackrc.json`):

| Dependency | After the migration | Condition |
| --- | --- | --- |
| `radix-ui` | remove | Every `Slot`/`Direction` use replaced, including `packages/review/src/Row/Overlay.component.tsx` (imports `Slot`); update `.oxlintrc.atoms.jsonc`, which names `@radix-ui/react-use-*`, `@radix-ui/react-compose-refs` and `radix-ui/internal` |
| `@base-ui/react` | remove | Only `combobox.tsx` imports it; also listed in `apps/inventory/package.json` and the root `package.json` |
| `cmdk` | remove | command, faceted, data-grid cells ported |
| `vaul` | remove | drawer ported |
| `sonner` | remove | 29 importing files ported, test mocks rewritten; `.oxlintrc.assertions.jsonc` names `sonner.tsx` |
| `react-day-picker` | remove | calendar ported, ISO-string boundary in data-table and data-grid |
| `embla-carousel-react` | remove | carousel ported or deleted |
| `input-otp` | remove | input-otp ported or deleted |
| `react-resizable-panels` | remove | resizable ported or deleted |
| `@shadcn/react` | remove | message-scroller on `createStickToBottom` or deleted |
| `@floating-ui/react-dom` | remove | tour on Popover `anchor` / `position` |
| `tw-animate-css` | remove | every `animate-in`/`animate-out`/`animate-accordion-*` rewritten to `data-starting-style`/`data-ending-style` transitions; otherwise keep |
| `@dnd-kit/core`, `/sortable`, `/modifiers`, `/utilities` | remove only if sortable moves to `createReorder` | `packages/tooling/tool/cli/test/Boundaries.test.ts` mentions `@dnd-kit` |
| `@tanstack/react-table` | keep | data-table, data-grid, catalog and review packages |
| `@tanstack/react-virtual` | keep | `createVirtualizer` is `@experimental` |
| `recharts` | keep | chart |
| `lucide-react` | keep | Without `web.css`, ui-sdk draws no icons |
| `class-variance-authority`, `cn` | keep | Our variants; note `className` may be a function (below) |
| `@effect/atom-react`, `effect`, fonts, `@beep/*` | keep | |
| `@ui-sdk/react`, `@ui-sdk/core` | **add**, both pinned to exactly `0.1.0-beta.24` | `@ui-sdk/core` is a peer of `@ui-sdk/react` (`^0.1.0-beta.24` as published); install both so helpers share one core (`installation.mdx`). Peers `react >=19`, `@types/react >=19.2.10`: our catalog has React `^19.3.1`, `@types/react` `^19.3.3` |

`components.json` files (`ui/`, `apps/inventory/`, `packages/access/web/`, `packages/catalog/web/`) point the shadcn CLI
at registries that emit Radix code; after the move, `shadcn add` would reintroduce removed dependencies.

One wrapper hazard: ui-sdk `className` can be a function of state (`PartProps`). Our wrappers do
`className={cn("…", className)}`. Either type the wrapper's `className` as `string` (simplest, matches today) or
compose: `className={(s) => cn("…", typeof className === "function" ? className(s) : className)}`.

## 4. Testing aids ui-sdk ships

### `@ui-sdk/core/testing`

Exports (`ui-sdk/packages/core/src/testing.ts`): `mount`, `checkPattern`, `checkServer`, `checkDirection`, `settle`,
`setPlatform`, `partAttrs`, `partState`, `partPresent`.

| Aid | What it does (`ui-sdk/packages/core/skills/ui-sdk/references/testing.md`) | Where it applies to us |
| --- | --- | --- |
| `checkPattern(el, pattern)` | Checks roles, names, states, part references and keyboard against a WAI-ARIA pattern; one error listing every problem. Patterns: `listbox`, `menu`, `menubar`, `tabs`, `radio-group`, `toolbar`, `tree`, `dialog`, `alertdialog`, `disclosure`, `accordion`, `combobox`, `slider`, `switch`, `checkbox` | **Not** on ui-sdk's own components ("Our components are tested already"). On what we build from core: stepper (`tabs`), action-bar (`toolbar`), and the data-grid's own `role="grid"` has no pattern in the list |
| `mount(primitive, options, markup)` + `keys`, `type`, `click`, `hover`, `drag` | Mounts a core primitive without React; `view.state`, `view.changes`, `view.announced`, `view.part()` | Primitives we write (stepper, sortable on `createReorder`, tour if built on `createPopup`) |
| `checkServer`, `checkDirection` | Server output renders; behaviour holds in both directions | Same primitives. Our data-table tests already use `react-dom/server` |
| `settle()` | Waits for delayed state (focus into an opened menu, tooltip-derived names); wrap in `act` in React | Every interaction test that opens a popup |
| `globalThis.__UI_SDK_STRICT__ = true` | Development warnings fail the test | Our vitest setup |

jsdom stubs to add before anything opens (testing.md, "jsdom"): `showPopover`, `hidePopover`, `getAnimations`,
`scrollIntoView`, `checkVisibility`, `getClientRects`, `elementFromPoint`, `elementsFromPoint`, `ResizeObserver`, and
a `[popover] { display: block !important }` style. Assign them, don't `??=`. `ui/vitest.config.ts` has no setup
file today; add one (our `limits` come from `vitest.shared.ts`). jsdom can't check top-layer placement, layout,
form reset of custom elements or colour contrast: those need a real browser (the repo's Playwright route).

### The agent test (`ui-sdk/packages/core/skills/ui-sdk/references/agent-ready.md`)

`createAgent()` from `@ui-sdk/react/agent` reads every ui-sdk component on the page: `agent.snapshot()` lists label,
state and actions; `agent.act({ steps: [{ ref: "Project name", action: "setValue", args: ["Atlas"] }] })` drives
them through the components' APIs, so `details.source === "agent"` and `details.cancel()` work. The test renders a
screen, asserts every snapshot entry has a label, asserts named controls are present, runs one `act` step per control
and checks the DOM, and flips `allow` to prove a `data-agent-confirm` control is refused, then runs.

How it applies:

- It is the cheapest proof that a screen is fully migrated: a plain `<button>`, bare `<input>`/`<select>` or
  `FieldControl` is invisible to `snapshot()`, so a leftover non-ui-sdk control fails the label/presence check.
- Candidates for `data-agent-confirm`: Confirm on the import's review ("Import 149 items"), the take-back button on
  the Result step, delete actions in menus.
- Naming rules it enforces that affect our markup: labels unique where they sit ("Tip" and "Custom tip" collide),
  one Menu per row with a row-named trigger, `keepMounted` on a dialog with several triggers so its title names it.
- One bridge per test file (it has no `destroy`), unmount between tests.

## 5. Gaps, beta risks and bugs

### Beta status and version pinning

- "UI SDK is currently in beta" (`ui-sdk/apps/docs/content/docs/core/changelog/introducing-ui-sdk.mdx:487`), launched
  2026-11-12; 24 beta releases between then and 2026-12-03 (`ui-sdk/packages/core/CHANGELOG.md`). `@ui-sdk/react`
  re-releases with every core version.
- Stability tags in source: 1,391 `@stable`, 427 `@experimental`, 37 `@internal` across `packages/core/src` and
  `packages/react/src`. Experimental clusters that touch us: the shared popup prop and state types
  (`PopupTriggerProps`, `PopupContentProps`, `PopupContentState` in `foundation/popups/popup-slots.ts`, 14 tags), so
  a wrapper's `side`/`align` prop types may shift; `DialogViewport`; `ToastActionDetails`; `createGridFocus`,
  `createCellRange`, `createVirtualizer`; Segmented Control, Color Picker, Image Cropper, Timeline, Waterfall,
  Rating.
- Pin exactly: `"@ui-sdk/react": "0.1.0-beta.24"`, `"@ui-sdk/core": "0.1.0-beta.24"` in the catalog, and add both to
  `.syncpackrc.json` beside `radix-ui`'s old entry. A caret on a prerelease (`^0.1.0-beta.24`) accepts every later
  `0.1.0-beta.N`. Move both together, reading `packages/react/CHANGELOG.md` and `packages/core/CHANGELOG.md` for the
  range; beta.24 alone added `SelectScrollUpArrow`/`DownArrow` and `thumbAlignment`.

### What ui-sdk lacks that we have

| Ours | Status in ui-sdk | Route |
| --- | --- | --- |
| Sheet | no component | Drawer with `side`, or Dialog styled to an edge |
| Context menu as its own component | Menu + `MenuContextTrigger` | §2.2 |
| TooltipProvider | no provider | `delay` in our wrapper |
| Direction provider / `useDirection` | no provider, no exported hook | our own hook |
| Stepper, Tour, Sidebar, Action bar | not shipped | §2.4 |
| Native select | no wrapper | keep markup or Select |
| Chart, data table, data grid | not shipped | keep recharts / TanStack |
| Aspect ratio, card, badge, breadcrumb, kbd, skeleton, spinner, empty, item, table | not shipped (styling only) | keep markup |
| Sortable list | behaviour only (`createReorder`) | primitive, or keep dnd-kit |
| Message scroller | behaviour only (`createStickToBottom`) | primitive, or delete |

### Gotchas collected above, in one list

1. Radix `SelectLabel` is a group label; ui-sdk `SelectLabel` names the select. Use `SelectGroupLabel`.
2. Our Select defaults to item-aligned; ui-sdk opens as a popup unless `alignItemWithTrigger`.
3. cmdk `onSelect(value)` becomes `onSelect(event, details)`; sonner `action.onClick` becomes `action.onAction`.
4. Menu "stay open" is `closeOnSelect={false}`, not `preventDefault()` in `onSelect` (that skips `onAction` on Command; for Menu not verified).
5. Tooltip default delay 600 ms against our 0; hover card 600/300.
6. `data-slot` is the part's: wrapper-set slot names for primitive parts are dropped.
7. Single-value Accordion and ToggleGroup are arrays; Select/Tabs/Radio give `null`, not `""`.
8. Calendar values are ISO strings, not `Date`.
9. Popups are top layer: `space-y-*`/`divide-y`/`*:` match open content; clicks bubble to clickable rows; our
   `createPortal` + `z-index` pieces sit under modals; a popover form inside another form nests unless `container`.
10. Menu, Select, Combobox, Date Picker content keep the UA popover border/padding/background without `web.css`.
11. A trigger's click handler doesn't run when an agent or controller opens a popup: popup content must come from
    `payload` or state, not from the trigger's `onClick` (`agent-ready.md`, item 3).
12. `minLength` doesn't stop an agent-set value; use `pattern` or our own validation.
13. `className`/`style` may be functions; `cn(…, className)` assumes strings.
14. Docs' controlled examples and the "AboveModals" sample use `useState`/`useEffect`, which our `bun run check`
    refuses; translate to atoms.

### Bugs

None found: nothing was run. When a component contradicts its doc page, `SKILL.md` says: work around it, then offer to
report it once; never file an issue without a yes (`ui-sdk/packages/core/skills/ui-sdk/references/report-a-bug.md`).

### Reading the installed docs

After install, each package ships its docs as Markdown (`files: ["dist", "docs"]` in `packages/react/package.json`;
`scripts/check-packages.mjs:37` requires `docs/llms.txt` in every package):

1. `node_modules/@ui-sdk/react/docs/llms.txt`: the index; read it first.
2. `node_modules/@ui-sdk/react/docs/components/<name>.md`: one page per component (Composition, API, data
   attributes, CSS variables, reasons). Read only the ones a task needs.
3. `docs/agents.md` for the bridge; `docs/core.md` only when building from core, and search it by heading (over
   300 KB); `docs/rendering.md` beside it.
4. `node_modules/@ui-sdk/core/dist/web.css` is the only place the default look's sizes and icons are written down.
5. Don't read `dist/*.js`; the `.d.ts` files and the docs are the API (`SKILL.md`).

Where bun puts `node_modules/@ui-sdk/*` in this workspace (root or the package's own folder) is not verified.

### Open questions for the packet (product or design calls, not mechanics)

- `native-select` (8 importers): keep the native `<select>` (phone picker, invisible to the agent bridge) or move
  to ui-sdk `Select`.
- 18 components have no importer today (accordion, action-bar, aspect-ratio, attachment, bubble, carousel, chart,
  combobox, context-menu, input-otp, marker, menubar, message, message-scroller, navigation-menu, pagination,
  resizable, tabs): port them, or delete them in the migration PR and drop their dependencies.
- `sortable`: port to `createReorder` in this PR (drops four `@dnd-kit` packages) or keep dnd-kit.
- Sheet on phones: ui-sdk Drawer (adds swipe and snap) or a Dialog styled to an edge (today's behaviour).

## 6. Sources

In the ui-sdk clone (`~/YeeBois/references/ui-inspiration/ui-sdk`, HEAD `c0159a7b`):

- `packages/core/skills/ui-sdk/SKILL.md`
- `packages/core/skills/ui-sdk/references/build-interface.md`, `styles.md`, `testing.md`, `agent-ready.md`,
  `report-a-bug.md` (pointer only)
- `apps/docs/content/docs/react/installation.mdx`, `parts-and-composition.mdx`, `styling-and-animation.mdx`,
  `popups.mdx`, `state-and-events.mdx`, `forms.mdx`, `rendering.mdx`, `server-rendering.mdx`, `controllers.mdx`
- `apps/docs/content/docs/react/components/`: `popover.mdx`, `toast.mdx`, `dialog.mdx`, `drawer.mdx`, `menu.mdx`,
  `menubar.mdx`, `tooltip.mdx`, `accordion.mdx`, `select.mdx`, `tabs.mdx`, `toggle.mdx`, `slider.mdx`,
  `checkbox.mdx`, `calendar.mdx`, `command.mdx`, `resizable.mdx`, `hover-card.mdx`, `input.mdx`, `label.mdx`,
  `button.mdx`, `field.mdx`, `file-input.mdx`; section headings of the rest
- `apps/docs/content/docs/core/behaviors/`: `animate-in.mdx`, `create-reorder.mdx`; descriptions and headings of
  every other behaviour page
- `apps/docs/content/docs/core/changelog/introducing-ui-sdk.mdx`
- `apps/docs/components/data-attributes.tsx`, `apps/docs/lib/data-attributes.ts` (how attribute tables are generated)
- `packages/react/package.json`, `packages/react/CHANGELOG.md`, `packages/core/package.json`,
  `packages/core/CHANGELOG.md`
- `packages/react/src/*.tsx` export lists; `packages/react/src/render-element.ts`; `packages/react/src/use-primitive.tsx`
- `packages/core/src/layer.css`, `packages/core/src/web.css` (tokens, slot names, state attributes)
- `packages/core/src/foundation/platform/position.ts`, `foundation/popups/popup.ts`, `foundation/popups/popup-slots.ts`
- `packages/core/src/components/toast/toaster.ts`, `components/menu/menu.ts`, `menu-api.ts`,
  `components/command/command.ts`, `components/combobox/combobox.ts`, `components/tabs/tabs.ts`,
  `components/select/select.ts`, `packages/core/src/testing.ts`
- `examples/components/popover/react/animation.tsx`
- `scripts/check-packages.mjs`
- `npm view @ui-sdk/react` (version, dist-tags, peer dependencies), 2026-12-09

In this worktree:

- `packages/foundation/ui-system/ui/package.json`, `components.json`, `vitest.config.ts`, `src/theme.css`
- imports of every file in `src/components/*.tsx`, `src/components/data-table/*`, `src/components/data-grid/*`;
  read in part: `popover.tsx`, `button.tsx`, `sonner.tsx`, `select.tsx`, `tooltip.tsx`, `direction.tsx`,
  `sheet.tsx`, `drawer.tsx`, `dropdown-menu.tsx`, `alert-dialog.tsx`, header comments of the custom components,
  `data-table/data-table-date-filter.tsx`, `data-grid/data-grid-context-menu.tsx`, `data-grid/data-grid-cell-variants.tsx`
- `packages/client/src/Toast.browser.ts`, `apps/inventory/src/web/Shell/Root.component.tsx`,
  `apps/inventory/public/_headers`, `packages/review/src/Row/Overlay.component.tsx`
- `.oxlintrc.atoms.jsonc`, `.oxlintrc.assertions.jsonc`, `.syncpackrc.json`, root `package.json`
