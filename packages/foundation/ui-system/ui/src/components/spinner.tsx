import { cn } from "cn"
import { Loader2Icon } from "lucide-react"

function Spinner({ className, ...props }: React.ComponentProps<"svg">) {
  return <Loader2Icon role="status" aria-label="Loading" className={cn("size-4 animate-spin", className)} {...props} />
}

export {
  /**
   * Recognize work in progress from the animated loading status.
   *
   * @category constructors
   */
  Spinner
}
