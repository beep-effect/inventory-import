/**
 * The region's own part: what the run did, behind the toolbar's Activity button.
 * `ReviewRegion.component.tsx` draws it. Moved from `internal/region/ActivityPanel.tsx`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"

import { CheckIcon } from "lucide-react"
import * as React from "react"

import { AgentRun } from "@inventory/ui/AgentRun.component"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@inventory/ui/components/sheet"

import { PhoneDrawerLazy } from "./PhoneDrawerLazy.component.tsx"
import { RegionControl } from "./RegionControls.catalog.ts"
import { useControls } from "./RegionReader.hook.ts"
import type { Activity } from "./values/Activity.value.ts"

/**
 * What the activity panel is given: the run, whether it is open, and where focus goes back to.
 *
 * @category models
 */
export type ActivityPanelProps = {
  readonly activity: Activity
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  readonly narrow: boolean
  readonly returnFocus: React.RefObject<HTMLButtonElement | null>
}

/**
 * What the run did, behind one button: steps tagged Read, Rule or Model, what it was allowed to do, and what it cost.
 *
 * @category constructors
 */
export function ActivityPanel(props: ActivityPanelProps) {
  const say = useControls()
  const c = RegionControl.cases
  const title = say(c.Activity.make({}))
  const description = say(c.ActivityAbout.make({}))
  const allowed = say(c.Allowed.make({}))
  const stepTag = { Read: c.Read.make({}), Rule: c.FixedRule.make({}), Model: c.LanguageModel.make({}) }
  const body = (
    <div className="flex flex-col gap-5 overflow-y-auto px-4 pb-6 text-sm">
      <AgentRun
        title={say(c.Steps.make({}))}
        producer=""
        steps={A.map(props.activity.steps, (step) => ({
          id: step.id,
          label: step.label,
          status: "Done" as const,
          tag: O.some(say(stepTag[step.by])),
          input: O.none(),
          output: step.detail
        }))}
      />
      <section aria-label={allowed} className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold">{allowed}</h2>
        <ul className="flex flex-col gap-1 text-muted-foreground">
          {A.map(props.activity.allowed, (line) => (
            <li key={line} className="flex items-start gap-2">
              <CheckIcon aria-hidden className="mt-1 size-3.5 shrink-0" />
              {line}
            </li>
          ))}
        </ul>
      </section>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-1.5 border-t pt-4">
        {A.map(props.activity.facts, (fact) => (
          <div key={fact.label} className="contents">
            <dt className="text-muted-foreground">{fact.label}</dt>
            <dd className="text-right tabular-nums">{fact.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
  // Opened from a plain button, so the panel has no trigger of its own to give focus back to.
  const giveBack = (event: Event) => {
    event.preventDefault()
    props.returnFocus.current?.focus()
  }
  if (props.narrow) {
    return (
      <React.Suspense fallback={null}>
        <PhoneDrawerLazy
          open={props.open}
          onOpenChange={props.onOpenChange}
          onCloseAutoFocus={giveBack}
          title={title}
          description={description}
          quietDescription
        >
          {body}
        </PhoneDrawerLazy>
      </React.Suspense>
    )
  }
  return (
    <Sheet open={props.open} onOpenChange={props.onOpenChange}>
      <SheetContent onCloseAutoFocus={giveBack} closeLabel={say(c.Close.make({}))}>
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription className="sr-only">{description}</SheetDescription>
        </SheetHeader>
        {body}
      </SheetContent>
    </Sheet>
  )
}
