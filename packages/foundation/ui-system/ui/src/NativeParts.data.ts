/**
 * Parts whose roles, focus and state transitions belong to the host primitive.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"

import { ComponentDescription } from "@beep/kit-description/ComponentDescription"

const nativePart =
  <const Name extends string>(name: Name) =>
  (states: readonly [string, ...ReadonlyArray<string>]) => {
    const description = ComponentDescription.make({
      name,
      accessibility: ComponentDescription.accessibility.Native.make({}),
      words: [],
      tokens: [],
      states: A.map(states, (state) => [state, []] as const)
    })
    const bind = <Host>(hosts: Readonly<Record<string, Host> & Record<Name, Host>>) =>
      R.get<string, Host>(hosts, description.name).pipe(O.getOrThrow)
    return { description, bind }
  }

/**
 * Resolve each unstyled part in a renderer's registry without attaching a wrapper element.
 *
 * @category constants
 */
export const nativeParts = {
  Accordion: nativePart("Accordion")(["Closed", "Open"]),
  AlertDialog: nativePart("AlertDialog")(["Closed", "Open"]),
  AlertDialogTrigger: nativePart("AlertDialogTrigger")(["Rest"]),
  CollapsiblePanel: nativePart("CollapsiblePanel")(["Rest"]),
  CollapsibleTrigger: nativePart("CollapsibleTrigger")(["Rest"]),
  ComboboxItems: nativePart("ComboboxItems")(["Rest"]),
  ComboboxValue: nativePart("ComboboxValue")(["Rest"]),
  Dialog: nativePart("Dialog")(["Closed", "Open"]),
  DialogClose: nativePart("DialogClose")(["Rest"]),
  DialogTrigger: nativePart("DialogTrigger")(["Rest"]),
  Drawer: nativePart("Drawer")(["Closed", "Open"]),
  DrawerClose: nativePart("DrawerClose")(["Rest"]),
  DrawerTrigger: nativePart("DrawerTrigger")(["Rest"]),
  FileUploadItemDelete: nativePart("FileUploadItemDelete")(["Rest"]),
  FileUploadTrigger: nativePart("FileUploadTrigger")(["Rest"]),
  HoverCard: nativePart("HoverCard")(["Closed", "Open"]),
  Menu: nativePart("Menu")(["Closed", "Open"]),
  MenuContextTrigger: nativePart("MenuContextTrigger")(["Rest"]),
  MenuGroup: nativePart("MenuGroup")(["Rest"]),
  MenuRadioGroup: nativePart("MenuRadioGroup")(["Rest"]),
  MenuSub: nativePart("MenuSub")(["Closed", "Open"]),
  PaginationItem: nativePart("PaginationItem")(["Rest"]),
  Popover: nativePart("Popover")(["Closed", "Open"]),
  PopoverClose: nativePart("PopoverClose")(["Rest"]),
  PopoverTrigger: nativePart("PopoverTrigger")(["Rest"]),
  ResizablePanel: nativePart("ResizablePanel")(["Rest"]),
  Select: nativePart("Select")(["Closed", "Open"]),
  SelectArrow: nativePart("SelectArrow")(["Rest"]),
  SelectGroup: nativePart("SelectGroup")(["Rest"]),
  SelectItemIcon: nativePart("SelectItemIcon")(["Rest"]),
  SelectValue: nativePart("SelectValue")(["Rest"]),
  SelectValueIcon: nativePart("SelectValueIcon")(["Rest"]),
  ToggleIcon: nativePart("ToggleIcon")(["Rest"]),
  Tooltip: nativePart("Tooltip")(["Closed", "Open"]),
  TooltipTrigger: nativePart("TooltipTrigger")(["Rest"])
} as const
