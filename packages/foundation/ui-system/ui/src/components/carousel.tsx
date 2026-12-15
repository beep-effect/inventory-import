/**
 * ui-sdk's Carousel: slides that scroll natively a page at a time, with Previous and Next buttons that follow the
 * current page and stay focusable (`aria-disabled`) where there is no page that way.
 *
 * @packageDocumentation
 */

"use client"

import {
  CarouselContent as CarouselContentPart,
  CarouselItem as CarouselItemPart,
  CarouselNext as CarouselNextPart,
  Carousel as CarouselPart,
  CarouselPrevious as CarouselPreviousPart,
  CarouselViewport as CarouselViewportPart,
  createCarouselController
} from "@ui-sdk/react/carousel"
import { cn } from "cn"
import { ArrowLeft, ArrowRight } from "lucide-react"

import { navigationParts } from "@inventory/ui/NavigationParts.data"
import { Button } from "@inventory/ui/components/button"

// The root writes `data-orientation`; the buttons read it through the `carousel` group to sit beside or above the
// slides. The page counts from 1 (`page`, `defaultPage`, `onPageChange`), and a `controller` from
// `createCarouselController()` pages it from anywhere. Name it with `aria-label`.
function Carousel({
  className,
  ...props
}: Omit<React.ComponentProps<typeof CarouselPart>, "className"> & { readonly className?: string }) {
  return <CarouselPart className={cn(navigationParts.Carousel.className, className)} {...props} />
}

// The scrolling window and the row (or column) of slides in it: our props go to the row. The gap is on the row, so a
// slide's basis is its whole share of the view.
function CarouselContent({
  className,
  ...props
}: Omit<React.ComponentProps<typeof CarouselContentPart>, "className"> & { readonly className?: string }) {
  return (
    <CarouselViewportPart className={navigationParts.CarouselContent.className}>
      <CarouselContentPart className={cn("flex gap-4 data-[orientation=vertical]:flex-col", className)} {...props} />
    </CarouselViewportPart>
  )
}

// One slide: ui-sdk labels it ("1 of 5") and makes it inert while out of view; it writes `data-active` on the current
// page's slides and `data-in-view` on those in view.
function CarouselItem({
  className,
  ...props
}: Omit<React.ComponentProps<typeof CarouselItemPart>, "className"> & { readonly className?: string }) {
  return <CarouselItemPart className={cn(navigationParts.CarouselItem.className, className)} {...props} />
}

type CarouselStepProps<Part extends typeof CarouselPreviousPart | typeof CarouselNextPart> = Omit<
  React.ComponentProps<Part>,
  "className" | "children"
> & {
  readonly className?: string
  readonly variant?: React.ComponentProps<typeof Button>["variant"]
  readonly size?: React.ComponentProps<typeof Button>["size"]
}

function CarouselPrevious({
  className,
  variant = "outline",
  size = "icon",
  ...props
}: CarouselStepProps<typeof CarouselPreviousPart>) {
  return (
    <CarouselPreviousPart
      render={<Button variant={variant} size={size} />}
      className={cn(
        navigationParts.CarouselPrevious.className,
        "group-data-[orientation=vertical]/carousel:-top-12 group-data-[orientation=vertical]/carousel:left-1/2 group-data-[orientation=vertical]/carousel:-translate-x-1/2 group-data-[orientation=vertical]/carousel:translate-y-0 group-data-[orientation=vertical]/carousel:rotate-90",
        className
      )}
      {...props}
    >
      <ArrowLeft />
      <span className="sr-only">Previous slide</span>
    </CarouselPreviousPart>
  )
}

function CarouselNext({
  className,
  variant = "outline",
  size = "icon",
  ...props
}: CarouselStepProps<typeof CarouselNextPart>) {
  return (
    <CarouselNextPart
      render={<Button variant={variant} size={size} />}
      className={cn(
        navigationParts.CarouselNext.className,
        "group-data-[orientation=vertical]/carousel:top-auto group-data-[orientation=vertical]/carousel:right-auto group-data-[orientation=vertical]/carousel:-bottom-12 group-data-[orientation=vertical]/carousel:left-1/2 group-data-[orientation=vertical]/carousel:-translate-x-1/2 group-data-[orientation=vertical]/carousel:translate-y-0 group-data-[orientation=vertical]/carousel:rotate-90",
        className
      )}
      {...props}
    >
      <ArrowRight />
      <span className="sr-only">Next slide</span>
    </CarouselNextPart>
  )
}

export {
  /**
   * Move between slides in a horizontally or vertically arranged collection.
   *
   * @category constructors
   */
  Carousel,
  /**
   * Browse slides inside the carousel’s scrolling viewport.
   *
   * @category constructors
   */
  CarouselContent,
  /**
   * Present one slide within the scrollable collection.
   *
   * @category constructors
   */
  CarouselItem,
  /**
   * Move toward the preceding slide when one is available.
   *
   * @category constructors
   */
  CarouselPrevious,
  /**
   * Move toward the following slide when one is available.
   *
   * @category constructors
   */
  CarouselNext,
  /**
   * Page a carousel from outside it: `next`, `previous`, `setPage` and the rest, passed as its `controller`.
   *
   * @category constructors
   */
  createCarouselController
}
