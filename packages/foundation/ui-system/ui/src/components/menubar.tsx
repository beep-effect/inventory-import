"use client"

import { Menubar as MenubarPart } from "@ui-sdk/react/menubar"
import { cn } from "cn"

// ui-sdk's Menubar: a row of plain menus from `menu.tsx` (`<Menu><MenuTrigger /><MenuContent /></Menu>`), one tab stop,
// arrow keys between the triggers and between open menus. It has no trigger or content parts of its own, so the
// triggers' look lives here, on the bar's direct children that carry the menu trigger's own slot. A menu inside a
// menubar always opens as a popover; pass `align="start" alignOffset={-4} sideOffset={8}` on its `MenuContent` for
// the bar's former placement. Give the bar an `aria-label`.
function Menubar({
  className,
  ...props
}: Omit<React.ComponentProps<typeof MenubarPart>, "className"> & { readonly className?: string }) {
  return (
    <MenubarPart
      className={cn(
        "flex h-9 items-center gap-1 rounded-md border bg-background p-1 shadow-xs *:data-[slot=menu-trigger]:flex *:data-[slot=menu-trigger]:items-center *:data-[slot=menu-trigger]:rounded-sm *:data-[slot=menu-trigger]:px-2 *:data-[slot=menu-trigger]:py-1 *:data-[slot=menu-trigger]:text-sm *:data-[slot=menu-trigger]:font-medium *:data-[slot=menu-trigger]:outline-hidden *:data-[slot=menu-trigger]:select-none *:data-[slot=menu-trigger]:focus:bg-accent *:data-[slot=menu-trigger]:focus:text-accent-foreground *:data-[slot=menu-trigger]:data-open:bg-accent *:data-[slot=menu-trigger]:data-open:text-accent-foreground data-[orientation=vertical]:h-auto data-[orientation=vertical]:flex-col data-[orientation=vertical]:items-stretch",
        className
      )}
      {...props}
    />
  )
}

export {
  /**
   * Move between an application's menus from one bar, with one tab stop and the arrow keys.
   *
   * @category constructors
   */
  Menubar
}
