/**
 * The bottom drawer for review activity and confirmation on a phone. Keep the drawer in its own module so the
 * desktop review can load without fetching it.
 *
 * @packageDocumentation
 */

import type * as React from "react"

import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle
} from "@inventory/ui/components/drawer"

/**
 * What `PhoneDrawer` is given.
 *
 * @category models
 */
export type PhoneDrawerProps = {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  /** Where focus goes when the drawer closes: the control that opened it. */
  readonly finalFocus: () => HTMLElement | null
  readonly title: React.ReactNode
  readonly description: React.ReactNode
  /** The description is for a screen reader only. */
  readonly quietDescription?: boolean
  readonly footer?: React.ReactNode
  readonly children: React.ReactNode
}

/** A panel that rises from the bottom of a phone's screen: the activity, or the confirm. */
function PhoneDrawer(props: PhoneDrawerProps) {
  return (
    <Drawer side="bottom" open={props.open} onOpenChange={props.onOpenChange}>
      <DrawerContent showCloseButton={false} finalFocus={props.finalFocus}>
        <DrawerHeader>
          <DrawerTitle>{props.title}</DrawerTitle>
          <DrawerDescription {...(props.quietDescription === true ? { className: "sr-only" } : {})}>
            {props.description}
          </DrawerDescription>
        </DrawerHeader>
        {props.children}
        {props.footer === undefined ? null : <DrawerFooter>{props.footer}</DrawerFooter>}
      </DrawerContent>
    </Drawer>
  )
}

/**
 * A panel that rises from the bottom of a phone's screen: the activity, or the confirm. A module of its own, so the
 * drawer's code is fetched only on a phone, after the review is drawn, and never on a desk. The module's default
 * export, its only name, so React.lazy loads it as it is.
 *
 * @category constructors
 */
export default PhoneDrawer
