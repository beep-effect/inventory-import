import { Collapsible as CollapsiblePrimitive } from "radix-ui"

function Collapsible({ ...props }: React.ComponentProps<typeof CollapsiblePrimitive.Root>) {
  return <CollapsiblePrimitive.Root data-slot="collapsible" {...props} />
}

function CollapsibleTrigger({ ...props }: React.ComponentProps<typeof CollapsiblePrimitive.CollapsibleTrigger>) {
  return <CollapsiblePrimitive.CollapsibleTrigger data-slot="collapsible-trigger" {...props} />
}

function CollapsibleContent({ ...props }: React.ComponentProps<typeof CollapsiblePrimitive.CollapsibleContent>) {
  return <CollapsiblePrimitive.CollapsibleContent data-slot="collapsible-content" {...props} />
}

export {
  /**
   * Expand or hide a section while keeping its trigger visible.
   *
   * @category constructors
   */
  Collapsible,
  /**
   * Toggle the visibility of the associated section.
   *
   * @category constructors
   */
  CollapsibleTrigger,
  /**
   * Read the section shown when its trigger is expanded.
   *
   * @category constructors
   */
  CollapsibleContent
}
