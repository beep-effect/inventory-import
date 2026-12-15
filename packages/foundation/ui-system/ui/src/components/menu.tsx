"use client"

import {
  MenuCheckboxItem as MenuCheckboxItemPart,
  MenuContent as MenuContentPart,
  MenuContextTrigger as MenuContextTriggerPart,
  MenuGroupLabel as MenuGroupLabelPart,
  MenuGroup as MenuGroupPart,
  MenuItemIcon as MenuItemIconPart,
  MenuItemIndicator as MenuItemIndicatorPart,
  MenuItem as MenuItemPart,
  Menu as MenuPart,
  MenuRadioGroup as MenuRadioGroupPart,
  MenuRadioItem as MenuRadioItemPart,
  MenuSeparator as MenuSeparatorPart,
  MenuShortcut as MenuShortcutPart,
  MenuSubContent as MenuSubContentPart,
  MenuSub as MenuSubPart,
  MenuSubTrigger as MenuSubTriggerPart,
  MenuTrigger as MenuTriggerPart
} from "@ui-sdk/react/menu"
import type { VariantProps } from "class-variance-authority"
import { cva } from "class-variance-authority"
import { cn } from "cn"
import { CheckIcon, ChevronRightIcon, CircleIcon } from "lucide-react"

import { kitChoices } from "@inventory/ui/KitChoices.data"
import { nativeParts } from "@inventory/ui/NativeParts.data"
import { popupParts } from "@inventory/ui/PopupParts.data"

const MenuHost = nativeParts.Menu.bind({ Menu: MenuPart })
const MenuContextTriggerHost = nativeParts.MenuContextTrigger.bind({ MenuContextTrigger: MenuContextTriggerPart })
const MenuGroupHost = nativeParts.MenuGroup.bind({ MenuGroup: MenuGroupPart })
const MenuRadioGroupHost = nativeParts.MenuRadioGroup.bind({ MenuRadioGroup: MenuRadioGroupPart })
const MenuSubHost = nativeParts.MenuSub.bind({ MenuSub: MenuSubPart })

// ui-sdk's Menu: one component for the dropdown (a `MenuTrigger`) and the context menu (a `MenuContextTrigger`). The
// content opens in the browser's top layer, in place in the tree (no portal), and keeps the browser's popover box, so
// our `border`, `bg-popover` and `p-1` override it. Each part writes its own `data-slot` (`menu-content`, `menu-item`,
// ...); `className` is a string here. The content grows from `--transform-origin` on `data-starting-style` and shrinks
// back on `data-ending-style`.

const contentClasses =
  "min-w-[8rem] origin-(--transform-origin) overflow-x-hidden overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground transition-[opacity,scale] duration-150 outline-none data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 motion-reduce:transition-none"

const itemClasses =
  "relative flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-accent data-highlighted:text-accent-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"

// Local change, for the checkbox and the radio item: the tick or dot sits on the right and the item starts at the
// menu's own padding, so an item's icon lines up with the icons of plain items in the same menu (shadcn's
// "checkboxes with icons" layout). The registry copy keeps a left gutter for the mark. The context menu drew it on the
// left; one menu has one placement, and the right one is kept.
const indicatorClasses = "pointer-events-none absolute right-2 flex size-3.5 items-center justify-center"

function Menu({ ...props }: React.ComponentProps<typeof MenuPart>) {
  return <MenuHost {...props} />
}

// Local addition: a trigger that fills a table cell (@inventory/data-table): `heading` is a column's heading, its icons
// quiet; `total` a totals cell's calculation, in figures that line up. Both draw the hover, the open menu and the
// focus ring inside the cell. With no variant the trigger draws nothing of its own, as before.
const menuTriggerVariants = cva("", {
  variants: {
    variant: kitChoices.menuTriggerVariant.bind({
      default: "",
      heading:
        "gap-1.5 px-2 hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset data-open:bg-accent [&_svg]:text-muted-foreground",
      total:
        "px-2 py-2 tabular-nums hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset data-open:bg-accent"
    })
  },
  defaultVariants: { variant: kitChoices.menuTriggerVariant.initial }
})

function MenuTrigger({
  className,
  variant = kitChoices.menuTriggerVariant.initial,
  ...props
}: Omit<React.ComponentProps<typeof MenuTriggerPart>, "className"> &
  VariantProps<typeof menuTriggerVariants> & { readonly className?: string }) {
  const triggerClass = variant === "default" ? className : cn(menuTriggerVariants({ variant }), className)
  return <MenuTriggerPart {...(triggerClass === undefined ? {} : { className: triggerClass })} {...props} />
}

// A context menu's area: a right-click, a long press, Shift+F10 or the menu key opens the menu at the pointer. Give it
// `tabIndex={0}` so the keyboard can reach it.
function MenuContextTrigger({ ...props }: React.ComponentProps<typeof MenuContextTriggerPart>) {
  return <MenuContextTriggerHost {...props} />
}

function MenuContent({
  className,
  sideOffset = 4,
  ...props
}: Omit<React.ComponentProps<typeof MenuContentPart>, "className"> & { readonly className?: string }) {
  return (
    <MenuContentPart
      sideOffset={sideOffset}
      className={cn(popupParts.MenuContent.className, contentClasses, className)}
      {...props}
    />
  )
}

function MenuGroup({ ...props }: React.ComponentProps<typeof MenuGroupPart>) {
  return <MenuGroupHost {...props} />
}

function MenuGroupLabel({
  className,
  inset,
  ...props
}: Omit<React.ComponentProps<typeof MenuGroupLabelPart>, "className"> & {
  readonly className?: string
  readonly inset?: boolean
}) {
  return (
    <MenuGroupLabelPart
      data-inset={inset === true ? "" : undefined}
      className={cn(popupParts.MenuGroupLabel.className, className)}
      {...props}
    />
  )
}

function MenuItem({
  className,
  inset,
  variant = "default",
  destructive,
  ...props
}: Omit<React.ComponentProps<typeof MenuItemPart>, "className"> & {
  readonly className?: string
  readonly inset?: boolean
  readonly variant?: "default" | "destructive"
}) {
  return (
    <MenuItemPart
      destructive={variant === "destructive" || destructive === true}
      data-inset={inset === true ? "" : undefined}
      data-variant={variant}
      className={cn(itemClasses, popupParts.MenuItem.className, className)}
      {...props}
    />
  )
}

// Local addition: `icons="muted"` draws the item's icons quiet, as a sub-menu's trigger draws its own.
const menuCheckboxItemVariants = cva("", {
  variants: {
    icons: kitChoices.menuCheckboxItemIcons.bind({
      default: "",
      muted: "[&_svg:not([class*='text-'])]:text-muted-foreground"
    })
  },
  defaultVariants: { icons: kitChoices.menuCheckboxItemIcons.initial }
})

function MenuCheckboxItem({
  className,
  children,
  icons = kitChoices.menuCheckboxItemIcons.initial,
  ...props
}: Omit<React.ComponentProps<typeof MenuCheckboxItemPart>, "className" | "children"> &
  VariantProps<typeof menuCheckboxItemVariants> & {
    readonly className?: string
    readonly children?: React.ReactNode
  }) {
  return (
    <MenuCheckboxItemPart
      className={cn(itemClasses, popupParts.MenuCheckboxItem.className, menuCheckboxItemVariants({ icons }), className)}
      {...props}
    >
      <MenuItemIndicatorPart className={indicatorClasses}>
        <CheckIcon className="size-4" aria-hidden="true" />
      </MenuItemIndicatorPart>
      {children}
    </MenuCheckboxItemPart>
  )
}

function MenuRadioGroup({ ...props }: React.ComponentProps<typeof MenuRadioGroupPart>) {
  return <MenuRadioGroupHost {...props} />
}

function MenuRadioItem({
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof MenuRadioItemPart>, "className" | "children"> & {
  readonly className?: string
  readonly children?: React.ReactNode
}) {
  return (
    <MenuRadioItemPart className={cn(itemClasses, popupParts.MenuRadioItem.className, className)} {...props}>
      <MenuItemIndicatorPart className={indicatorClasses}>
        <CircleIcon className="size-2 fill-current" aria-hidden="true" />
      </MenuItemIndicatorPart>
      {children}
    </MenuRadioItemPart>
  )
}

function MenuItemIndicator({
  className,
  ...props
}: Omit<React.ComponentProps<typeof MenuItemIndicatorPart>, "className"> & { readonly className?: string }) {
  return <MenuItemIndicatorPart className={cn(popupParts.MenuItemIndicator.className, className)} {...props} />
}

function MenuItemIcon({
  className,
  ...props
}: Omit<React.ComponentProps<typeof MenuItemIconPart>, "className"> & { readonly className?: string }) {
  return <MenuItemIconPart className={cn(popupParts.MenuItemIcon.className, className)} {...props} />
}

function MenuSeparator({
  className,
  ...props
}: Omit<React.ComponentProps<typeof MenuSeparatorPart>, "className"> & { readonly className?: string }) {
  return <MenuSeparatorPart className={cn(popupParts.MenuSeparator.className, className)} {...props} />
}

// The part ui-sdk draws for an item's `shortcut` prop, which is the preferred way to show one: it prints the keys for
// the platform and sets `aria-keyshortcuts`. Placed by hand, it shows its children.
function MenuShortcut({
  className,
  ...props
}: Omit<React.ComponentProps<typeof MenuShortcutPart>, "className"> & { readonly className?: string }) {
  return <MenuShortcutPart className={cn(popupParts.MenuShortcut.className, className)} {...props} />
}

function MenuSub({ ...props }: React.ComponentProps<typeof MenuSubPart>) {
  return <MenuSubHost {...props} />
}

function MenuSubTrigger({
  className,
  inset,
  children,
  ...props
}: Omit<React.ComponentProps<typeof MenuSubTriggerPart>, "className" | "children"> & {
  readonly className?: string
  readonly inset?: boolean
  readonly children?: React.ReactNode
}) {
  return (
    <MenuSubTriggerPart
      data-inset={inset === true ? "" : undefined}
      className={cn(itemClasses, popupParts.MenuSubTrigger.className, className)}
      {...props}
    >
      {children}
      <ChevronRightIcon className="ml-auto size-4 rtl:-scale-x-100" aria-hidden="true" />
    </MenuSubTriggerPart>
  )
}

function MenuSubContent({
  className,
  ...props
}: Omit<React.ComponentProps<typeof MenuSubContentPart>, "className"> & { readonly className?: string }) {
  return (
    <MenuSubContentPart className={cn(popupParts.MenuSubContent.className, contentClasses, className)} {...props} />
  )
}

export {
  /**
   * Open a list of actions from a button, or at the pointer from a context area.
   *
   * @category constructors
   */
  Menu,
  /**
   * Open the menu from its button.
   *
   * @category constructors
   */
  MenuTrigger,
  /**
   * Open the menu at the pointer from an area, with a right-click, a long press or Shift+F10.
   *
   * @category constructors
   */
  MenuContextTrigger,
  /**
   * Choose among the commands displayed in the open menu.
   *
   * @category constructors
   */
  MenuContent,
  /**
   * Organize related commands into a group within the menu.
   *
   * @category constructors
   */
  MenuGroup,
  /**
   * Read the heading of a group of commands in the menu.
   *
   * @category constructors
   */
  MenuGroupLabel,
  /**
   * Invoke a command from the menu.
   *
   * @category constructors
   */
  MenuItem,
  /**
   * Turn an option on or off in the menu and see its check mark.
   *
   * @category constructors
   */
  MenuCheckboxItem,
  /**
   * Keep related choices in the menu under a single selected value.
   *
   * @category constructors
   */
  MenuRadioGroup,
  /**
   * Choose one of the mutually exclusive options in a menu group.
   *
   * @category constructors
   */
  MenuRadioItem,
  /**
   * See the check or dot of a checked option in the menu.
   *
   * @category constructors
   */
  MenuItemIndicator,
  /**
   * Recognize a command by its icon, which screen readers and typeahead skip.
   *
   * @category constructors
   */
  MenuItemIcon,
  /**
   * Distinguish adjacent sets of commands in the menu.
   *
   * @category constructors
   */
  MenuSeparator,
  /**
   * Read the keyboard shortcut displayed beside a menu command.
   *
   * @category constructors
   */
  MenuShortcut,
  /**
   * Group the trigger and nested list for a submenu of the menu.
   *
   * @category constructors
   */
  MenuSub,
  /**
   * Open a nested list of commands from within the menu.
   *
   * @category constructors
   */
  MenuSubTrigger,
  /**
   * Choose among the commands in an open submenu of the menu.
   *
   * @category constructors
   */
  MenuSubContent
}
