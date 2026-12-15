"use client"

import { Menubar as MenubarPart } from "@ui-sdk/react/menubar"
import { cn } from "cn"

import { popupParts } from "@inventory/ui/PopupParts.data"

// ui-sdk's Menubar: a row of plain menus from `menu.tsx` (`<Menu><MenuTrigger /><MenuContent /></Menu>`), one tab stop,
// arrow keys between the triggers and between open menus. It has no trigger or content parts of its own, so the
// triggers' look lives here, on the bar's direct children that carry the menu trigger's own slot. A menu inside a
// menubar always opens as a popover; pass `align="start" alignOffset={-4} sideOffset={8}` on its `MenuContent` for
// the bar's former placement. Give the bar an `aria-label`.
function Menubar({
  className,
  ...props
}: Omit<React.ComponentProps<typeof MenubarPart>, "className"> & { readonly className?: string }) {
  return <MenubarPart className={cn(popupParts.Menubar.className, className)} {...props} />
}

export {
  /**
   * Move between an application's menus from one bar, with one tab stop and the arrow keys.
   *
   * @category constructors
   */
  Menubar
}
