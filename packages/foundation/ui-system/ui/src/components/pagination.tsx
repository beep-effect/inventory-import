import {
  PaginationEllipsis as PaginationEllipsisPart,
  PaginationFirst as PaginationFirstPart,
  PaginationItem as PaginationItemPart,
  PaginationLast as PaginationLastPart,
  PaginationLink as PaginationLinkPart,
  PaginationList as PaginationListPart,
  PaginationNext as PaginationNextPart,
  Pagination as PaginationPart,
  PaginationPrevious as PaginationPreviousPart
} from "@ui-sdk/react/pagination"
import { cn } from "cn"
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
  MoreHorizontalIcon
} from "lucide-react"

import { kitActions } from "@inventory/ui/KitActions.data"
import { nativeParts } from "@inventory/ui/NativeParts.data"
import { navigationParts } from "@inventory/ui/NavigationParts.data"
import type { Button } from "@inventory/ui/components/button"
import { buttonVariants } from "@inventory/ui/components/button"

const PaginationItemHost = nativeParts.PaginationItem.bind({ PaginationItem: PaginationItemPart })

// ui-sdk's Pagination: the root holds the page (`page`, `defaultPage`, `onPageChange`, `pageCount` or `total` with
// `pageSize`), the list's children may be a function of `{ items }`, and the current link carries `data-current` and
// `aria-current="page"`. Steps are buttons, or links when the root has `getHref`; at an end they carry
// `data-disabled` and `aria-disabled` and stay focusable. Each part writes its own `data-slot`.

type ButtonSize = Pick<React.ComponentProps<typeof Button>, "size">

// The current page draws as an outline button, the others as ghost buttons.
const currentClassName =
  "data-current:border data-current:bg-background data-current:shadow-xs dark:data-current:border-input dark:data-current:bg-input/30"

const stepClassName = "data-disabled:cursor-not-allowed data-disabled:opacity-50"

function Pagination({
  className,
  ...props
}: Omit<React.ComponentProps<typeof PaginationPart>, "className"> & { readonly className?: string | undefined }) {
  return (
    <PaginationPart
      aria-label={navigationParts.Pagination.label}
      className={cn(navigationParts.Pagination.className, className)}
      {...props}
    />
  )
}

function PaginationList({
  className,
  ...props
}: Omit<React.ComponentProps<typeof PaginationListPart>, "className"> & { readonly className?: string | undefined }) {
  return <PaginationListPart className={cn(navigationParts.PaginationList.className, className)} {...props} />
}

function PaginationItem({ ...props }: React.ComponentProps<typeof PaginationItemPart>) {
  return <PaginationItemHost {...props} />
}

function PaginationLink({
  className,
  size = "icon",
  ...props
}: Omit<React.ComponentProps<typeof PaginationLinkPart>, "className"> &
  ButtonSize & { readonly className?: string | undefined }) {
  return (
    <PaginationLinkPart
      className={cn(buttonVariants({ variant: "ghost", size }), currentClassName, className)}
      {...props}
    />
  )
}

type StepProps = Omit<React.ComponentProps<typeof PaginationPreviousPart>, "className"> &
  ButtonSize & { readonly className?: string | undefined }

function PaginationPrevious({ className, size = "default", children, ...props }: StepProps) {
  return (
    <PaginationPreviousPart
      aria-label={navigationParts.PaginationPrevious.label}
      className={cn(
        buttonVariants({ variant: "ghost", size }),
        navigationParts.PaginationPrevious.className,
        stepClassName,
        className
      )}
      {...props}
    >
      {children ?? (
        <>
          <ChevronLeftIcon />
          <span className="hidden sm:block">Previous</span>
        </>
      )}
    </PaginationPreviousPart>
  )
}

function PaginationNext({ className, size = "default", children, ...props }: StepProps) {
  return (
    <PaginationNextPart
      aria-label={navigationParts.PaginationNext.label}
      className={cn(
        buttonVariants({ variant: "ghost", size }),
        navigationParts.PaginationNext.className,
        stepClassName,
        className
      )}
      {...props}
    >
      {children ?? (
        <>
          <span className="hidden sm:block">Next</span>
          <ChevronRightIcon />
        </>
      )}
    </PaginationNextPart>
  )
}

function PaginationFirst({ className, size = "icon", children, ...props }: StepProps) {
  return (
    <PaginationFirstPart
      aria-label={kitActions.GoToFirstPage.label}
      className={cn(buttonVariants({ variant: "ghost", size }), stepClassName, className)}
      {...props}
    >
      {children ?? <ChevronsLeftIcon />}
    </PaginationFirstPart>
  )
}

function PaginationLast({ className, size = "icon", children, ...props }: StepProps) {
  return (
    <PaginationLastPart
      aria-label={kitActions.GoToLastPage.label}
      className={cn(buttonVariants({ variant: "ghost", size }), stepClassName, className)}
      {...props}
    >
      {children ?? <ChevronsRightIcon />}
    </PaginationLastPart>
  )
}

// The part writes `aria-hidden`; the pages either side say which pages there are, so no screen-reader text.
function PaginationEllipsis({
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof PaginationEllipsisPart>, "className"> & {
  readonly className?: string | undefined
}) {
  return (
    <PaginationEllipsisPart className={cn(navigationParts.PaginationEllipsis.className, className)} {...props}>
      {children ?? <MoreHorizontalIcon className="size-4" />}
    </PaginationEllipsisPart>
  )
}

export {
  /**
   * Move among pages of results using a labeled navigation landmark.
   *
   * @category constructors
   */
  Pagination,
  /**
   * Read page links in their navigation order.
   *
   * @category constructors
   */
  PaginationList,
  /**
   * Visit a page of results and identify the current page.
   *
   * @category constructors
   */
  PaginationLink,
  /**
   * Place a page link or a gap within the navigation list.
   *
   * @category constructors
   */
  PaginationItem,
  /**
   * Return to the preceding page of results.
   *
   * @category constructors
   */
  PaginationPrevious,
  /**
   * Advance to the following page of results.
   *
   * @category constructors
   */
  PaginationNext,
  /**
   * Go back to the first page of results.
   *
   * @category constructors
   */
  PaginationFirst,
  /**
   * Go on to the last page of results.
   *
   * @category constructors
   */
  PaginationLast,
  /**
   * Recognize a gap between the displayed page numbers.
   *
   * @category constructors
   */
  PaginationEllipsis
}
