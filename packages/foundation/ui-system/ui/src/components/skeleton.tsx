import { cn } from "cn"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="skeleton" className={cn("animate-pulse rounded-md bg-accent", className)} {...props} />
}

export {
  /**
   * See a pulsing placeholder occupying the space where content will appear.
   *
   * @category constructors
   */
  Skeleton
}
