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
import type { Activity } from "./values/Activity.value.ts"

const stepTag = { Read: "Read", Rule: "Rule", Model: "Model" } as const
/** What the activity panel is given: the run, whether it is open, and where focus goes back to. */
export type ActivityPanelProps = {
  readonly activity: Activity
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  readonly narrow: boolean
  readonly returnFocus: React.RefObject<HTMLButtonElement | null>
}

/** What the run did, behind one button: steps tagged Read, Rule or Model, what it was allowed to do, and what it cost. */
export function ActivityPanel(props: ActivityPanelProps) {
  const body = (
    <div className="flex flex-col gap-5 overflow-y-auto px-4 pb-6 text-sm">
      <AgentRun
        title="Steps"
        producer=""
        steps={A.map(props.activity.steps, (step) => ({
          id: step.id,
          label: step.label,
          status: "Done" as const,
          tag: O.some(stepTag[step.by]),
          input: O.none(),
          output: step.detail
        }))}
      />
      <section aria-label="Allowed to" className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold">Allowed to</h2>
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
          title="Activity"
          description="What the review did before you saw it"
          quietDescription
        >
          {body}
        </PhoneDrawerLazy>
      </React.Suspense>
    )
  }
  return (
    <Sheet open={props.open} onOpenChange={props.onOpenChange}>
      <SheetContent onCloseAutoFocus={giveBack}>
        <SheetHeader>
          <SheetTitle>Activity</SheetTitle>
          <SheetDescription className="sr-only">What the review did before you saw it</SheetDescription>
        </SheetHeader>
        {body}
      </SheetContent>
    </Sheet>
  )
}
