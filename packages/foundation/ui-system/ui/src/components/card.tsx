import { cn } from "cn"

function Card({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card"
      className={cn("flex flex-col gap-6 rounded-lg border bg-card py-6 text-card-foreground", className)}
      {...props}
    />
  )
}

function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        "@container/card-header grid auto-rows-min grid-rows-[auto_auto] items-start gap-2 px-6 has-data-[slot=card-action]:grid-cols-[1fr_auto] [.border-b]:pb-6",
        className
      )}
      {...props}
    />
  )
}

function CardTitle({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-title" className={cn("leading-none font-semibold", className)} {...props} />
}

function CardDescription({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-description" className={cn("text-sm text-muted-foreground", className)} {...props} />
}

function CardAction({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-action"
      className={cn("col-start-2 row-span-2 row-start-1 self-start justify-self-end", className)}
      {...props}
    />
  )
}

function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-content" className={cn("px-6", className)} {...props} />
}

function CardFooter({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-footer" className={cn("flex items-center px-6 [.border-t]:pt-6", className)} {...props} />
}

export {
  /**
   * Read a self-contained summary with its heading, content and actions.
   *
   * @category constructors
   */
  Card,
  /**
   * Find the card’s identifying text and optional action above its content.
   *
   * @category constructors
   */
  CardHeader,
  /**
   * Find supporting information or actions below the card body.
   *
   * @category constructors
   */
  CardFooter,
  /**
   * Identify what the card describes from its heading.
   *
   * @category constructors
   */
  CardTitle,
  /**
   * Reach a contextual action beside the card heading.
   *
   * @category constructors
   */
  CardAction,
  /**
   * Read supporting text underneath the card heading.
   *
   * @category constructors
   */
  CardDescription,
  /**
   * Read the main content between a card’s heading and footer.
   *
   * @category constructors
   */
  CardContent
}
