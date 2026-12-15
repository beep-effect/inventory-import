import { cn } from "cn"

import { layoutParts } from "@inventory/ui/LayoutParts.data"

function Card({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card" className={cn(layoutParts.Card.className, className)} {...props} />
}

function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-header" className={cn(layoutParts.CardHeader.className, className)} {...props} />
}

function CardTitle({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-title" className={cn(layoutParts.CardTitle.className, className)} {...props} />
}

function CardDescription({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div data-slot="card-description" className={cn(layoutParts.CardDescription.className, className)} {...props} />
  )
}

function CardAction({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-action" className={cn(layoutParts.CardAction.className, className)} {...props} />
}

function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-content" className={cn(layoutParts.CardContent.className, className)} {...props} />
}

function CardFooter({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-footer" className={cn(layoutParts.CardFooter.className, className)} {...props} />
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
