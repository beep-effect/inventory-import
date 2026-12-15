import { Separator as SeparatorPart } from "@ui-sdk/react/separator"
import { cn } from "cn"

import { layoutParts } from "@inventory/ui/components/LayoutParts.data"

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
      className={cn(layoutParts.Separator.className, className)}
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
