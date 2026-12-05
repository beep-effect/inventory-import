"use client"

import { Direction } from "radix-ui"

function DirectionProvider({
  dir,
  direction,
  children
}: React.ComponentProps<typeof Direction.DirectionProvider> & {
  direction?: React.ComponentProps<typeof Direction.DirectionProvider>["dir"]
}) {
  return <Direction.DirectionProvider dir={direction ?? dir}>{children}</Direction.DirectionProvider>
}

const useDirection = Direction.useDirection

export {
  /**
   * Set the reading direction inherited by controls in a subtree.
   *
   * @category constructors
   */
  DirectionProvider,
  /**
   * Read the direction used by the surrounding controls.
   *
   * @category getters
   */
  useDirection
}
