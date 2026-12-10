/**
 * The parts the sort and filter menus share: the count on the menu's button, the title and the line at the top of its
 * popover, and its reset button, each drawn only while the menu holds something where it says so.
 *
 * @packageDocumentation
 */

import { cn } from "cn"

import { Badge } from "@inventory/ui/components/badge"
import { Button } from "@inventory/ui/components/button"

/**
 * What {@link MenuCount} takes.
 *
 * @category models
 */
export interface MenuCountProps {
  readonly count: number
}

/**
 * How many keys or conditions a menu holds, on its button; nothing while it holds none.
 *
 * @category constructors
 */
export const MenuCount = ({ count }: MenuCountProps) => {
  if (count === 0) return null
  return (
    <Badge variant="secondary" size="count">
      {count}
    </Badge>
  )
}

/**
 * A menu's title and the line under it.
 *
 * @category models
 */
export interface MenuHeadingWords {
  readonly title: string
  readonly description: string
}

/**
 * What {@link MenuHeading} takes: whether the menu holds anything, the ids its popover is labelled and described by,
 * and the words for a menu that holds something and for one that holds nothing.
 *
 * @category models
 */
export interface MenuHeadingProps {
  readonly held: boolean
  readonly labelId: string
  readonly descriptionId: string
  readonly filled: MenuHeadingWords
  readonly empty: MenuHeadingWords
}

/**
 * The top of a menu's popover: its title, and the line under it, read to a screen reader only while the menu holds
 * something.
 *
 * @category constructors
 */
export const MenuHeading = ({ held, labelId, descriptionId, filled, empty }: MenuHeadingProps) => {
  const words = held ? filled : empty
  return (
    <div className="flex flex-col gap-1">
      <h4 id={labelId} className="leading-none font-medium">
        {words.title}
      </h4>
      <p id={descriptionId} className={cn("text-sm text-muted-foreground", held && "sr-only")}>
        {words.description}
      </p>
    </div>
  )
}

/**
 * What {@link MenuReset} takes.
 *
 * @category models
 */
export interface MenuResetProps {
  readonly held: boolean
  readonly label: string
  readonly onReset: () => void
}

/**
 * A menu's reset button, shown while the menu holds something.
 *
 * @category constructors
 */
export const MenuReset = ({ held, label, onReset }: MenuResetProps) => {
  if (!held) return null
  return (
    <Button variant="outline" onClick={onReset}>
      {label}
    </Button>
  )
}
