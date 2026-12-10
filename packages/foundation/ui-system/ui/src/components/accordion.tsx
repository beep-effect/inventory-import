import {
  AccordionHeader as AccordionHeaderPart,
  AccordionItem as AccordionItemPart,
  AccordionPanel as AccordionPanelPart,
  Accordion as AccordionPart,
  AccordionTrigger as AccordionTriggerPart
} from "@ui-sdk/react/accordion"
import { cn } from "cn"
import { ChevronDownIcon } from "lucide-react"

// ui-sdk's Accordion: the value is always an array of open items (`multiple` lets several stay open), each part
// writes its own `data-slot` and `data-open`/`data-closed`, and the panel animates its height through
// `--accordion-panel-height`.

function Accordion({ ...props }: React.ComponentProps<typeof AccordionPart>) {
  return <AccordionPart {...props} />
}

function AccordionItem({
  className,
  ...props
}: Omit<React.ComponentProps<typeof AccordionItemPart>, "className"> & { readonly className?: string }) {
  return <AccordionItemPart className={cn("border-b last:border-b-0", className)} {...props} />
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
    <AccordionHeaderPart className="flex">
      <AccordionTriggerPart
        className={cn(
          "flex flex-1 items-start justify-between gap-4 rounded-md py-4 text-left text-sm font-medium transition-all outline-none hover:underline focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 data-disabled:pointer-events-none data-disabled:opacity-50 [&[data-open]>svg]:rotate-180",
          className
        )}
        {...props}
      >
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
    <AccordionPanelPart
      className="h-(--accordion-panel-height) overflow-hidden text-sm transition-[height] duration-200 ease-out data-ending-style:h-0 data-starting-style:h-0 motion-reduce:transition-none"
      {...props}
    >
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
