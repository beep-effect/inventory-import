import type { RenderProp } from "@ui-sdk/react/primitive"
import { renderElement } from "@ui-sdk/react/primitive"
import { cn } from "cn"
import { ChevronRight, MoreHorizontal } from "lucide-react"

function Breadcrumb({ ...props }: React.ComponentProps<"nav">) {
  return <nav aria-label="breadcrumb" data-slot="breadcrumb" {...props} />
}

function BreadcrumbList({ className, ...props }: React.ComponentProps<"ol">) {
  return (
    <ol
      data-slot="breadcrumb-list"
      className={cn(
        "flex flex-wrap items-center gap-1.5 text-sm break-words text-muted-foreground sm:gap-2.5",
        className
      )}
      {...props}
    />
  )
}

function BreadcrumbItem({ className, ...props }: React.ComponentProps<"li">) {
  return <li data-slot="breadcrumb-item" className={cn("inline-flex items-center gap-1.5", className)} {...props} />
}

// An `a`, or the router link `render` gives (`render={<Link to="…" />}`).
function BreadcrumbLink({
  render,
  className,
  ...props
}: React.ComponentProps<"a"> & {
  readonly render?: RenderProp
}) {
  return renderElement(
    "a",
    { "data-slot": "breadcrumb-link", className: cn("transition-colors hover:text-foreground", className), ...props },
    render
  )
}

function BreadcrumbPage({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="breadcrumb-page"
      role="link"
      aria-disabled="true"
      aria-current="page"
      className={cn("font-normal text-foreground", className)}
      {...props}
    />
  )
}

function BreadcrumbSeparator({ children, className, ...props }: React.ComponentProps<"li">) {
  return (
    <li
      data-slot="breadcrumb-separator"
      role="presentation"
      aria-hidden="true"
      className={cn("[&>svg]:size-3.5", className)}
      {...props}
    >
      {children ?? <ChevronRight />}
    </li>
  )
}

function BreadcrumbEllipsis({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="breadcrumb-ellipsis"
      role="presentation"
      aria-hidden="true"
      className={cn("flex size-9 items-center justify-center", className)}
      {...props}
    >
      <MoreHorizontal className="size-4" />
      <span className="sr-only">More</span>
    </span>
  )
}

export {
  /**
   * Find the current location within the navigation landmark for the breadcrumb trail.
   *
   * @category constructors
   */
  Breadcrumb,
  /**
   * Follow the ordered steps from a parent location to the current page.
   *
   * @category constructors
   */
  BreadcrumbList,
  /**
   * Present a single step within the ordered breadcrumb trail.
   *
   * @category constructors
   */
  BreadcrumbItem,
  /**
   * Follow a parent location using an anchor or the router link given as `render`.
   *
   * @category constructors
   */
  BreadcrumbLink,
  /**
   * Identify the current page at the end of the trail with its accessible current-page marker.
   *
   * @category constructors
   */
  BreadcrumbPage,
  /**
   * See a divider between locations without hearing it announced as another step.
   *
   * @category constructors
   */
  BreadcrumbSeparator,
  /**
   * Recognize that intermediate locations in a long breadcrumb trail have been omitted.
   *
   * @category constructors
   */
  BreadcrumbEllipsis
}
