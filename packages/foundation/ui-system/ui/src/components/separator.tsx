import { Separator as SeparatorPart } from "@ui-sdk/react/separator"
import { cn } from "cn"

// ui-sdk's Separator writes `data-slot="separator"` and `data-orientation` itself; decorative renders `role="none"`.
function Separator({
  className,
  orientation = "horizontal",
  decorative = true,
  ...props
}: Omit<React.ComponentProps<typeof SeparatorPart>, "className"> & { readonly className?: string }) {
  return (
    <SeparatorPart
      decorative={decorative}
      orientation={orientation}
      className={cn(
        "shrink-0 bg-border data-[orientation=horizontal]:h-px data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-px",
        className
      )}
      {...props}
    />
  )
}

export {
  /**
   * Distinguish adjacent groups with a horizontal or vertical rule, decorative by default.
   *
   * @category constructors
   */
  Separator
}
