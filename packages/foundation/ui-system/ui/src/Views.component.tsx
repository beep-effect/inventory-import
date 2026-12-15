/**
 * The row of saved views under a page's header ("All 178", "Ready 137") and its skeleton. Keep the skeleton on the
 * row's own box, so the views do not move when their counts arrive.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"

import type * as React from "react"

import { screenParts } from "./ScreenParts.data.ts"
import { styledPart } from "./StyledPart.rules.ts"
import { Skeleton } from "./components/skeleton.tsx"

/** The row's box, the views' and their skeleton's. */
const row = screenParts.Views.className
const ViewPlaceholder = styledPart(Skeleton)(screenParts.ViewsSkeleton)

/**
 * What the group is called for a screen reader, and its views.
 *
 * @category models
 */
export type ViewsProps = { readonly label: string; readonly children: React.ReactNode }

/**
 * A row of saved views ("All 178", "Ready 137"): each a ghost button that says whether it is the one showing.
 *
 * @category constructors
 */
export function Views(props: ViewsProps) {
  return (
    <div data-slot="views" role="group" aria-label={props.label} className={row}>
      {props.children}
    </div>
  )
}

/**
 * How many views the row will hold.
 *
 * @category models
 */
export type ViewsSkeletonProps = { readonly count: number }

/**
 * The row of saved views ("Decisions 12", "Events 30") while their counts are on their way, in `Views`' box.
 *
 * @category constructors
 */
export function ViewsSkeleton(props: ViewsSkeletonProps) {
  return (
    <div data-slot="views-skeleton" className={row}>
      {props.count >= 1 ? A.makeBy(props.count, (index) => <ViewPlaceholder key={index} />) : null}
    </div>
  )
}
