import { cn } from "cn"

import { layoutParts } from "@inventory/ui/LayoutParts.data"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="skeleton" className={cn(layoutParts.Skeleton.className, className)} {...props} />
}

export {
  /**
   * See a pulsing placeholder occupying the space where content will appear.
   *
   * @category constructors
   */
  Skeleton
}
