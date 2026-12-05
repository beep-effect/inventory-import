/**
 * The answer to "Why?": the reason, then what accepting applies to.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"

import { Button } from "@inventory/ui/components/button"

import { choicesOf, valueText } from "../Draft/DraftWords.rules.ts"
import { RegionControl } from "../Region/RegionControls.catalog.ts"
import { useControls } from "../Region/RegionReader.hook.ts"
import { WhyActions } from "../Region/ReviewRegion.rules.ts"
import type { Fix } from "../Region/values/Fix.value.ts"
import { Reason } from "./Reason.component.tsx"

/**
 * What `WhyBody` is given.
 *
 * @category models
 */
// literal-case: the installed button's own size words
export type WhyBodyProps = { readonly fix: Fix; readonly size: "sm" | "touch"; readonly actions: WhyActions }

/**
 * The answer to "Why?": the reason, then what accepting applies to: this row, or every row with the same fix.
 *
 * @category constructors
 */
export function WhyBody(props: WhyBodyProps) {
  const say = useControls()
  const { fix } = props
  const choices = choicesOf(fix)
  const to = valueText(fix, fix.to)
  return (
    <>
      <p>
        <Reason fix={fix} />
      </p>
      <div className="flex flex-wrap gap-2">
        {WhyActions.$match(props.actions, {
          Applied: ({ onUndo }) => (
            <Button variant="outline" size={props.size} onClick={onUndo}>
              {say(RegionControl.cases.UndoFix.make({}))}
            </Button>
          ),
          Proposed: ({ onAccept, all, onPick, onReject }) => (
            <>
              {O.match(choices, {
                // A fix with alternatives offers each value; one without is taken here or on every row it waits on.
                onSome: (present) =>
                  A.map(present, (value) => (
                    <Button
                      key={value}
                      variant="secondary"
                      size={props.size}
                      className="h-auto min-h-8"
                      onClick={() => onPick(value)}
                    >
                      <span className="py-1 whitespace-normal">
                        {say(RegionControl.cases.Use.make({ value: valueText(fix, value) }))}
                      </span>
                    </Button>
                  )),
                onNone: () => (
                  <>
                    <Button variant="secondary" size={props.size} onClick={onAccept}>
                      {say(RegionControl.cases.UseHere.make({ value: to }))}
                    </Button>
                    {O.match(all, {
                      onNone: () => null,
                      onSome: (all) => (
                        <Button variant="secondary" size={props.size} onClick={all.onAccept}>
                          {say(RegionControl.cases.UseAll.make({ value: to, count: all.count }))}
                        </Button>
                      )
                    })}
                  </>
                )
              })}
              {O.match(onReject, {
                onNone: () => null,
                onSome: (onReject) => (
                  <Button variant="outline" size={props.size} onClick={onReject}>
                    {say(RegionControl.cases.Reject.make({}))}
                  </Button>
                )
              })}
            </>
          )
        })}
      </div>
    </>
  )
}
