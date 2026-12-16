/**
 * A group of identical fixes in one line: the file's spellings with their counts, and what they become.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { identity } from "effect/Function"
import * as O from "effect/Option"

import { cn } from "cn"
import { ArrowRightIcon, CheckIcon } from "lucide-react"

import { ProposedValueChip } from "@inventory/ui/ProposedValue.component"

import { choicesOf, valueText } from "../Draft/DraftWords.rules.ts"
import { variantsText } from "../Draft/Groups.rules.ts"
import type { FixGroup } from "../Draft/values/FixGroup.value.ts"
import { headingValue } from "../Draft/values/FixGroup.value.ts"
import { RegionControl } from "../Region/RegionControls.catalog.ts"
import { useControls } from "../Region/RegionReader.hook.ts"
import { CutText } from "./CutText.component.tsx"

/**
 * What `GroupChange` is given.
 *
 * @category models
 */
export type GroupChangeProps = {
  readonly group: FixGroup
  readonly applied?: boolean
  /** In a table heading of one fixed height: short of room, the file's spellings end in an ellipsis. */
  readonly oneLine?: boolean
  /** How the column shows a value (`ReviewColumn.display`): vendors as "2 · Acme preferred", not the file's JSON. */
  readonly display?: ((value: string) => string) | undefined
}

/**
 * A group of identical fixes in one line: the file's spellings with their counts, and what they become.
 *
 * @category constructors
 */
export function GroupChange(props: GroupChangeProps) {
  const { group, display = identity } = props
  const say = useControls()
  const choices = choicesOf(group)
  const variants = variantsText(group, display)
  return (
    <span
      className={cn(
        "inline-flex items-center gap-x-1.5 gap-y-1",
        props.oneLine === true ? "min-w-0 flex-nowrap" : "flex-wrap"
      )}
    >
      {props.oneLine === true ? <CutText text={variants} className="min-w-0" /> : <span>{variants}</span>}
      <ArrowRightIcon aria-hidden className="size-3.5 flex-none text-muted-foreground" />
      <span className="sr-only">{say(RegionControl.cases.Becomes.make({}))}</span>
      {O.match(headingValue(group), {
        // The rows end in different values: none is named here, each row shows its own.
        onNone: () => (
          <span className="flex-none font-normal text-muted-foreground">
            {say(RegionControl.cases.DifferentValues.make({}))}
          </span>
        ),
        onSome: (value) =>
          O.match(choices, {
            onNone: () =>
              props.applied === true ? (
                <span className="inline-flex items-center gap-1 font-medium">
                  {value}
                  <CheckIcon aria-hidden className="size-3 text-muted-foreground" />
                </span>
              ) : props.oneLine === true ? (
                <span className="flex-none">
                  <ProposedValueChip>{value}</ProposedValueChip>
                </span>
              ) : (
                <ProposedValueChip>{value}</ProposedValueChip>
              ),
            onSome: (present) => (
              <span>
                {A.reduce(A.tailNonEmpty(present), valueText(group, present[0]), (left, choice) =>
                  say(RegionControl.cases.OrChoice.make({ left, right: valueText(group, choice) }))
                )}
                ?
              </span>
            )
          })
      })}
    </span>
  )
}
