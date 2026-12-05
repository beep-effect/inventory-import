"use client"

import { AspectRatio as AspectRatioPrimitive } from "radix-ui"

function AspectRatio({ ...props }: React.ComponentProps<typeof AspectRatioPrimitive.Root>) {
  return <AspectRatioPrimitive.Root data-slot="aspect-ratio" {...props} />
}

export {
  /**
   * View content in a frame that keeps the specified width-to-height ratio as the page resizes.
   *
   * @category constructors
   */
  AspectRatio
}
