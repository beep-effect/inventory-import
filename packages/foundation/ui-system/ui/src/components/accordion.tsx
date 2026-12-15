import {
  AccordionHeader as AccordionHeaderPart,
  AccordionItem as AccordionItemPart,
  AccordionPanel as AccordionPanelPart,
  Accordion as AccordionPart,
  AccordionTrigger as AccordionTriggerPart
} from "@ui-sdk/react/accordion"
import { cn } from "cn"
import { ChevronDownIcon } from "lucide-react"

import { controlParts } from "@inventory/ui/ControlParts.data"
import { nativeParts } from "@inventory/ui/NativeParts.data"

const AccordionHost = nativeParts.Accordion.bind({ Accordion: AccordionPart })

// ui-sdk's Accordion: the value is always an array of open items (`multiple` lets several stay open), each part
// writes its own `data-slot` and `data-open`/`data-closed`, and the panel animates its height through
// `--accordion-panel-height`.

function Accordion({ ...props }: React.ComponentProps<typeof AccordionPart>) {
  return <AccordionHost {...props} />
}

function AccordionItem({
  className,
  ...props
}: Omit<React.ComponentProps<typeof AccordionItemPart>, "className"> & { readonly className?: string }) {
  return <AccordionItemPart className={cn(controlParts.AccordionItem.className, className)} {...props} />
}

function AccordionTrigger({
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof AccordionTriggerPart>, "className" | "children"> & {
  readonly className?: string
  readonly children?: React.ReactNode
}) {
  return (
    <AccordionHeaderPart className={controlParts.AccordionTrigger.className}>
      <AccordionTriggerPart className={cn(controlParts.AccordionButton.className, className)} {...props}>
        {children}
        <ChevronDownIcon className="pointer-events-none size-4 shrink-0 translate-y-0.5 text-muted-foreground transition-transform duration-200" />
      </AccordionTriggerPart>
    </AccordionHeaderPart>
  )
}

function AccordionPanel({
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof AccordionPanelPart>, "className" | "children"> & {
  readonly className?: string
  readonly children?: React.ReactNode
}) {
  return (
    <AccordionPanelPart className={controlParts.AccordionPanel.className} {...props}>
      <div className={cn("pt-0 pb-4", className)}>{children}</div>
    </AccordionPanelPart>
  )
}

export {
  /**
   * Open or collapse sections of related content using their headings.
   *
   * @category constructors
   */
  Accordion,
  /**
   * Group one expandable heading with its content and give the section a distinct value.
   *
   * @category constructors
   */
  AccordionItem,
  /**
   * Toggle a section from its heading and see its chevron turn when the section opens.
   *
   * @category constructors
   */
  AccordionTrigger,
  /**
   * Read the body of an open section as it expands below the heading.
   *
   * @category constructors
   */
  AccordionPanel
}
