import { styledPart } from "@inventory/ui/StyledPart.rules"
import { layoutParts } from "@inventory/ui/components/LayoutParts.data"

const Skeleton = styledPart("div")({ ...layoutParts.Skeleton, attributes: { "data-slot": "skeleton" } })

export {
  /**
   * See a pulsing placeholder occupying the space where content will appear.
   *
   * @category constructors
   */
  Skeleton
}
