import { styledPart } from "@inventory/ui/StyledPart.rules"
import { layoutParts } from "@inventory/ui/components/LayoutParts.data"

const Card = styledPart("div")({ ...layoutParts.Card, attributes: { "data-slot": "card" } })

const CardHeader = styledPart("div")({ ...layoutParts.CardHeader, attributes: { "data-slot": "card-header" } })

const CardTitle = styledPart("div")({ ...layoutParts.CardTitle, attributes: { "data-slot": "card-title" } })

const CardDescription = styledPart("div")({
  ...layoutParts.CardDescription,
  attributes: { "data-slot": "card-description" }
})

const CardAction = styledPart("div")({ ...layoutParts.CardAction, attributes: { "data-slot": "card-action" } })

const CardContent = styledPart("div")({ ...layoutParts.CardContent, attributes: { "data-slot": "card-content" } })

const CardFooter = styledPart("div")({ ...layoutParts.CardFooter, attributes: { "data-slot": "card-footer" } })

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
